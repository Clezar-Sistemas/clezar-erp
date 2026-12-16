using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Infra.Services.Comum;

/// <summary>
/// Troca a foto de quem a tem, na ordem segura: o arquivo novo vai primeiro e é apagado se o banco falhar
/// (<see cref="DesfazerAsync"/>); o antigo só sai depois de o banco já não apontar para ele (<see cref="ConcluirAsync"/>).
/// </summary>
internal sealed class TrocaDeFoto
{
    /// <summary>A foto é pequena: o desktop a reduz antes de enviar.</summary>
    public const int TamanhoMaximo = 1024 * 1024;

    private readonly IArmazenamentoDeImagens _armazenamento;
    private readonly string? _anterior;
    private readonly string? _nova;

    private TrocaDeFoto(IArmazenamentoDeImagens armazenamento, string? anterior, string? nova) =>
        (_armazenamento, _anterior, _nova) = (armazenamento, anterior, nova);

    /// <summary>
    /// Grava o arquivo (se veio um) e aponta o dono para ele. <paramref name="foto"/>: nula mantém, vazia remove, base64 troca.
    /// Devolve nulo, sem mexer em nada, se o conteúdo não é uma imagem aceita.
    /// </summary>
    public static async Task<TrocaDeFoto?> PrepararAsync(IArmazenamentoDeImagens armazenamento, IComFoto dono, string? foto, string pasta, CancellationToken ct)
    {
        var anterior = dono.FotoChave;
        string? nova = null;
        if (foto is { Length: > 0 })
        {
            if (!ImagemEmBase64.TentarLer(foto, TamanhoMaximo, out var conteudo, out var tipo, out var extensao))
            {
                return null;
            }

            nova = $"{pasta}/foto-{Guid.NewGuid():N}.{extensao}";
            await armazenamento.SalvarAsync(nova, conteudo, tipo, ct);
        }

        if (foto is not null)
        {
            dono.FotoChave = nova;
        }

        return new(armazenamento, foto is null ? null : anterior, nova);
    }

    public Task DesfazerAsync() => _nova is null ? Task.CompletedTask : _armazenamento.ExcluirAsync(_nova, CancellationToken.None);

    public async Task ConcluirAsync(CancellationToken ct)
    {
        if (_anterior is null)
        {
            return;
        }

        // Já saiu do banco: se apagar falhar, sobra só um arquivo órfão.
        try
        {
            await _armazenamento.ExcluirAsync(_anterior, ct);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or Amazon.S3.AmazonS3Exception)
        {
        }
    }
}
