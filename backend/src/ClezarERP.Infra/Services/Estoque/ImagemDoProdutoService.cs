using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Application.Estoque.Produtos;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Comum;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Estoque;

/// <summary>
/// Fotos do produto: uma principal (ordem 0) e até 4 extras. O arquivo vai para o armazenamento primeiro e a linha para o
/// banco depois; se o banco falhar, o arquivo é apagado (e na remoção, é a linha que sai primeiro, para nunca sobrar linha
/// apontando para um arquivo que não existe).
/// </summary>
public sealed class ImagemDoProdutoService(ClezarDbContext db, IArmazenamentoDeImagens armazenamento, IProdutoService produtos) : IImagemDoProdutoService
{
    /// <summary>Tamanho máximo do arquivo, já reduzido pelo desktop (a foto de câmera sem redução passa fácil de 5 MB).</summary>
    public const int TamanhoMaximoEmBytes = 3 * 1024 * 1024;

    public async Task<ResultadoDeProduto> AdicionarAsync(Guid produtoId, ImagemRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        if (!await db.Produtos.AnyAsync(p => p.Id == produtoId, ct))
        {
            return ResultadoDeProduto.Erro(FalhaDeProduto.NaoEncontrado);
        }

        var existentes = await db.ProdutoImagens.Where(i => i.ProdutoId == produtoId).Select(i => i.Ordem).ToListAsync(ct);
        if (existentes.Count >= ProdutoImagem.MaximoPorProduto)
        {
            return ResultadoDeProduto.Erro(FalhaDeProduto.LimiteDeImagens);
        }

        if (!ImagemEmBase64.TentarLer(dados.DadosBase64, TamanhoMaximoEmBytes, out var conteudo, out var tipo, out var extensao))
        {
            return ResultadoDeProduto.Erro(FalhaDeProduto.ImagemInvalida);
        }

        // O prefixo da empresa isola uma da outra no armazenamento, como o empresa_id isola no banco.
        var chave = $"{db.EmpresaAtual}/{Guid.NewGuid():N}.{extensao}";
        await armazenamento.SalvarAsync(chave, conteudo, tipo, ct);
        try
        {
            db.ProdutoImagens.Add(new ProdutoImagem { ProdutoId = produtoId, Chave = chave, TipoDoArquivo = tipo, Ordem = existentes.Count == 0 ? 0 : existentes.Max() + 1 });
            await db.SaveChangesAsync(ct);
        }
        catch
        {
            await armazenamento.ExcluirAsync(chave, CancellationToken.None);
            throw;
        }

        db.ChangeTracker.Clear();
        return await produtos.ObterAsync(produtoId, ct);
    }

    public async Task<ResultadoDeProduto> RemoverAsync(Guid produtoId, Guid imagemId, CancellationToken ct)
    {
        var imagens = await db.ProdutoImagens.Where(i => i.ProdutoId == produtoId).OrderBy(i => i.Ordem).ToListAsync(ct);
        var imagem = imagens.SingleOrDefault(i => i.Id == imagemId);
        if (imagem is null)
        {
            return ResultadoDeProduto.Erro(await db.Produtos.AnyAsync(p => p.Id == produtoId, ct) ? FalhaDeProduto.ImagemNaoEncontrada : FalhaDeProduto.NaoEncontrado);
        }

        db.ProdutoImagens.Remove(imagem);
        Renumerar(imagens.Where(i => i.Id != imagemId));
        await db.SaveChangesAsync(ct);

        // Já saiu do banco: se apagar o arquivo falhar, sobra só um arquivo órfão (barato), nunca uma foto quebrada na tela.
        try
        {
            await armazenamento.ExcluirAsync(imagem.Chave, ct);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or Amazon.S3.AmazonS3Exception)
        {
            // Arquivo órfão: não derruba a remoção.
        }

        db.ChangeTracker.Clear();
        return await produtos.ObterAsync(produtoId, ct);
    }

    public async Task<ResultadoDeProduto> TornarPrincipalAsync(Guid produtoId, Guid imagemId, CancellationToken ct)
    {
        var imagens = await db.ProdutoImagens.Where(i => i.ProdutoId == produtoId).OrderBy(i => i.Ordem).ToListAsync(ct);
        var escolhida = imagens.SingleOrDefault(i => i.Id == imagemId);
        if (escolhida is null)
        {
            return ResultadoDeProduto.Erro(await db.Produtos.AnyAsync(p => p.Id == produtoId, ct) ? FalhaDeProduto.ImagemNaoEncontrada : FalhaDeProduto.NaoEncontrado);
        }

        Renumerar(imagens.Where(i => i.Id == imagemId).Concat(imagens.Where(i => i.Id != imagemId)));
        await db.SaveChangesAsync(ct);
        db.ChangeTracker.Clear();
        return await produtos.ObterAsync(produtoId, ct);
    }

    public async Task<ResultadoDeProduto> ReordenarAsync(Guid produtoId, OrdemDasImagensRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        var imagens = await db.ProdutoImagens.Where(i => i.ProdutoId == produtoId).ToListAsync(ct);
        if (imagens.Count == 0 && !await db.Produtos.AnyAsync(p => p.Id == produtoId, ct))
        {
            return ResultadoDeProduto.Erro(FalhaDeProduto.NaoEncontrado);
        }

        var pedidas = dados.ImagemIds.Distinct().ToList();
        if (pedidas.Count != dados.ImagemIds.Count || pedidas.Count != imagens.Count || imagens.Any(i => !pedidas.Contains(i.Id)))
        {
            return ResultadoDeProduto.Erro(FalhaDeProduto.ImagemNaoEncontrada);
        }

        var porId = imagens.ToDictionary(i => i.Id);
        Renumerar(pedidas.Select(id => porId[id]));
        await db.SaveChangesAsync(ct);
        db.ChangeTracker.Clear();
        return await produtos.ObterAsync(produtoId, ct);
    }

    private static void Renumerar(IEnumerable<ProdutoImagem> naOrdem)
    {
        var ordem = 0;
        foreach (var imagem in naOrdem)
        {
            imagem.Ordem = ordem++;
        }
    }
}
