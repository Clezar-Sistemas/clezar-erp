using ClezarERP.Application.Estoque.Importacao;
using ClezarERP.Application.Estoque.Produtos;
using ClezarERP.Infra.Data;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Estoque.Importacao;

/// <summary>
/// Grava as linhas de produto. A validação final é a do cadastro: cada linha passa pelo mesmo validador e pelo mesmo
/// <see cref="IProdutoService"/> que a tela usa, dentro de uma transação que só é confirmada se **todas** as linhas valem e não se pediu só
/// validar. Com qualquer erro (ou só validando), a transação é desfeita, inclusive os cadastros criados pelo caminho.
/// </summary>
public sealed class ImportadorDeProdutos(
    ClezarDbContext db,
    IProdutoService produtos,
    FontesDeCadastro fontes,
    IValidator<ProdutoRequest> validador) : IImportadorDeProdutos
{
    public async Task<ResultadoDeArquivo<ResultadoDaImportacaoDto>> ImportarAsync(ImportacaoDeProdutosRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);
        var linhas = dados.Linhas;
        if (linhas.Count is 0 or > LeitorDaImportacao.MaximoDeLinhas)
        {
            return new(null, linhas.Count == 0 ? "Não há nenhum produto para importar." : $"O limite é de {LeitorDaImportacao.MaximoDeLinhas} produtos por vez.");
        }

        var erros = new List<ErroDaImportacaoDto>();
        var criados = new Dictionary<string, int>(StringComparer.Ordinal);
        var gravados = new List<ProdutoCriadoDto>();

        await using var transacao = await db.Database.BeginTransactionAsync(ct);
        var catalogo = await CatalogoDaImportacao.CarregarAsync(db, fontes, ct);
        // Antes de criar qualquer coisa: depois, o que a planilha cria já contaria como existente.
        var novos = ConferidorDaImportacao.Novos(linhas, catalogo);
        var avisos = ConferidorDaImportacao.Avisos(linhas, catalogo);
        var referencias = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        try
        {
            foreach (var linha in linhas)
            {
                var valida = ValidadorDeLinha.Validar(linha, catalogo, dados.CriarCadastros, referencias, erros);
                if (valida is null)
                {
                    continue;
                }

                var ids = await ResolverCadastrosAsync(valida, catalogo, criados, ct);
                if (ids is null)
                {
                    erros.Add(new ErroDaImportacaoDto(linha.Linha, null, "Não foi possível criar um dos cadastros desta linha."));
                    continue;
                }

                var pedido = MontadorDoPedido.Montar(valida, ids);
                var conferencia = await validador.ValidateAsync(pedido, ct);
                if (!conferencia.IsValid)
                {
                    erros.AddRange(conferencia.Errors.Select(e => new ErroDaImportacaoDto(linha.Linha, ColunaDe(e.PropertyName), e.ErrorMessage)));
                    continue;
                }

                var resultado = await produtos.CriarAsync(pedido, ct);
                if (resultado.Sucesso)
                {
                    gravados.Add(new ProdutoCriadoDto(linha.Linha, resultado.Valor!.Id));
                }
                else
                {
                    erros.Add(new ErroDaImportacaoDto(linha.Linha, null, MensagemDe(resultado.Falha!.Value)));
                }
            }

            var aplicar = erros.Count == 0 && !dados.ApenasValidar;
            if (aplicar)
            {
                await transacao.CommitAsync(ct);
            }
            else
            {
                await transacao.RollbackAsync(ct);
            }

            db.ChangeTracker.Clear();
            List<CriadosNaImportacaoDto> criadosDeFato = aplicar ? [.. criados.Select(c => new CriadosNaImportacaoDto(c.Key, c.Value))] : [];
            return new(new ResultadoDaImportacaoDto(linhas.Count, gravados.Count, aplicar, criadosDeFato, erros, avisos, novos, aplicar ? gravados : []), null);
        }
        catch (DbUpdateException)
        {
            // Uma violação do banco (duas linhas com a mesma referência, por exemplo) aborta a transação inteira: nada foi gravado.
            db.ChangeTracker.Clear();
            erros.Add(new ErroDaImportacaoDto(0, null, "O banco recusou a gravação (provavelmente uma referência repetida). Nada foi gravado."));
            return new(new ResultadoDaImportacaoDto(linhas.Count, 0, false, [], erros, avisos, novos, []), null);
        }
    }

    private static string? ColunaDe(string propriedade) => ColunasImportaveis.Fixas.FirstOrDefault(c => c.Propriedade.Name == propriedade)?.Nome;

    /// <summary>Troca os nomes citados pelos ids, criando o que não existe. Nulo se algum não pôde ser criado.</summary>
    private static async Task<Dictionary<string, object?>?> ResolverCadastrosAsync(LinhaValida linha, CatalogoDaImportacao catalogo, Dictionary<string, int> criados, CancellationToken ct)
    {
        var ids = new Dictionary<string, object?>(StringComparer.Ordinal);
        foreach (var (coluna, nomes) in linha.Cadastros)
        {
            var cadastro = catalogo.Cadastros[coluna.Anotacao.Cadastro!];
            var achados = new List<Guid>();
            foreach (var nome in nomes)
            {
                var id = cadastro.Achar(nome) is [var item, ..] ? item.Id : await CriarAsync(cadastro, coluna.Nome, nome, criados, ct);
                if (id is null)
                {
                    return null;
                }

                achados.Add(id.Value);
            }

            ids[coluna.Propriedade.Name] = coluna.Varios ? achados : achados.Count > 0 ? achados[0] : null;
        }

        return ids;
    }

    /// <summary>Cria o que falta do nome: numa árvore, só os níveis do caminho que ainda não existem.</summary>
    private static async Task<Guid?> CriarAsync(CadastroDaImportacao cadastro, string coluna, string nome, Dictionary<string, int> criados, CancellationToken ct)
    {
        var partes = cadastro.Partes(nome);
        Guid? pai = null;
        for (var nivel = 0; nivel < partes.Length; nivel++)
        {
            if (cadastro.NoCaminho(partes.Take(nivel + 1)) is [var existente, ..])
            {
                pai = existente.Id;
                continue;
            }

            if (await cadastro.Fonte.Criar!(partes[nivel], pai, ct) is not { } novo)
            {
                return null;
            }

            cadastro.Incluir(novo, partes[nivel], pai);
            criados[coluna] = criados.GetValueOrDefault(coluna) + 1;
            pai = novo;
        }

        return pai;
    }

    private static string MensagemDe(FalhaDeProduto falha) => falha switch
    {
        FalhaDeProduto.ReferenciaEmUso => "A referência já está em uso.",
        FalhaDeProduto.MarcaInvalida => "A marca não existe ou está desativada.",
        FalhaDeProduto.CategoriaInvalida => "A categoria não existe ou está desativada.",
        FalhaDeProduto.ColecaoInvalida => "A coleção não existe ou está desativada.",
        FalhaDeProduto.ComposicaoInvalida => "A composição não existe ou está desativada.",
        FalhaDeProduto.GradeInvalida => "A grade não existe ou está desativada.",
        FalhaDeProduto.EstoqueInicialInvalido => "O estoque informado não bate com os tamanhos da grade.",
        _ => "O produto não pôde ser criado.",
    };
}
