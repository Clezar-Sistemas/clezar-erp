using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Estoque.Categorias;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Domain.Estoque;
using ClezarERP.Domain.Textos;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace ClezarERP.Infra.Services.Estoque;

/// <summary>
/// Categorias em árvore. São poucas por empresa, então a árvore inteira é carregada e as regras (ciclo, profundidade,
/// caminho, ordem) rodam em memória sobre <see cref="ArvoreDeCategorias"/>; o banco garante só o que não pode falhar
/// (nome único entre irmãs, índice no fim da migration, e RLS).
/// </summary>
public sealed class CategoriaService(ClezarDbContext db) : ICategoriaService
{
    private static readonly string[] ColunasDeOrdem = ["caminho", "nome", "ativo"];

    private static readonly Comparer<string> OrdemDosTextos = Comparer<string>.Create(TextoParaComparar.Comparar);

    public async Task<IReadOnlyList<CategoriaResumoDto>> ArvoreAsync(CancellationToken ct)
    {
        var arvore = await CarregarAsync(false, ct);
        return Resumir(arvore);
    }

    public async Task<PaginaDeResultado<CategoriaResumoDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(parametros);
        var arvore = await CarregarAsync(false, ct);
        var todas = Resumir(arvore);
        var itens = todas.AsEnumerable();
        bool? situacaoPedida = null;

        foreach (var filtro in parametros.FiltrosSolicitados())
        {
            var valor = TextoParaComparar.Normalizar(filtro.Valor);
            switch (filtro.Coluna.ToLowerInvariant())
            {
                case "ativo":
                    if (!bool.TryParse(filtro.Valor, out var ativo))
                    {
                        throw new ListagemInvalidaException("filtro", "O filtro 'ativo' aceita true ou false.");
                    }

                    situacaoPedida = ativo;
                    itens = itens.Where(c => c.Ativo == ativo);
                    break;
                case "caminho":
                    itens = itens.Where(c => TextoParaComparar.Normalizar(c.Caminho).Contains(valor, StringComparison.Ordinal));
                    break;
                case "nome":
                    itens = itens.Where(c => TextoParaComparar.Normalizar(c.Nome).Contains(valor, StringComparison.Ordinal));
                    break;
                default:
                    throw new ListagemInvalidaException("filtro", $"Não é possível filtrar por '{filtro.Coluna}'.");
            }
        }

        if (!string.IsNullOrWhiteSpace(parametros.Busca))
        {
            var busca = TextoParaComparar.Normalizar(parametros.Busca);
            itens = itens.Where(c => TextoParaComparar.Normalizar(c.Caminho).Contains(busca, StringComparison.Ordinal));
        }

        var ordens = parametros.OrdensSolicitadas();
        List<CategoriaResumoDto> resultado;
        if (EmOrdemDaArvore(ordens))
        {
            // Na ordem da árvore, cada achada vem no lugar dela: com as categorias de cima (para saber de quem é) e as de baixo.
            // As de baixo respeitam a situação pedida (com "só ativas", uma subcategoria desativada não aparece). As que vêm só
            // de contexto têm Encontrada falsa.
            var achadas = itens.Select(c => c.Id).ToHashSet();
            var incluidas = arvore.NoContexto(achadas, c => situacaoPedida is null || c.Ativo == situacaoPedida);
            incluidas.UnionWith(achadas);
            resultado = [.. todas.Where(c => incluidas.Contains(c.Id)).Select(c => c with { Encontrada = achadas.Contains(c.Id) })];
        }
        else
        {
            // Ordenar por outra coluna desfaz a árvore: só as achadas, sem contexto.
            resultado = [.. Ordenar(itens, ordens)];
        }

