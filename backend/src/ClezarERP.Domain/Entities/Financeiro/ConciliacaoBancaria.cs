using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Financeiro;

public enum StatusDaTransacao
{
    /// <summary>Veio do banco e ainda não foi ligada a nenhum título.</summary>
    Pendente,

    /// <summary>Ligada a títulos: as baixas já foram lançadas.</summary>
    Conciliada,

    /// <summary>Deixada de fora de propósito (tarifa que já foi lançada à mão, lançamento que não é da empresa...).</summary>
    Ignorada,
}

/// <summary>Um arquivo OFX que foi importado numa conta: guarda o nome, o período e quantos lançamentos eram novos.</summary>
public sealed class ExtratoImportado : EntidadeTenant
{
    public Guid ContaBancariaId { get; set; }

    public ContaBancaria ContaBancaria { get; set; } = null!;

    public string NomeDoArquivo { get; set; } = "";

    public DateOnly? Inicio { get; set; }

    public DateOnly? Fim { get; set; }

    /// <summary>Quantos lançamentos o arquivo trazia, quantos eram novos e quantos o sistema já conhecia (mesmo FITID na conta).</summary>
    public int Transacoes { get; set; }

    public int Novas { get; set; }

    public int Repetidas { get; set; }
}

/// <summary>
/// Um lançamento do extrato do banco, como o banco o diz. <see cref="Valor"/> tem sinal (crédito positivo). O par conta + FITID é único
/// por empresa: importar o mesmo arquivo de novo não duplica nada. A conciliação liga o lançamento aos títulos que ele pagou.
/// </summary>
public sealed class TransacaoBancaria : EntidadeTenant
{
    public Guid ExtratoImportadoId { get; set; }

    public ExtratoImportado ExtratoImportado { get; set; } = null!;

    public Guid ContaBancariaId { get; set; }

    public ContaBancaria ContaBancaria { get; set; } = null!;

    public string Fitid { get; set; } = "";

    public DateOnly Data { get; set; }

    public decimal Valor { get; set; }

    public string Descricao { get; set; } = "";

    public StatusDaTransacao Status { get; set; }

    /// <summary>Por que foi ignorada.</summary>
    public string? Motivo { get; set; }

    public DateOnly? ResolvidaEm { get; set; }

    public List<ConciliacaoDeBaixa> Baixas { get; set; } = [];
}

/// <summary>Uma baixa ligada a uma transação do banco: lançada pela conciliação ou já existente e vinculada (um crédito pode pagar vários títulos).</summary>
public sealed class ConciliacaoDeBaixa : EntidadeTenant
{
    public Guid TransacaoBancariaId { get; set; }

    public TransacaoBancaria TransacaoBancaria { get; set; } = null!;

    /// <summary>"BaixaDeReceber" ou "BaixaDePagar", e o id dela.</summary>
    public string BaixaTipo { get; set; } = "";

    public Guid BaixaId { get; set; }

    /// <summary>Verdadeiro quando a conciliação lançou a baixa (desfazer a conciliação a estorna); falso quando já existia (desfazer só solta o vínculo).</summary>
    public bool CriadaPelaConciliacao { get; set; } = true;
}
