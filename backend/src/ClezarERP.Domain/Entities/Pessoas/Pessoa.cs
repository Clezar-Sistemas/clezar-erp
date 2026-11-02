using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Pessoas;

/// <summary>
/// Dados comuns de quem a empresa cadastra: <see cref="Cliente"/>, <see cref="Revendedor"/> e <see cref="Fornecedor"/>.
/// Cada um é uma tabela própria (a base não vira tabela) e pode ganhar campos só dele.
/// Documento, telefone e CEP são guardados só com dígitos.
/// </summary>
public abstract class Pessoa : EntidadeTenant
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

    /// <summary>Com histórico não é excluído: é desativado e some das buscas.</summary>
    public bool Ativo { get; set; } = true;
}
