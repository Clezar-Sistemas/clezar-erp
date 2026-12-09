using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Application.Estoque.Produtos;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Domain.Comum;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Listagem;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace ClezarERP.Infra.Services.Estoque;

/// <summary>
/// Produtos (REF) e seus SKUs. A criação gera um SKU por tamanho da grade; a grade não muda depois. Marca, categoria,
/// coleção, composição e grade têm de existir (e estar ativas quando escolhidas ou trocadas: um produto antigo pode continuar apontando
/// para uma marca que foi desativada). A referência única por empresa é garantida pelo índice da migration.
/// </summary>
public sealed class ProdutoService(ClezarDbContext db, IArmazenamentoDeImagens armazenamento) : IProdutoService
{
    private const string PrefixoAutomatico = "REF-";
    private const int DigitosAutomaticos = 5;

    private static readonly MapaDeListagem<Produto> Mapa = new MapaDeListagem<Produto>(p => p.Id)
        .Busca(p => p.Referencia, p => p.Nome)
        .Ordenavel("referencia", p => p.Referencia, padrao: true)
        .Ordenavel("nome", p => p.Nome)
        .Ordenavel("marca", p => p.Marca.Nome)
        .Ordenavel("grade", p => p.Grade.Nome)
        .Ordenavel("precoVarejo", p => p.PrecoVarejo)
        .Ordenavel("precoAtacado", p => p.PrecoAtacado)
        .Ordenavel("ativo", p => p.Ativo)
        .Ordenavel("criadoEm", p => p.CriadoEm)
        .FiltroTexto("referencia", p => p.Referencia)
        .FiltroTexto("nome", p => p.Nome)
        .FiltroIgual("ativo", p => p.Ativo, ConversoresDeFiltro.Booleano)
        .FiltroIgual("fechado", p => p.Fechado, ConversoresDeFiltro.Booleano)
        .FiltroIgual("marcaId", p => p.MarcaId, Identificador)
        .FiltroIgual("colecaoId", p => p.ColecaoId, IdentificadorOpcional)
        .FiltroIgual("composicaoId", p => p.ComposicaoId, IdentificadorOpcional)
        .FiltroIgual("gradeId", p => p.GradeId, Identificador);

    private static (bool Ok, Guid Valor) Identificador(string texto) => (Guid.TryParse(texto, out var id), id);

    private static (bool Ok, Guid? Valor) IdentificadorOpcional(string texto) => (Guid.TryParse(texto, out var id), id);

    public async Task<PaginaDeResultado<ProdutoResumoDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(parametros);
        var consulta = db.Produtos.AsNoTracking();
        var arvore = await CarregarArvoreAsync(ct);

        (consulta, parametros) = FiltroPorCategoria.Aplicar(consulta, parametros, arvore);

        var pagina = await consulta.ListarAsync(
            Mapa,
            parametros,
            p => new LinhaDeProduto(
                p.Id,
                p.Referencia,
                p.Nome,
                p.MarcaId,
                p.Marca.Nome,
                p.CategoriaId,
                p.ColecaoId,
                p.Colecao == null ? null : p.Colecao.Nome,
                p.GradeId,
                p.Grade.Nome,
                p.Fechado,
                p.PrecoVarejo,
                p.PrecoAtacado,
                p.Ativo,
                p.Imagens.OrderBy(i => i.Ordem).Select(i => i.Chave).FirstOrDefault()),
            ct);

