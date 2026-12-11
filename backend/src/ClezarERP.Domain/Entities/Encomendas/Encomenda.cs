using ClezarERP.Domain.Entities.Comum;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Domain.Entities.Pessoas;

namespace ClezarERP.Domain.Entities.Encomendas;

public enum StatusDaEncomenda
{
    /// <summary>Pedida e ainda sem nada fabricado nem entregue.</summary>
    Aberta,

    /// <summary>A produção começou (marcada à mão, ou algo já foi fabricado ou entregue) e ainda falta fabricar.</summary>
    EmProducao,

    /// <summary>Tudo foi fabricado, mas ainda falta entregar.</summary>
    Pronta,

    /// <summary>Tudo foi entregue.</summary>
    Entregue,

    Cancelada,
}

/// <summary>
/// Uma encomenda (<c>ENC</c>): peças que o cliente pede, com previsão de entrega. Cada item é <b>produzido</b> (o fabricado fica reservado
/// para o cliente, sem entrar no estoque) ou <b>do estoque</b> (a peça já existe: nasce pronta, fica separada e só sai do estoque na
/// entrega). Produção e entrega são independentes, por item e em várias etapas; a entrega é uma venda. O sinal e o restante são contas a receber da encomenda. Sem entrega, edita-se por inteiro; com entrega, só previsão e observação (ADR 0023).
/// </summary>
public sealed class Encomenda : EntidadeTenant, IEntidadeNumerada
{
    public const string OrigemDosTitulos = "Encomenda";

    public long Numero { get; set; }

    public Guid ClienteId { get; set; }

    public Cliente Cliente { get; set; } = null!;

    public DateOnly DataDoPedido { get; set; }

    public DateOnly PrevisaoDeEntrega { get; set; }

    /// <summary>A hora combinada no dia da previsão; vazia quando não se combinou. O prazo (atrasada, perto) conta pela data.</summary>
    public TimeOnly? HoraDeEntrega { get; set; }

    public string? Observacao { get; set; }

    public StatusDaEncomenda Status { get; private set; } = StatusDaEncomenda.Aberta;

    /// <summary>Quando a encomenda foi colocada em produção. Nulo se ninguém marcou (ou desfez).</summary>
    public DateOnly? ProducaoIniciadaEm { get; private set; }

    public DateOnly? CanceladaEm { get; private set; }

    public string? MotivoDoCancelamento { get; private set; }

    public List<ItemDeEncomenda> Itens { get; set; } = [];

    /// <summary>Soma dos itens (quantidade × preço).</summary>
    public decimal Total => Itens.Sum(i => i.Total);

    /// <summary>Confere o status pelo que há nos itens. Encomenda cancelada não muda.</summary>
    public void Reavaliar()
    {
        if (Status == StatusDaEncomenda.Cancelada)
        {
            return;
        }

        var solicitada = Itens.Sum(i => i.Solicitada);
        var fabricada = Itens.Sum(i => i.Fabricada);
        var entregue = Itens.Sum(i => i.Entregue);
        // O item do estoque já nasce pronto: sozinho, ele não quer dizer que a produção começou.
        var produzida = Itens.Where(i => !i.DoEstoque).Sum(i => i.Fabricada);
        Status = entregue == solicitada ? StatusDaEncomenda.Entregue
            : fabricada == solicitada ? StatusDaEncomenda.Pronta
            : ProducaoIniciadaEm is not null || produzida > 0 || entregue > 0 ? StatusDaEncomenda.EmProducao
            : StatusDaEncomenda.Aberta;
    }

    /// <summary>Coloca em produção antes de haver peça pronta. Só a encomenda aberta, que tem o que fabricar.</summary>
    public void IniciarProducao(DateOnly data)
    {
        if (Status != StatusDaEncomenda.Aberta)
        {
            throw new InvalidOperationException("Só se coloca em produção a encomenda aberta.");
        }

        ProducaoIniciadaEm = data;
        Reavaliar();
    }

    /// <summary>Desfaz o início da produção, enquanto nada foi fabricado nem entregue.</summary>
    public void DesfazerInicioDaProducao()
    {
        if (Status != StatusDaEncomenda.EmProducao || Itens.Any(i => i.Entregue > 0 || (!i.DoEstoque && i.Fabricada > 0)))
        {
            throw new InvalidOperationException("Só volta para aberta a encomenda em produção sem nada fabricado nem entregue.");
        }

        ProducaoIniciadaEm = null;
        Reavaliar();
    }

    public void Cancelar(DateOnly data, string motivo)
    {
        if (Itens.Any(i => i.Entregue > 0) || Status == StatusDaEncomenda.Cancelada)
        {
            throw new InvalidOperationException("Só se cancela a encomenda sem nenhuma entrega.");
        }

        ArgumentException.ThrowIfNullOrWhiteSpace(motivo);
        Status = StatusDaEncomenda.Cancelada;
        CanceladaEm = data;
        MotivoDoCancelamento = motivo;
    }
}

/// <summary>
/// Uma peça pedida: o SKU, quanto foi pedido, quanto está pronto (<see cref="Fabricada"/>) e quanto já foi entregue. O preço é o
/// combinado no pedido. No item <see cref="DoEstoque"/> tudo está pronto desde o começo.
/// </summary>
public sealed class ItemDeEncomenda : EntidadeTenant
{
    public Guid EncomendaId { get; set; }

    public Encomenda Encomenda { get; set; } = null!;

    public int Ordem { get; set; }

    /// <summary>Nulo na peça sob medida, que não está no cadastro (um tecido do cliente, por exemplo) e se identifica pela <see cref="Descricao"/>.</summary>
    public Guid? SkuId { get; set; }

    public Sku? Sku { get; set; }

    public string? Descricao { get; set; }

    public string? TamanhoLivre { get; set; }

    /// <summary>O que esta peça tem de diferente.</summary>
    public string? Observacao { get; set; }

    public int Solicitada { get; set; }

    public int Fabricada { get; set; }

    public int Entregue { get; set; }

    /// <summary>A peça já existe: não passa por produção, fica separada no estoque e sai dele na entrega.</summary>
    public bool DoEstoque { get; set; }

    public decimal PrecoUnitario { get; set; }

    /// <summary>Fabricada e ainda não entregue: o que já pode ser entregue.</summary>
    public int Disponivel => Fabricada - Entregue;

    public decimal Total => Math.Round(Solicitada * PrecoUnitario, 2, MidpointRounding.AwayFromZero);
}
