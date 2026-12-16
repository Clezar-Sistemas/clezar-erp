namespace ClezarERP.Application.Identidade.Preferencias;

/// <summary>
/// Os atalhos que o usuário trocou, por sistema: a chave é o nome da ação ("salvar") e o valor, a combinação ("mod+s").
/// Mac e Windows ficam separados porque o mesmo usuário pode usar os dois, e cada um tem as suas teclas.
/// Ação que não está aqui usa o padrão do app.
/// </summary>
public sealed record AtalhosDoUsuarioDto(Dictionary<string, string> Mac, Dictionary<string, string> Windows);

public interface IPreferenciasDoUsuarioService
{
    Task<AtalhosDoUsuarioDto> ObterAtalhosAsync(Guid usuarioId, CancellationToken ct);

    /// <summary>Devolve null quando algum atalho é inválido (nome ou combinação fora do formato).</summary>
    Task<AtalhosDoUsuarioDto?> SalvarAtalhosAsync(Guid usuarioId, AtalhosDoUsuarioDto atalhos, CancellationToken ct);
}
