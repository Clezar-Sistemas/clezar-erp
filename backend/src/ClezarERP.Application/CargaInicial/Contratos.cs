using ClezarERP.Application.Estoque.Importacao;

namespace ClezarERP.Application.CargaInicial;

/// <summary>O que a planilha traz do controle antigo. A ordem é a de importar: pessoas antes do que cita pessoas.</summary>
public enum TipoDeCarga
{
    Clientes,
    Revendedores,
    ContasAReceber,
    ContasAPagar,
    Fichas,
    Encomendas,
}

/// <summary>Planilha (CSV ou XLSX) em base64. Com <c>ApenasValidar</c>, confere e não grava.</summary>
public sealed record CargaRequest(TipoDeCarga Tipo, string NomeDoArquivo, string DadosBase64, bool ApenasValidar);

/// <summary><c>Importados</c> conta os registros (uma ficha ou encomenda junta várias linhas).</summary>
public sealed record ResultadoDaCargaDto(int Linhas, int Importados, bool Aplicada, IReadOnlyList<ErroDaImportacaoDto> Erros);

public sealed record ResultadoDeCarga(ResultadoDaCargaDto? Valor, string? Mensagem)
{
    public bool Sucesso => Valor is not null;
}

public interface ICargaInicialService
{
    /// <summary>Tudo ou nada: com qualquer erro, nada é gravado.</summary>
    Task<ResultadoDeCarga> ImportarAsync(CargaRequest dados, CancellationToken ct);
}
