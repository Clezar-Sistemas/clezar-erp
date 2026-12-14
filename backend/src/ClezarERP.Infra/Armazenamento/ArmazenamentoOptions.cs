namespace ClezarERP.Infra.Armazenamento;

public enum ProvedorDeArmazenamento
{
    /// <summary>Arquivos numa pasta da máquina da API, servidos por ela. Só vale no desenvolvimento; fora dele significa "sem R2 por configuração".</summary>
    Local,

    /// <summary>Cloudflare R2, com leitura pública do bucket.</summary>
    R2,
}

/// <summary>
/// Seção <c>Armazenamento</c> da configuração. Em produção o R2 é obrigatório: cadastrado na Administração ou por
/// <c>Armazenamento__Provedor=R2</c> e as credenciais em variável de ambiente, nunca no repositório (ADR 0008).
/// </summary>
public sealed class ArmazenamentoOptions
{
    public const string Secao = "Armazenamento";

    public ProvedorDeArmazenamento Provedor { get; set; } = ProvedorDeArmazenamento.Local;

    /// <summary>Pasta das imagens no provedor Local. Sem valor, vale uma pasta do usuário do sistema, fora do repositório.</summary>
    public string? PastaLocal { get; set; }

    public R2Options R2 { get; set; } = new();

    public string PastaLocalEfetiva => string.IsNullOrWhiteSpace(PastaLocal)
        ? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "ClezarERP", "imagens")
        : PastaLocal;
}

public sealed class R2Options
{
    /// <summary>Endereço da API S3 da conta: "https://{conta}.r2.cloudflarestorage.com".</summary>
    public string ServiceUrl { get; set; } = "";

    public string Bucket { get; set; } = "";

    public string AccessKeyId { get; set; } = "";

    public string SecretAccessKey { get; set; } = "";

    /// <summary>Endereço público do bucket (domínio próprio ou r2.dev), sem a barra final.</summary>
    public string UrlPublica { get; set; } = "";
}
