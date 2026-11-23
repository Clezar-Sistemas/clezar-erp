import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Combobox } from "@/shared/ui/combobox";
import { Campo } from "@/shared/ui/Campo";
import { useNotificar } from "@/shared/ui/Toasts";
import { CampoMoeda } from "@/shared/inputs/CampoMoeda";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { useOpcoesDoCadastro } from "@/shared/form/useOpcoesDoCadastro";
import {
  carregarMeiosParaVenda,
  buscarProdutosParaVenda,
  obterConfiguracaoDeVendas,
  registrarVenda,
  type ConfiguracaoDeVendas,
  type OrigemDaVenda,
  type TipoDePreco,
} from "./api";
import { BuscaDeProdutos } from "@/shared/pdv/BuscaDeProdutos";
import { CarrinhoDaVenda } from "./CarrinhoDaVenda";
import { PagamentosDaVenda } from "@/shared/pdv/PagamentosDaVenda";
import type { ProdutoParaPdv } from "@/shared/pdv/tipos";
import { adicionarAoCarrinho, linhasSemSaldo, montarPedido, pagamentoEmBranco, reprecificar, restanteDosPagamentos, totaisDaVenda, type LinhaDoCarrinho, type PagamentoEmEdicao } from "./valores";

interface Props {
  /** Depois de registrar: a lista se atualiza e a tela fecha. */
  aoRegistrada: () => void;
  /**
   * O seletor de cliente vem de fora (o app o monta com o da feature de Pessoas): uma feature não importa de outra. Avisa o id do
   * escolhido, ou nulo para consumidor final.
   */
  seletorDeCliente: (aoEscolher: (clienteId: string | null) => void) => ReactNode;
}

/** "aaaa-mm-dd" de hoje, no relógio do computador (o formato do campo de data). */
function hojeEmTexto(agora = new Date()): string {
  const dois = (n: number) => String(n).padStart(2, "0");
  return `${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}`;
}

const TIPOS_DE_PRECO: { valor: TipoDePreco; rotulo: string }[] = [
  { valor: "Varejo", rotulo: "Varejo" },
  { valor: "Atacado", rotulo: "Atacado" },
];

const ORIGENS: { valor: OrigemDaVenda; rotulo: string }[] = [
  { valor: "Balcao", rotulo: "Balcão" },
  { valor: "WhatsApp", rotulo: "WhatsApp" },
];

/**
 * O PDV, orientado a busca e teclado: busca de produtos, quantidades por tamanho, carrinho, pagamentos que fecham com o total e o botão
 * de registrar (que diz o que falta quando está indisponível). O servidor é a palavra final: saldo, meios e valores são conferidos lá.
 */
