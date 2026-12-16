namespace ClezarERP.Application.Identidade.Foto;

/// <summary>O endereço da foto de quem está logado; nulo sem foto.</summary>
public sealed record FotoDoUsuarioDto(string? Url);

public interface IFotoDoUsuarioService
{
    /// <summary><paramref name="dadosBase64"/> vazio remove a foto. Devolve nulo se o conteúdo não é uma imagem aceita.</summary>
    Task<FotoDoUsuarioDto?> TrocarAsync(Guid usuarioId, string dadosBase64, CancellationToken ct);
}
