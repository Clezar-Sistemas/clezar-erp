using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Plataforma;

/// <summary>Uma rodada de um job de administração (por exemplo, a consulta da lista de bancos). Histórico: nunca é alterado depois de concluído.</summary>
public class ExecucaoDeJob : EntidadeBase
{
    public string Chave { get; set; } = "";

    public DateTime IniciadoEm { get; set; }

    /// <summary>Nulo enquanto roda.</summary>
    public DateTime? ConcluidoEm { get; set; }

    public bool Sucesso { get; set; }

    /// <summary>O que o job fez ("460 bancos atualizados") ou por que falhou.</summary>
    public string Mensagem { get; set; } = "";

    /// <summary>Login de quem disparou.</summary>
    public string DisparadoPor { get; set; } = "";
}