export function NovaVenda({ aoRegistrada, seletorDeCliente }: Props) {
  const notificar = useNotificar();
  const [configuracao, setConfiguracao] = useState<ConfiguracaoDeVendas | null>(null);
  const [clienteId, setClienteId] = useState<string | null>(null);
  const [data, setData] = useState(hojeEmTexto());
  const [origem, setOrigem] = useState<OrigemDaVenda>("Balcao");
  const [tipoDePreco, setTipoDePreco] = useState<TipoDePreco>("Varejo");
  const [carrinho, setCarrinho] = useState<LinhaDoCarrinho[]>([]);
  const [descontoDaVenda, setDescontoDaVenda] = useState(0);
  const [pagamentos, setPagamentos] = useState<PagamentoEmEdicao[]>([]);
  const [observacao, setObservacao] = useState("");
  const [salvando, setSalvando] = useState(false);

  const meios = useOpcoesDoCadastro(carregarMeiosParaVenda, "", null, "financeiro/meios-de-pagamento", "os meios de pagamento");

  useEffect(() => {
    let atual = true;
    void obterConfiguracaoDeVendas().then((c) => atual && setConfiguracao(c));
    return () => {
      atual = false;
    };
  }, []);

  const { subtotal, total, pecas } = useMemo(() => totaisDaVenda(carrinho, descontoDaVenda), [carrinho, descontoDaVenda]);
  const restante = restanteDosPagamentos(total, pagamentos);
  const meiosRegistrados = meios.registros ?? [];
  const meiosComParcelas = useMemo(() => new Set(meiosRegistrados.filter((m) => m.aceitaParcelas).map((m) => m.id)), [meiosRegistrados]);
  const meiosDeCartao = useMemo(() => new Set(meiosRegistrados.filter((m) => m.tipo === "CartaoDeCredito" || m.tipo === "CartaoDeDebito").map((m) => m.id)), [meiosRegistrados]);
  const semSaldo = linhasSemSaldo(carrinho);
  const avisarSemSaldo = (configuracao?.avisarVendaSemEstoque ?? true) && semSaldo.length > 0;

  const motivoDeNaoRegistrar = carrinho.length === 0 ? "Adicione ao menos um produto."
    : carrinho.some((l) => l.quantidade <= 0) ? "Há item sem quantidade."
    : carrinho.some((l) => l.desconto > l.quantidade * l.preco) ? "Há desconto de item maior que o valor dele."
    : descontoDaVenda > subtotal ? "O desconto passa do valor dos itens."
    : total <= 0 ? "O total da venda precisa ser maior que zero."
    : data === "" ? "Informe a data."
    : pagamentos.length === 0 ? "Informe como a venda foi paga."
    : pagamentos.some((p) => p.meioId === "") ? "Escolha o meio de cada pagamento."
    : pagamentos.some((p) => p.valor <= 0) ? "Há pagamento sem valor."
    : restante !== 0 ? (restante > 0 ? "Os pagamentos ainda não fecham com o total." : "Os pagamentos passam do total.")
    : undefined;

  function aoAdicionarProduto(produto: ProdutoParaPdv, quantidades: Record<string, number>) {
    const novo = adicionarAoCarrinho(carrinho, produto, quantidades, tipoDePreco);
    setCarrinho(novo);
    // O primeiro pagamento já nasce com o total, para o caso comum (um meio só) ser só escolher o meio.
    if (pagamentos.length === 1 && pagamentos[0]!.meioId === "") setPagamentos([{ ...pagamentos[0]!, valor: Math.max(totaisDaVenda(novo, descontoDaVenda).total, 0) }]);
  }

  function aoMudarCarrinho(novo: LinhaDoCarrinho[]) {
    setCarrinho(novo);
  }

  function trocarTipo(tipo: TipoDePreco) {
    setTipoDePreco(tipo);
    setCarrinho((c) => reprecificar(c, tipo));
  }

  // Sem nenhum pagamento ainda, o primeiro aparece pronto para escolher o meio.
  useEffect(() => {
    if (carrinho.length > 0 && pagamentos.length === 0) setPagamentos([pagamentoEmBranco(Math.max(total, 0))]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carrinho.length]);

  async function registrar() {
    if (motivoDeNaoRegistrar || salvando) return;
    setSalvando(true);
    try {
      const resultado = await registrarVenda(montarPedido({ clienteId, data, origem, tipoDePreco, carrinho, descontoDaVenda, pagamentos, observacao, meiosComParcelas, meiosDeCartao }));
      if (resultado.ok) {
        notificar({ tipo: "sucesso", texto: `${resultado.registro.referencia} registrada.` });
        aoRegistrada();
        return;
      }
      const primeiroCampo = Object.values(resultado.campos ?? {})[0];
      notificar({ tipo: "erro", texto: primeiroCampo ?? resultado.erro ?? "Não foi possível registrar a venda." });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form
      className="mx-auto flex max-w-5xl flex-col gap-5 p-6"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void registrar();
      }}
    >
      <header className="flex flex-col gap-1">
        <h1 className="text-lg font-semibold">Nova venda</h1>
        <p className="text-sm text-suave">Busque o produto, digite as quantidades por tamanho (Enter avança) e confira os pagamentos. Sem cliente, é consumidor final.</p>
      </header>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="sm:col-span-2">{seletorDeCliente(setClienteId)}</div>
        <Campo rotulo="Data">{(id) => <Input id={id} type="date" value={data} onChange={(e) => setData(e.target.value)} />}</Campo>
        <div className="grid grid-cols-2 gap-2">
          <Campo rotulo="Origem">{(id) => <Combobox id={id} valor={origem} aoMudar={(v) => setOrigem(v as OrigemDaVenda)} opcoes={ORIGENS.map((o) => ({ valor: o.valor, rotulo: o.rotulo }))} somenteDaLista />}</Campo>
          <Campo rotulo="Preço">{(id) => <Combobox id={id} valor={tipoDePreco} aoMudar={(v) => trocarTipo(v as TipoDePreco)} opcoes={TIPOS_DE_PRECO.map((o) => ({ valor: o.valor, rotulo: o.rotulo }))} somenteDaLista />}</Campo>
        </div>
      </div>

      <BuscaDeProdutos tipoDePreco={tipoDePreco} destacarSemSaldo={configuracao?.destacarTamanhosSemEstoque ?? true} buscar={buscarProdutosParaVenda} aoAdicionar={aoAdicionarProduto} />

      <CarrinhoDaVenda linhas={carrinho} aoMudar={aoMudarCarrinho} destacarSemSaldo={configuracao?.destacarTamanhosSemEstoque ?? true} />

      {avisarSemSaldo && (
        <p role="alert" className="rounded-padrao bg-alerta-suave px-3 py-2 text-sm text-alerta">
          {configuracao?.permitirVendaSemEstoque
            ? `Há peça acima do saldo (${semSaldo.map((l) => `${l.referencia} ${l.tamanho}`).join(", ")}): a venda fica com saldo negativo.`
            : `Há peça acima do saldo (${semSaldo.map((l) => `${l.referencia} ${l.tamanho}`).join(", ")}): o servidor vai recusar a venda.`}
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Campo rotulo="Desconto da venda">{(id) => <CampoMoeda id={id} valor={descontoDaVenda} aoMudar={setDescontoDaVenda} />}</Campo>
        <Campo rotulo="Observação (opcional)" className="flex flex-col gap-1.5 sm:col-span-1">{(id) => <Input id={id} maxLength={1000} value={observacao} onChange={(e) => setObservacao(e.target.value)} />}</Campo>
        <dl className="flex flex-col justify-end gap-0.5 text-right">
          <dt className="text-xs text-suave">{pecas} {pecas === 1 ? "peça" : "peças"} · Total da venda</dt>
          <dd className="text-xl font-semibold tabular-nums">{formatarCentavos(Math.max(total, 0))}</dd>
        </dl>
      </div>

      {pagamentos.length > 0 && <PagamentosDaVenda total={total} pagamentos={pagamentos} meios={meiosRegistrados} aoMudar={setPagamentos} />}

      <div className="flex justify-end">
        <Button type="submit" motivoDesabilitado={salvando ? "Registrando..." : motivoDeNaoRegistrar} lado="acima" dica="fim">
          {salvando ? "Registrando..." : "Registrar venda"}
        </Button>
      </div>
    </form>
  );
}
