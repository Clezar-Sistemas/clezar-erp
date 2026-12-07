using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Application.Estoque.Selos;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Comum;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Estoque;

/// <summary>
/// A imagem do selo. Como nas fotos de produto, o arquivo vai primeiro e é apagado se o banco falhar; o antigo só sai depois de
/// o banco já não apontar para ele.
/// </summary>
public sealed class ImagemDoSeloService(ClezarDbContext db, IArmazenamentoDeImagens armazenamento, ISeloService selos) : IImagemDoSeloService
{
    public const int TamanhoMaximoEmBytes = 512 * 1024;

    public async Task<ResultadoDaImagemDoSelo> SalvarAsync(Guid seloId, ImagemRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);
        if (!ImagemEmBase64.TentarLer(dados.DadosBase64, TamanhoMaximoEmBytes, out var conteudo, out var tipo, out var extensao))
        {
            return new(null, FalhaDaImagemDoSelo.ImagemInvalida);
        }

        return await TrocarAsync(seloId, async () =>
        {
            var chave = $"{db.EmpresaAtual}/selo-{Guid.NewGuid():N}.{extensao}";
            await armazenamento.SalvarAsync(chave, conteudo, tipo, ct);
            return chave;
        }, ct);
    }

    public Task<ResultadoDaImagemDoSelo> RemoverAsync(Guid seloId, CancellationToken ct) => TrocarAsync(seloId, () => Task.FromResult<string?>(null), ct);

    private async Task<ResultadoDaImagemDoSelo> TrocarAsync(Guid seloId, Func<Task<string?>> gravarArquivo, CancellationToken ct)
    {
        var selo = await db.Selos.SingleOrDefaultAsync(s => s.Id == seloId, ct);
        if (selo is null)
        {
            return new(null, FalhaDaImagemDoSelo.NaoEncontrado);
        }

        var anterior = selo.ImagemChave;
        var nova = await gravarArquivo();
        selo.ImagemChave = nova;
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch when (nova is not null)
        {
            await armazenamento.ExcluirAsync(nova, CancellationToken.None);
            throw;
        }

        if (anterior is not null)
        {
            // Já saiu do banco: se apagar falhar, sobra só um arquivo órfão.
            try
            {
                await armazenamento.ExcluirAsync(anterior, ct);
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or Amazon.S3.AmazonS3Exception)
            {
            }
        }

        db.ChangeTracker.Clear();
        return new((await selos.ObterAsync(seloId, ct)).Valor, null);
    }
}
