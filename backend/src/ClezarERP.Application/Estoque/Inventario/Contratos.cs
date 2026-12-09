namespace ClezarERP.Application.Estoque.Inventario;

/// <summary>Um tamanho contado. <c>SaldoVisto</c> é o saldo que a tela mostrava na hora da contagem.</summary>
public sealed record ItemContadoRequest(Guid SkuId, int Contado, int SaldoVisto);

public sealed record InventarioRequest(IReadOnlyList<ItemContadoRequest> Itens, string? Observacao);

public sealed record InventarioDto(int Ajustados, int PecasAMais, int PecasAMenos);

public enum FalhaDeInventario
{
    Invalido,

    /// <summary>Algum saldo mudou desde a contagem: nada foi ajustado.</summary>
    Conflito,
}

public sealed record ResultadoDoInventario(InventarioDto? Valor, FalhaDeInventario? Falha, string? Mensagem = null)
{
    public bool Sucesso => Falha is null;
}

public interface IInventarioService
{
    /// <summary>Ajusta de uma vez o saldo de tudo o que foi contado e difere, ou não ajusta nada.</summary>
    Task<ResultadoDoInventario> AplicarAsync(InventarioRequest dados, CancellationToken ct);
}
