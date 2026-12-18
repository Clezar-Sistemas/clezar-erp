using ClezarERP.Application.Comum.Categorias;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Domain.Comum;
using ClezarERP.Domain.Entities.Comum;
using ClezarERP.Domain.Textos;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace ClezarERP.Infra.Services.Comum;

/// <summary>
/// Regras de toda categoria em árvore: listar (em ordem de árvore, com busca e filtro), obter, criar, atualizar e ativar/desativar,
/// com nome único entre irmãs, ciclo, profundidade máxima e controle de edição concorrente. São poucas por empresa, então a árvore
/// inteira é carregada e as regras (ciclo, profundidade, caminho, ordem) rodam em memória sobre <see cref="ArvoreDeCategorias{T}"/>;
/// o banco garante só o que não pode falhar (nome único entre irmãs, índice no fim da migration, e RLS). Cada categoria só diz como
/// mostrar o registro (<see cref="CriarResumo"/> e <see cref="Mapear"/>) e, se tiver campo próprio, como gravá-lo
/// (<see cref="Aplicar"/>) e filtrar por ele (<see cref="FiltroProprio"/>); o resto é igual para todas.
/// </summary>
public abstract class CategoriaEmArvoreService<TEntidade, TDto, TResumo, TRequest>(ClezarDbContext db) : ICategoriaEmArvoreService<TDto, TResumo, TRequest>
    where TEntidade : CategoriaEmArvore, new()
    where TDto : ICategoriaEmArvoreDto
    where TRequest : ICategoriaEmArvoreRequest
{
    private static readonly string[] ColunasDeOrdem = ["caminho", "nome", "ativo"];

    private static readonly Comparer<string> OrdemDosTextos = Comparer<string>.Create(TextoParaComparar.Comparar);

    /// <summary>Uma categoria no lugar dela na árvore: com o caminho, o nível e se foi achada (e não só trazida de contexto).</summary>
    private sealed record Linha(TEntidade Categoria, string Caminho, int Nivel, bool Encontrada);

    /// <summary>A linha da listagem e dos seletores. <paramref name="encontrada"/> é falsa para as que vêm só de contexto.</summary>
    protected abstract TResumo CriarResumo(TEntidade categoria, string caminho, int nivel, bool encontrada);

    /// <summary>Todos os dados da categoria, para a consulta e a edição.</summary>
    protected abstract TDto Mapear(TEntidade categoria, string caminho);

    /// <summary>
    /// Copia os campos próprios da categoria (além do nome e da categoria de cima) do pedido para o registro. <paramref name="arvore"/>
    /// é a árvore carregada antes de qualquer mudança. Padrão: não há.
    /// </summary>
    protected virtual void Aplicar(TEntidade categoria, TRequest dados, ArvoreDeCategorias<TEntidade> arvore)
    {
    }

    /// <summary>
    /// Filtro de coluna própria da categoria ("natureza"). Devolve a condição, ou nulo se a coluna não é conhecida; valor inválido
    /// lança <see cref="ListagemInvalidaException"/>. Padrão: nenhuma coluna própria.
    /// </summary>
    protected virtual Func<TEntidade, bool>? FiltroProprio(string coluna, string valor) => null;

    public async Task<IReadOnlyList<TResumo>> ArvoreAsync(CancellationToken ct)
    {
        var arvore = await CarregarAsync(false, ct);
        return [.. Linhas(arvore).Select(Resumir)];
    }

    public async Task<PaginaDeResultado<TResumo>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(parametros);
        var arvore = await CarregarAsync(false, ct);
        var todas = Linhas(arvore);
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
                        throw new ListagemInvalidaException("filtro", "Um dos filtros tem um valor que não vale. Limpe os filtros e tente de novo.");
                    }

                    situacaoPedida = ativo;
                    itens = itens.Where(l => l.Categoria.Ativo == ativo);
                    break;
                case "caminho":
                    itens = itens.Where(l => TextoParaComparar.Normalizar(l.Caminho).Contains(valor, StringComparison.Ordinal));
                    break;
                case "nome":
                    itens = itens.Where(l => TextoParaComparar.Normalizar(l.Categoria.Nome).Contains(valor, StringComparison.Ordinal));
                    break;
                default:
                    var condicao = FiltroProprio(filtro.Coluna, filtro.Valor)
                        ?? throw new ListagemInvalidaException("filtro", "Não é possível filtrar a lista por esse campo.");
                    itens = itens.Where(l => condicao(l.Categoria));
                    break;
            }
        }

        if (!string.IsNullOrWhiteSpace(parametros.Busca))
        {
            var busca = TextoParaComparar.Normalizar(parametros.Busca);
            itens = itens.Where(l => TextoParaComparar.Normalizar(l.Caminho).Contains(busca, StringComparison.Ordinal));
        }

        var ordens = parametros.OrdensSolicitadas();
        List<Linha> resultado;
        if (EmOrdemDaArvore(ordens))
        {
            // Na ordem da árvore, cada achada vem no lugar dela: com as categorias de cima (para saber de quem é) e as de baixo.
            // As de baixo respeitam a situação pedida (com "só ativas", uma subcategoria desativada não aparece). As que vêm só
            // de contexto têm Encontrada falsa.
            var achadas = itens.Select(l => l.Categoria.Id).ToHashSet();
            var incluidas = arvore.NoContexto(achadas, c => situacaoPedida is null || c.Ativo == situacaoPedida);
            incluidas.UnionWith(achadas);
            resultado = [.. todas.Where(l => incluidas.Contains(l.Categoria.Id)).Select(l => l with { Encontrada = achadas.Contains(l.Categoria.Id) })];
        }
        else
        {
            // Ordenar por outra coluna desfaz a árvore: só as achadas, sem contexto.
            resultado = [.. Ordenar(itens, ordens)];
        }

        return new PaginaDeResultado<TResumo>([.. resultado.Skip(parametros.Deslocamento()).Take(parametros.Tamanho).Select(Resumir)], resultado.Count);
    }

    /// <summary>Sem ordem pedida, ou só por caminho crescente: a ordem em que a árvore se lê.</summary>
    private static bool EmOrdemDaArvore(IReadOnlyList<OrdemSolicitada> ordens) =>
        ordens.Count == 0 || (ordens.Count == 1 && ordens[0].Coluna.Equals("caminho", StringComparison.OrdinalIgnoreCase) && ordens[0].Direcao == DirecaoDeOrdem.Asc);

    public async Task<ResultadoDeCategoria<TDto>> ObterAsync(Guid id, CancellationToken ct)
    {
        var arvore = await CarregarAsync(false, ct);
        return arvore.Obter(id) is { } categoria
            ? ResultadoDeCategoria.Ok(Mapear(categoria, arvore.Caminho(id)))
            : ResultadoDeCategoria.Erro<TDto>(FalhaDeCategoria.NaoEncontrada);
    }

    public async Task<ResultadoDeCategoria<TDto>> CriarAsync(TRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);
        var arvore = await CarregarAsync(true, ct);
        var nome = dados.Nome.Trim();

        if (Validar(arvore, null, nome, dados.ParentId) is { } falha)
        {
            return ResultadoDeCategoria.Erro<TDto>(falha);
        }

        var categoria = new TEntidade { Nome = nome, ParentId = dados.ParentId };
        Aplicar(categoria, dados, arvore);
        db.Set<TEntidade>().Add(categoria);
        return await SalvarAsync(categoria, ct);
    }

    public async Task<ResultadoDeCategoria<TDto>> AtualizarAsync(Guid id, TRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);
        var arvore = await CarregarAsync(true, ct);
        if (arvore.Obter(id) is not { } categoria)
        {
            return ResultadoDeCategoria.Erro<TDto>(FalhaDeCategoria.NaoEncontrada);
        }

        var nome = dados.Nome.Trim();
        if (Validar(arvore, categoria, nome, dados.ParentId) is { } falha)
        {
            return ResultadoDeCategoria.Erro<TDto>(falha);
        }

        categoria.Nome = nome;
        categoria.ParentId = dados.ParentId;
        Aplicar(categoria, dados, arvore);

        // Quem editou partiu de uma versão: se outra pessoa salvou no meio, o banco recusa (409), sem sobrescrever.
        db.Entry(categoria).Property(c => c.Version).OriginalValue = dados.Versao!.Value;
        return await SalvarAsync(categoria, ct);
    }

    public async Task<ResultadoDeCategoria<TDto>> AlterarSituacaoAsync(Guid id, bool ativo, CancellationToken ct)
    {
        var arvore = await CarregarAsync(true, ct);
        if (arvore.Obter(id) is not { } categoria)
        {
            return ResultadoDeCategoria.Erro<TDto>(FalhaDeCategoria.NaoEncontrada);
        }

        if (!ativo && arvore.TemFilhasAtivas(id))
        {
            return ResultadoDeCategoria.Erro<TDto>(FalhaDeCategoria.TemFilhasAtivas);
        }

        if (ativo && categoria.ParentId is { } pai && arvore.Obter(pai) is { Ativo: false })
        {
            return ResultadoDeCategoria.Erro<TDto>(FalhaDeCategoria.PaiInativo);
        }

        categoria.Ativo = ativo;
        await db.SaveChangesAsync(ct);
        return ResultadoDeCategoria.Ok(Mapear(categoria, arvore.Caminho(id)));
    }

    /// <summary>
    /// As regras de criar e de editar (<paramref name="atual"/> é nula na criação): o pai existe e está ativo, a categoria não vai
    /// para dentro de si mesma, a árvore não passa da profundidade máxima e o nome não se repete entre irmãs.
    /// </summary>
    private static FalhaDeCategoria? Validar(ArvoreDeCategorias<TEntidade> arvore, TEntidade? atual, string nome, Guid? paiId)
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
        if (nivelDoPai + altura > ArvoreDeCategorias<TEntidade>.ProfundidadeMaxima)
        {
            return FalhaDeCategoria.ProfundidadeExcedida;
        }

        var repetida = arvore.Filhas(paiId).Any(c => c.Id != atual?.Id && string.Equals(c.Nome, nome, StringComparison.OrdinalIgnoreCase));
        return repetida ? FalhaDeCategoria.NomeEmUso : null;
    }

    private async Task<ArvoreDeCategorias<TEntidade>> CarregarAsync(bool rastrear, CancellationToken ct)
    {
        var consulta = rastrear ? db.Set<TEntidade>() : db.Set<TEntidade>().AsNoTracking();
        return new ArvoreDeCategorias<TEntidade>(await consulta.ToListAsync(ct));
    }

    private async Task<ResultadoDeCategoria<TDto>> SalvarAsync(TEntidade categoria, CancellationToken ct)
    {
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // Duas gravações simultâneas com o mesmo nome entre as mesmas irmãs: o índice único decide.
            return ResultadoDeCategoria.Erro<TDto>(FalhaDeCategoria.NomeEmUso);
        }

        var arvore = await CarregarAsync(false, ct);
        return ResultadoDeCategoria.Ok(Mapear(categoria, arvore.Caminho(categoria.Id)));
    }

    private static List<Linha> Linhas(ArvoreDeCategorias<TEntidade> arvore) =>
        [.. arvore.EmOrdemDeArvore().Select(c => new Linha(c, arvore.Caminho(c.Id), arvore.Nivel(c.Id), true))];

    private TResumo Resumir(Linha l) => CriarResumo(l.Categoria, l.Caminho, l.Nivel, l.Encontrada);

    private static IEnumerable<Linha> Ordenar(IEnumerable<Linha> itens, IReadOnlyList<OrdemSolicitada> ordens)
    {
        // Sem ordem pedida (ou só "caminho" crescente), vale a ordem da árvore, que já é a das linhas.
        if (ordens.Count == 0)
        {
            return itens;
        }

        IOrderedEnumerable<Linha>? ordenado = null;
        foreach (var ordem in ordens)
        {
            var coluna = ordem.Coluna.ToLowerInvariant();
            if (!ColunasDeOrdem.Contains(coluna))
            {
                throw new ListagemInvalidaException("ordenar", "Não é possível ordenar a lista por esse campo.");
            }

            var decrescente = ordem.Direcao == DirecaoDeOrdem.Desc;
            ordenado = coluna switch
            {
                "ativo" => Aplicar(ordenado, itens, l => l.Categoria.Ativo, Comparer<bool>.Default, decrescente),
                "nome" => Aplicar(ordenado, itens, l => l.Categoria.Nome, OrdemDosTextos, decrescente),
                _ => Aplicar(ordenado, itens, l => l.Caminho, OrdemDosTextos, decrescente),
            };
        }

        return ordenado!;
    }

    private static IOrderedEnumerable<Linha> Aplicar<TChave>(IOrderedEnumerable<Linha>? ordenado, IEnumerable<Linha> itens, Func<Linha, TChave> chave, IComparer<TChave> comparador, bool decrescente) =>
        (ordenado, decrescente) switch
        {
            (null, false) => itens.OrderBy(chave, comparador),
            (null, true) => itens.OrderByDescending(chave, comparador),
            (_, false) => ordenado.ThenBy(chave, comparador),
            (_, true) => ordenado.ThenByDescending(chave, comparador),
        };
}
