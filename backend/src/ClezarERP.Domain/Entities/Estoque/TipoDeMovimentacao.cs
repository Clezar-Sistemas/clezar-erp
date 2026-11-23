namespace ClezarERP.Domain.Entities.Estoque;

public enum TipoDeMovimentacao
{
    /// <summary>Quantidade informada no cadastro do produto. Só o sistema gera.</summary>
    EstoqueInicial,

    /// <summary>Soma ao saldo (compra, devolução, produção).</summary>
    Entrada,

    /// <summary>Tira do saldo (perda, consumo, saída manual).</summary>
    Saida,

    /// <summary>Volta ao saldo o que tinha saído (peça devolvida da ficha, venda cancelada).</summary>
    Devolucao,

    /// <summary>Corrige o saldo para mais ou para menos (contagem de inventário). Exige observação.</summary>
    Ajuste,
}
