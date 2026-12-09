using ClezarERP.Application.CargaInicial;

namespace ClezarERP.Infra.Services.CargaInicial;

/// <summary>Como importar um tipo de planilha. Roda dentro da transação do <see cref="CargaInicialService"/>, que desfaz tudo se houver erro.</summary>
public interface ICargaDePlanilha
{
    TipoDeCarga Tipo { get; }

    IReadOnlyList<string> Obrigatorias { get; }

    IReadOnlyList<string> Opcionais { get; }

    /// <returns>Quantos registros foram criados.</returns>
    Task<int> ImportarAsync(IReadOnlyList<LinhaDeCarga> linhas, CancellationToken ct);
}
