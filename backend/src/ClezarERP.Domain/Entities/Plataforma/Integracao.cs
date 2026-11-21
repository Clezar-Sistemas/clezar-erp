using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Plataforma;

/// <summary>
/// Configuração de uma integração com terceiros (Cloudflare, e-commerce...), feita pela administração. É da plataforma, não de uma
/// empresa: não tem <c>empresa_id</c>. A lista de integrações possíveis e dos campos de cada uma vive no código
/// (<c>CatalogoDeIntegracoes</c>); aqui só ficam os valores que o administrador preencheu.
/// </summary>
public class Integracao : EntidadeBase
{
    /// <summary>Chave do provedor no catálogo ("cloudflare-r2"). Única.</summary>
    public string Chave { get; set; } = "";

    public bool Ativa { get; set; }

    /// <summary>Campo → valor, em JSON. Os campos secretos já vão cifrados (nunca em texto aberto).</summary>
    public string ValoresJson { get; set; } = "{}";
}
