namespace ClezarERP.Application.Plataforma.Dados;

/// <summary>Pasta no servidor onde ficam os dados que a plataforma gera (listas consultadas pelos jobs, chaves de proteção).</summary>
public sealed class DadosOptions
{
    public const string Secao = "Dados";

    /// <summary>Sem valor, vale uma pasta do usuário do sistema, fora do repositório. Em produção, aponte para um volume.</summary>
    public string? Pasta { get; set; }

    public string PastaEfetiva => string.IsNullOrWhiteSpace(Pasta)
        ? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "ClezarERP", "dados")
        : Pasta;
}
