namespace ClezarERP.Application.Plataforma.Integracoes;

/// <summary>
/// As integrações com terceiros que a plataforma conhece. Para ligar uma nova (outro marketplace, outro serviço), acrescente-a
/// aqui: a tela da Administração monta o formulário pelos campos, sem código de tela. O código que de fato fala com o terceiro
/// entra atrás de uma interface, como o fiscal (ADR 0005) e as imagens (ADR 0008).
/// </summary>
public sealed class CatalogoDeIntegracoes : ICatalogoDeIntegracoes
{
    public const string CloudflareR2 = "cloudflare-r2";

    public const string MercadoLivre = "mercado-livre";

    public IReadOnlyList<ProvedorDeIntegracao> Todos { get; } =
    [
        new(
            CloudflareR2,
            "Cloudflare R2",
            "Armazenamento de imagens",
            "Onde ficam as fotos dos produtos. Ativa, substitui o armazenamento configurado no servidor (ADR 0008).",
            [
                new("serviceUrl", "Endereço da API (S3)", false, true, "https://{conta}.r2.cloudflarestorage.com. Com /pasta no fim, as imagens vão para essa pasta do bucket."),
                new("bucket", "Bucket", false, true),
                new("urlPublica", "Endereço público do bucket", false, true, "Domínio próprio ou r2.dev, com https."),
                new("accessKeyId", "Access Key ID", true, true),
                new("secretAccessKey", "Secret Access Key", true, true),
            ]),
        new(
            MercadoLivre,
            "Mercado Livre",
            "E-commerce",
            "Preparada para quando o e-commerce entrar: guarda as credenciais do aplicativo. A conexão em si ainda não existe.",
            [
                new("clientId", "Client ID (App ID)", false, true),
                new("clientSecret", "Client Secret", true, true),
            ]),
    ];

    public ProvedorDeIntegracao? Buscar(string chave) => Todos.FirstOrDefault(p => p.Chave == chave);
}