        return new PaginaDeResultado<CategoriaResumoDto>([.. resultado.Skip(parametros.Deslocamento()).Take(parametros.Tamanho)], resultado.Count);
    }

    /// <summary>Sem ordem pedida, ou só por caminho crescente: a ordem em que a árvore se lê.</summary>
    private static bool EmOrdemDaArvore(IReadOnlyList<OrdemSolicitada> ordens) =>
        ordens.Count == 0 || (ordens.Count == 1 && ordens[0].Coluna.Equals("caminho", StringComparison.OrdinalIgnoreCase) && ordens[0].Direcao == DirecaoDeOrdem.Asc);

    public async Task<ResultadoDeCategoria> ObterAsync(Guid id, CancellationToken ct)
    {
        var arvore = await CarregarAsync(false, ct);
        return arvore.Obter(id) is { } categoria ? ResultadoDeCategoria.Ok(Mapear(categoria, arvore)) : ResultadoDeCategoria.Erro(FalhaDeCategoria.NaoEncontrada);
    }

    public async Task<ResultadoDeCategoria> CriarAsync(CategoriaRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);
        var arvore = await CarregarAsync(true, ct);
        var nome = dados.Nome.Trim();

        if (Validar(arvore, null, nome, dados.ParentId) is { } falha)
        {
            return ResultadoDeCategoria.Erro(falha);
        }

        var categoria = new Categoria { Nome = nome, ParentId = dados.ParentId };
        db.Categorias.Add(categoria);
        return await SalvarAsync(categoria, ct);
    }

    public async Task<ResultadoDeCategoria> AtualizarAsync(Guid id, CategoriaRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);
        var arvore = await CarregarAsync(true, ct);
        if (arvore.Obter(id) is not { } categoria)
        {
            return ResultadoDeCategoria.Erro(FalhaDeCategoria.NaoEncontrada);
        }

        var nome = dados.Nome.Trim();
        if (Validar(arvore, categoria, nome, dados.ParentId) is { } falha)
        {
            return ResultadoDeCategoria.Erro(falha);
        }

        categoria.Nome = nome;
        categoria.ParentId = dados.ParentId;

        // Quem editou partiu de uma versão: se outra pessoa salvou no meio, o banco recusa (409), sem sobrescrever.
        db.Entry(categoria).Property(c => c.Version).OriginalValue = dados.Versao!.Value;
        return await SalvarAsync(categoria, ct);
    }

    public async Task<ResultadoDeCategoria> AlterarSituacaoAsync(Guid id, bool ativo, CancellationToken ct)
    {
        var arvore = await CarregarAsync(true, ct);
        if (arvore.Obter(id) is not { } categoria)
        {
            return ResultadoDeCategoria.Erro(FalhaDeCategoria.NaoEncontrada);
        }

        if (!ativo && arvore.TemFilhasAtivas(id))
        {
            return ResultadoDeCategoria.Erro(FalhaDeCategoria.TemFilhasAtivas);
        }

        if (ativo && categoria.ParentId is { } pai && arvore.Obter(pai) is { Ativo: false })
        {
            return ResultadoDeCategoria.Erro(FalhaDeCategoria.PaiInativo);
        }

        categoria.Ativo = ativo;
        await db.SaveChangesAsync(ct);
        return ResultadoDeCategoria.Ok(Mapear(categoria, arvore));
    }

    /// <summary>
    /// As regras de criar e de editar (<paramref name="atual"/> é nula na criação): o pai existe e está ativo, a categoria não vai
    /// para dentro de si mesma, a árvore não passa da profundidade máxima e o nome não se repete entre irmãs.
    /// </summary>
    private static FalhaDeCategoria? Validar(ArvoreDeCategorias arvore, Categoria? atual, string nome, Guid? paiId)
    {
        var nivelDoPai = 0;
        if (paiId is { } id)
        {
            if (arvore.Obter(id) is not { } pai)
            {
                return FalhaDeCategoria.PaiNaoEncontrado;
            }

            if (atual is not null && arvore.EhDaSubarvore(atual.Id, id))
            {
                return FalhaDeCategoria.CicloNaoPermitido;
            }

            // Manter o pai de hoje vale mesmo que ele tenha sido desativado depois; escolher um pai inativo, não.
            if (!pai.Ativo && atual?.ParentId != id)
            {
                return FalhaDeCategoria.PaiInativo;
            }

            nivelDoPai = arvore.Nivel(id);
        }

        var altura = atual is null ? 1 : arvore.Altura(atual.Id);
        if (nivelDoPai + altura > ArvoreDeCategorias.ProfundidadeMaxima)
        {
            return FalhaDeCategoria.ProfundidadeExcedida;
        }

        var repetida = arvore.Filhas(paiId).Any(c => c.Id != atual?.Id && string.Equals(c.Nome, nome, StringComparison.OrdinalIgnoreCase));
        return repetida ? FalhaDeCategoria.NomeEmUso : null;
    }

    private async Task<ArvoreDeCategorias> CarregarAsync(bool rastrear, CancellationToken ct)
    {
        var consulta = rastrear ? db.Categorias : db.Categorias.AsNoTracking();
        return new ArvoreDeCategorias(await consulta.ToListAsync(ct));
    }

    private async Task<ResultadoDeCategoria> SalvarAsync(Categoria categoria, CancellationToken ct)
    {
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // Duas gravações simultâneas com o mesmo nome entre as mesmas irmãs: o índice único decide.
            return ResultadoDeCategoria.Erro(FalhaDeCategoria.NomeEmUso);
        }

        var arvore = await CarregarAsync(false, ct);
        return ResultadoDeCategoria.Ok(Mapear(categoria, arvore));
    }

    private static List<CategoriaResumoDto> Resumir(ArvoreDeCategorias arvore) =>
        [.. arvore.EmOrdemDeArvore().Select(c => new CategoriaResumoDto(c.Id, c.Nome, arvore.Caminho(c.Id), arvore.Nivel(c.Id), c.ParentId, c.Ativo, true))];

    private static CategoriaDto Mapear(Categoria c, ArvoreDeCategorias arvore) => new(c.Id, c.Nome, c.ParentId, arvore.Caminho(c.Id), c.Ativo, c.Version);

    private static IEnumerable<CategoriaResumoDto> Ordenar(IEnumerable<CategoriaResumoDto> itens, IReadOnlyList<OrdemSolicitada> ordens)
    {
        // Sem ordem pedida (ou só "caminho" crescente), vale a ordem da árvore, que já é a das linhas.
        if (ordens.Count == 0)
        {
            return itens;
        }

        IOrderedEnumerable<CategoriaResumoDto>? ordenado = null;
        foreach (var ordem in ordens)
        {
            var coluna = ordem.Coluna.ToLowerInvariant();
            if (!ColunasDeOrdem.Contains(coluna))
            {
                throw new ListagemInvalidaException("ordenar", $"Não é possível ordenar por '{ordem.Coluna}'.");
            }

            var decrescente = ordem.Direcao == DirecaoDeOrdem.Desc;
            ordenado = coluna switch
            {
                "ativo" => Aplicar(ordenado, itens, c => c.Ativo, Comparer<bool>.Default, decrescente),
                "nome" => Aplicar(ordenado, itens, c => c.Nome, OrdemDosTextos, decrescente),
                _ => Aplicar(ordenado, itens, c => c.Caminho, OrdemDosTextos, decrescente),
            };
        }

        return ordenado!;
    }

    private static IOrderedEnumerable<CategoriaResumoDto> Aplicar<TChave>(
        IOrderedEnumerable<CategoriaResumoDto>? ordenado,
        IEnumerable<CategoriaResumoDto> itens,
        Func<CategoriaResumoDto, TChave> chave,
        IComparer<TChave> comparador,
        bool decrescente) =>
        (ordenado, decrescente) switch
        {
            (null, false) => itens.OrderBy(chave, comparador),
            (null, true) => itens.OrderByDescending(chave, comparador),
            (_, false) => ordenado.ThenBy(chave, comparador),
            (_, true) => ordenado.ThenByDescending(chave, comparador),
        };
}