        return new PaginaDeResultado<ProdutoResumoDto>(
            [.. pagina.Itens.Select(l => new ProdutoResumoDto(
                l.Id, l.Referencia, l.Nome, l.MarcaId, l.Marca, l.CategoriaId, CaminhoDe(arvore, l.CategoriaId), l.ColecaoId, l.Colecao,
                l.GradeId, l.Grade, l.Fechado, l.PrecoVarejo, l.PrecoAtacado, l.Ativo, l.ImagemChave is null ? null : armazenamento.UrlDe(l.ImagemChave)))],
            pagina.Total);
    }

    public async Task<ResultadoDeProduto> ObterAsync(Guid id, CancellationToken ct)
    {
        var produto = await Completos(db.Produtos.AsNoTracking()).SingleOrDefaultAsync(p => p.Id == id, ct);
        return produto is null ? ResultadoDeProduto.Erro(FalhaDeProduto.NaoEncontrado) : ResultadoDeProduto.Ok(Mapear(produto, await CarregarArvoreAsync(ct)));
    }

    public async Task<ResultadoDeProduto> CriarAsync(ProdutoRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);
        var referencia = dados.Referencia.Trim();
        if (referencia.Length == 0)
        {
            referencia = await ProximaReferenciaAutomaticaAsync(ct);
        }

        if (await ReferenciaEmUsoAsync(referencia, null, ct))
        {
            return ResultadoDeProduto.Erro(FalhaDeProduto.ReferenciaEmUso);
        }

        var falha = await ValidarReferenciasAsync(dados, null, ct);
        if (falha is not null)
        {
            return ResultadoDeProduto.Erro(falha.Value);
        }

        var produto = new Produto { GradeId = dados.GradeId };
        Preencher(produto, dados, referencia);

        // Um SKU por tamanho da grade. Pelo DbSet de SKUs, não pela coleção: o SKU já nasce com Id (ver GradeService).
        var tamanhos = await db.Tamanhos.AsNoTracking().Where(t => t.GradeId == dados.GradeId).Select(t => new { t.Id, t.Nome }).ToListAsync(ct);
        var skus = tamanhos.Select(t => new Sku { ProdutoId = produto.Id, TamanhoId = t.Id }).ToList();

        // O estoque inicial vem pelo nome do tamanho (único na grade) e vira uma movimentação de entrada, não um saldo solto.
        var inicial = dados.EstoqueInicial ?? [];
        var nomes = inicial.Select(e => e.Tamanho.Trim().ToUpperInvariant()).ToList();
        if (nomes.Distinct().Count() != nomes.Count || nomes.Any(n => !tamanhos.Any(t => t.Nome.Equals(n, StringComparison.OrdinalIgnoreCase))))
        {
            return ResultadoDeProduto.Erro(FalhaDeProduto.EstoqueInicialInvalido);
        }

        var nomesDosPrecos = (dados.PrecosDosTamanhos ?? []).Select(e => e.Tamanho.Trim().ToUpperInvariant()).ToList();
        if (nomesDosPrecos.Distinct().Count() != nomesDosPrecos.Count || nomesDosPrecos.Any(n => !tamanhos.Any(t => t.Nome.Equals(n, StringComparison.OrdinalIgnoreCase))))
        {
            return ResultadoDeProduto.Erro(FalhaDeProduto.PrecoDeTamanhoInvalido);
        }

        AplicarPrecosDosTamanhos(produto, skus, tamanhos.ToDictionary(t => t.Id, t => t.Nome), dados);
        db.Produtos.Add(produto);
        db.Skus.AddRange(skus);
        db.ProdutoSelos.AddRange((dados.SeloIds ?? []).Distinct().Select(s => new ProdutoSelo { ProdutoId = produto.Id, SeloId = s }));
        foreach (var linha in inicial.Where(e => e.Quantidade > 0))
        {
            var tamanho = tamanhos.Single(t => t.Nome.Equals(linha.Tamanho.Trim(), StringComparison.OrdinalIgnoreCase));
            RegistroDeMovimento.Aplicar(db, null, skus.Single(s => s.TamanhoId == tamanho.Id).Id, TipoDeMovimentacao.EstoqueInicial, linha.Quantidade, null);
        }

        return await SalvarAsync(produto.Id, ct);
    }

    public async Task<ResultadoDeProduto> AtualizarAsync(Guid id, ProdutoRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);
        var produto = await db.Produtos.SingleOrDefaultAsync(p => p.Id == id, ct);
        if (produto is null)
        {
            return ResultadoDeProduto.Erro(FalhaDeProduto.NaoEncontrado);
        }

        if (dados.GradeId != produto.GradeId)
        {
            return ResultadoDeProduto.Erro(FalhaDeProduto.GradeNaoMuda);
        }

        // Em branco na edição mantém a referência que o produto já tem (a automática só nasce na criação).
        var referencia = dados.Referencia.Trim();
        if (referencia.Length == 0)
        {
            referencia = produto.Referencia;
        }

        if (await ReferenciaEmUsoAsync(referencia, id, ct))
        {
            return ResultadoDeProduto.Erro(FalhaDeProduto.ReferenciaEmUso);
        }

        var falha = await ValidarReferenciasAsync(dados, produto, ct);
        if (falha is not null)
        {
            return ResultadoDeProduto.Erro(falha.Value);
        }

        Preencher(produto, dados, referencia);
        var skusDoProduto = await db.Skus.Include(s => s.Tamanho).Where(s => s.ProdutoId == id).ToListAsync(ct);
        var nomesDosPrecos = (dados.PrecosDosTamanhos ?? []).Select(e => e.Tamanho.Trim().ToUpperInvariant()).ToList();
        if (nomesDosPrecos.Distinct().Count() != nomesDosPrecos.Count || nomesDosPrecos.Any(n => !skusDoProduto.Any(s => s.Tamanho.Nome.Equals(n, StringComparison.OrdinalIgnoreCase))))
        {
            return ResultadoDeProduto.Erro(FalhaDeProduto.PrecoDeTamanhoInvalido);
        }

        AplicarPrecosDosTamanhos(produto, skusDoProduto, skusDoProduto.ToDictionary(s => s.TamanhoId, s => s.Tamanho.Nome), dados);
        if (skusDoProduto.Any(s => db.Entry(s).State == EntityState.Modified))
        {
            // Mudar só o preço de um tamanho também é editar o produto: muda a versão e vale o controle de edição concorrente.
            db.Entry(produto).Property(x => x.Nome).IsModified = true;
        }

        if (dados.SeloIds is not null)
        {
            await TrocarSelosAsync(produto, dados.SeloIds, ct);
        }

        // Quem editou partiu de uma versão: se outra pessoa salvou no meio, o banco recusa (409), sem sobrescrever.
        db.Entry(produto).Property(p => p.Version).OriginalValue = dados.Versao!.Value;
        return await SalvarAsync(id, ct);
    }

    public async Task<ResultadoDeProduto> AlterarSituacaoAsync(Guid id, bool ativo, CancellationToken ct)
    {
        var produto = await db.Produtos.SingleOrDefaultAsync(p => p.Id == id, ct);
        if (produto is null)
        {
            return ResultadoDeProduto.Erro(FalhaDeProduto.NaoEncontrado);
        }

        produto.Ativo = ativo;
        return await SalvarAsync(id, ct);
    }

    private async Task TrocarSelosAsync(Produto produto, IReadOnlyList<Guid> escolhidos, CancellationToken ct)
    {
        var atuais = await db.ProdutoSelos.Where(s => s.ProdutoId == produto.Id).ToListAsync(ct);
        var sairam = atuais.Where(a => !escolhidos.Contains(a.SeloId)).ToList();
        var entraram = escolhidos.Distinct().Where(id => atuais.All(a => a.SeloId != id)).ToList();
        if (sairam.Count == 0 && entraram.Count == 0)
        {
            return;
        }

        db.ProdutoSelos.RemoveRange(sairam);
        db.ProdutoSelos.AddRange(entraram.Select(s => new ProdutoSelo { ProdutoId = produto.Id, SeloId = s }));

        // Trocar só os selos também é editar o produto: muda a versão e vale o controle de edição concorrente.
        db.Entry(produto).Property(p => p.Nome).IsModified = true;
    }

    /// <summary>
    /// Desligado o preço por tamanho, os SKUs voltam a ficar sem preço próprio. Ligado, cada tamanho recebe o que veio na lista
    /// (em branco usa o do produto); a lista nula mantém o que os tamanhos já têm.
    /// </summary>
    private static void AplicarPrecosDosTamanhos(Produto produto, IReadOnlyList<Sku> skus, Dictionary<Guid, string> nomes, ProdutoRequest dados)
    {
        if (!dados.PrecoPorTamanho)
        {
            foreach (var sku in skus)
            {
                sku.PrecoVarejo = null;
                sku.PrecoAtacado = null;
            }

            return;
        }

        if (dados.PrecosDosTamanhos is null)
        {
            return;
        }

        foreach (var sku in skus)
        {
            var preco = dados.PrecosDosTamanhos.FirstOrDefault(e => e.Tamanho.Trim().Equals(nomes[sku.TamanhoId], StringComparison.OrdinalIgnoreCase));
            sku.PrecoVarejo = preco?.PrecoVarejo;
            sku.PrecoAtacado = preco?.PrecoAtacado;
        }
    }

    private static void Preencher(Produto produto, ProdutoRequest dados, string referencia)
    {
        produto.Referencia = referencia;
        produto.Nome = dados.Nome.Trim();
        produto.MarcaId = dados.MarcaId;
        produto.CategoriaId = dados.CategoriaId;
        produto.ColecaoId = dados.ColecaoId;
        produto.ComposicaoId = dados.ComposicaoId;
        produto.Fechado = dados.Fechado;
        produto.PrecoVarejo = dados.PrecoVarejo;
        produto.PrecoAtacado = dados.PrecoAtacado;
        produto.PrecoPorTamanho = dados.PrecoPorTamanho;
        produto.Custo = dados.Custo;
    }

    /// <summary>Marca, categoria, coleção e grade têm de existir; as que foram escolhidas ou trocadas agora, também ativas.</summary>
    private async Task<FalhaDeProduto?> ValidarReferenciasAsync(ProdutoRequest dados, Produto? atual, CancellationToken ct)
    {
        // Os atuais, fora das consultas: na criação não há produto atual, e dentro da expressão isso viraria erro.
        Guid? marcaAtual = atual?.MarcaId, categoriaAtual = atual?.CategoriaId, colecaoAtual = atual?.ColecaoId, composicaoAtual = atual?.ComposicaoId;

        if (!await db.Marcas.AnyAsync(m => m.Id == dados.MarcaId && (m.Ativo || m.Id == marcaAtual), ct))
        {
            return FalhaDeProduto.MarcaInvalida;
        }

        if (dados.CategoriaId is { } categoria && !await db.Categorias.AnyAsync(c => c.Id == categoria && (c.Ativo || c.Id == categoriaAtual), ct))
        {
            return FalhaDeProduto.CategoriaInvalida;
        }

        if (dados.ColecaoId is { } colecao && !await db.Colecoes.AnyAsync(c => c.Id == colecao && (c.Ativo || c.Id == colecaoAtual), ct))
        {
            return FalhaDeProduto.ColecaoInvalida;
        }

        if (dados.ComposicaoId is { } composicao && !await db.Composicoes.AnyAsync(c => c.Id == composicao && (c.Ativo || c.Id == composicaoAtual), ct))
        {
            return FalhaDeProduto.ComposicaoInvalida;
        }

        if (dados.SeloIds is { Count: > 0 })
        {
            // Os que o produto já tem podem continuar, mesmo desativados.
            var produtoAtual = atual?.Id;
            var pedidos = dados.SeloIds.Distinct().ToList();
            var aceitos = await db.Selos.CountAsync(s => pedidos.Contains(s.Id) && (s.Ativo || db.ProdutoSelos.Any(v => v.ProdutoId == produtoAtual && v.SeloId == s.Id)), ct);
            if (aceitos != pedidos.Count)
            {
                return FalhaDeProduto.SeloInvalido;
            }
        }

        // A grade só se escolhe na criação (na atualização já é a do produto).
        if (atual is null && !await db.Grades.AnyAsync(g => g.Id == dados.GradeId && g.Ativo, ct))
        {
            return FalhaDeProduto.GradeInvalida;
        }

        return null;
    }

    private async Task<ResultadoDeProduto> SalvarAsync(Guid id, CancellationToken ct)
    {
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // Duas gravações simultâneas com a mesma referência: o índice único decide.
            return ResultadoDeProduto.Erro(FalhaDeProduto.ReferenciaEmUso);
        }

        db.ChangeTracker.Clear();
        return await ObterAsync(id, ct);
    }

    /// <summary>
    /// A referência de quem não informou: REF- e cinco dígitos, seguindo a maior já usada na empresa (REF-00001, REF-00002...).
    /// O filtro de empresa é o do contexto; o índice único segura a corrida de dois cadastros ao mesmo tempo.
    /// </summary>
    private async Task<string> ProximaReferenciaAutomaticaAsync(CancellationToken ct)
    {
        var usadas = await db.Produtos.AsNoTracking().Where(p => p.Referencia.StartsWith(PrefixoAutomatico)).Select(p => p.Referencia).ToListAsync(ct);
        var maior = usadas
            .Select(r => r[PrefixoAutomatico.Length..])
            .Where(n => n.Length == DigitosAutomaticos && n.All(char.IsAsciiDigit))
            .Select(n => int.Parse(n, System.Globalization.CultureInfo.InvariantCulture))
            .DefaultIfEmpty(0)
            .Max();
        return $"{PrefixoAutomatico}{(maior + 1).ToString("D5", System.Globalization.CultureInfo.InvariantCulture)}";
    }

    private Task<bool> ReferenciaEmUsoAsync(string referencia, Guid? ignorarId, CancellationToken ct)
    {
        var minuscula = referencia.ToLowerInvariant();

        // Tem de virar lower(referencia) no SQL, igual ao índice único da migration; string.Equals não garante essa tradução.
#pragma warning disable CA1862
        return db.Produtos.AnyAsync(p => p.Referencia.ToLower() == minuscula && p.Id != ignorarId, ct);
#pragma warning restore CA1862
    }

    private static IQueryable<Produto> Completos(IQueryable<Produto> consulta) =>
        consulta.Include(p => p.Marca).Include(p => p.Categoria).Include(p => p.Colecao).Include(p => p.Composicao).Include(p => p.Grade).Include(p => p.Skus).ThenInclude(s => s.Tamanho).Include(p => p.Skus).ThenInclude(s => s.Saldo).Include(p => p.Imagens).Include(p => p.Selos).ThenInclude(s => s.Selo);

    private async Task<ArvoreDeCategorias<Categoria>> CarregarArvoreAsync(CancellationToken ct) => new(await db.Categorias.AsNoTracking().ToListAsync(ct));

    private static string? CaminhoDe(ArvoreDeCategorias<Categoria> arvore, Guid? categoriaId) => categoriaId is { } id ? arvore.Caminho(id) : null;

    private ProdutoDto Mapear(Produto p, ArvoreDeCategorias<Categoria> arvore) =>
        new(
            p.Id,
            p.Referencia,
            p.Nome,
            p.MarcaId,
            p.Marca.Nome,
            p.CategoriaId,
            CaminhoDe(arvore, p.CategoriaId),
            p.ColecaoId,
            p.Colecao?.Nome,
            p.ComposicaoId,
            p.Composicao?.Nome,
            p.Fechado,
            p.GradeId,
            p.Grade.Nome,
            p.PrecoVarejo,
            p.PrecoAtacado,
            p.PrecoPorTamanho,
            p.Custo,
            p.Ativo,
            [.. p.Skus.OrderBy(s => s.Tamanho.Ordem).Select(s => new SkuDto(s.Id, s.TamanhoId, s.Tamanho.Nome, s.Saldo?.Quantidade ?? 0, p.PrecoPorTamanho ? s.PrecoVarejo : null, p.PrecoPorTamanho ? s.PrecoAtacado : null))],
            [.. p.Imagens.OrderBy(i => i.Ordem).Select((i, posicao) => new ImagemDto(i.Id, armazenamento.UrlDe(i.Chave), posicao == 0))],
            [.. p.Selos.OrderBy(s => s.Selo.Nome).Select(s => new SeloDoProdutoDto(s.SeloId, s.Selo.Nome, s.Selo.ImagemChave is null ? null : armazenamento.UrlDe(s.Selo.ImagemChave)))],
            p.Version);

    internal sealed record LinhaDeProduto(
        Guid Id,
        string Referencia,
        string Nome,
        Guid MarcaId,
        string Marca,
        Guid? CategoriaId,
        Guid? ColecaoId,
        string? Colecao,
        Guid GradeId,
        string Grade,
        bool Fechado,
        decimal PrecoVarejo,
        decimal PrecoAtacado,
        bool Ativo,
        string? ImagemChave);
}
