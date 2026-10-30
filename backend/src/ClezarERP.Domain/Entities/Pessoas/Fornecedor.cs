using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Pessoas;

/// <summary>
/// Fornecedor da empresa: de quem se compra (mercadoria, insumos). Não é um <see cref="Cliente"/> nem um <see cref="Revendedor"/>.
/// Documento, telefone e CEP são guardados só com dígitos.
/// </summary>
public class Fornecedor : EntidadeTenant
{
    public string Nome { get; set; } = "";

    /// <summary>CPF (11) ou CNPJ (14), opcional, único por empresa quando informado.</summary>
    public string? Documento { get; set; }

    public string? Telefone { get; set; }

    public string? Email { get; set; }

    public string? Cep { get; set; }

    public string? Logradouro { get; set; }

    public string? Numero { get; set; }

    public string? Complemento { get; set; }

    public string? Bairro { get; set; }

    public string? Cidade { get; set; }

    public string? Uf { get; set; }

    /// <summary>Posição do endereço no mapa (OpenStreetMap). Os dois juntos ou nenhum.</summary>
    public double? Latitude { get; set; }

    public double? Longitude { get; set; }

    public string? Observacao { get; set; }

    /// <summary>Fornecedor com histórico não é excluído: é desativado e some das buscas do PDV.</summary>
    public bool Ativo { get; set; } = true;
}
