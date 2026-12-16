import { useEffect, useMemo, useState, type ReactNode } from "react";
import { hojeEmTexto } from "@/shared/lib/datas";
import { CampoDeData } from "@/shared/inputs/CampoDeData";
import { Button } from "@/shared/ui/button";
import { AreaDeTexto, Input } from "@/shared/ui/campos";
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
import { motivoDosMeios } from "@/shared/pdv/tipos";
import { JanelaDePagamento } from "@/shared/pdv/JanelaDePagamento";
import { PagamentosDaVenda } from "@/shared/pdv/PagamentosDaVenda";
import { IconeCalendario, IconeCartao, IconeNota, IconeUsuario } from "@/shared/ui/icones";
import { useImprimirDocumento } from "@/shared/impressao/documento";
import { BlocoLateral, LinhaDoResumo, TelaDeLancamento } from "@/shared/pdv/TelaDeLancamento";
import type { ProdutoParaPdv } from "@/shared/pdv/tipos";
import { avisosDeSaldoPorLinha, motivoDeSaldoInsuficiente } from "@/shared/pdv/saldo";
import { vendaEmElaboracao } from "./impressao";
import { adicionarAoCarrinho, montarPedido, pagamentoEmBranco, restanteDosPagamentos, totaisDaVenda, type DadosDaVenda, type LinhaDoCarrinho, type PagamentoEmEdicao } from "./valores";

interface Props {
  /** Depois de registrar: a lista se atualiza e a tela fecha. */
  aoRegistrada: () => void;
  /** Sai da tela sem registrar (a navegação pergunta antes se há algo digitado). */
  aoCancelar?: () => void;
  /**
   * O seletor de cliente vem de fora (o app o monta com o da feature de Pessoas): uma feature não importa de outra. Avisa o id do
   * escolhido, ou nulo para consumidor final.
   */
  seletorDeCliente?: (aoEscolher: (clienteId: string | null) => void) => ReactNode;
  /** A venda é a entrega de uma encomenda: já vem preenchida. Quem monta é o app, porque uma feature não importa de outra. */
  entrega?: EntregaNaVenda;
}

export interface EntregaNaVenda {
  /** A encomenda que abriu a tela ("ENC-000001"). */
  referencia: string;
  clienteId: string;
  cliente: string;
  observacao: string;
  linhas: LinhaDoCarrinho[];
  /** O que já foi cobrado nas encomendas que estão no carrinho e passa para a venda; `emAberto` é a parte ainda não recebida. */
  jaCobrado: (total: number, carrinho: LinhaDoCarrinho[]) => { coberto: number; emAberto: number };
  /** Peças prontas de outra encomenda, para a mesma venda. Nulo se não deu (o motivo já foi avisado). */
  juntar: (numero: string) => Promise<LinhaDoCarrinho[] | null>;
  registrar: (venda: DadosDaVenda, vencimentoDoRestante: string) => Promise<{ ok: true; referencia: string } | { ok: false; erro: string }>;
}

async function registrarAvulsa(dados: DadosDaVenda): Promise<{ ok: true; referencia: string } | { ok: false; erro: string }> {
  const resultado = await registrarVenda(montarPedido(dados));
  if (resultado.ok) return { ok: true, referencia: resultado.registro.referencia };
  return { ok: false, erro: Object.values(resultado.campos ?? {})[0] ?? resultado.erro ?? "Não foi possível registrar a venda." };
}

/** A venda do ERP é de balcão e a varejo; origem e tabela de preço de outros canais ficam para o PDV, que será um sistema à parte. */
const origem: OrigemDaVenda = "Balcao";
const tipoDePreco: TipoDePreco = "Varejo";

/**
 * O PDV, orientado a busca e teclado: busca de produtos, quantidades por tamanho, carrinho, pagamentos que fecham com o total e o botão
 * de registrar (que diz o que falta quando está indisponível). O servidor é a palavra final: saldo, meios e valores são conferidos lá.
 */
export function NovaVenda({ aoRegistrada, aoCancelar, seletorDeCliente, entrega }: Props) {
  const notificar = useNotificar();
  const [configuracao, setConfiguracao] = useState<ConfiguracaoDeVendas | null>(null);
  const [clienteId, setClienteId] = useState<string | null>(entrega?.clienteId ?? null);
  const [data, setData] = useState(hojeEmTexto());
  const [carrinho, setCarrinho] = useState<LinhaDoCarrinho[]>(entrega?.linhas ?? []);
  const [descontoDaVenda, setDescontoDaVenda] = useState(0);
  const [pagamentos, setPagamentos] = useState<PagamentoEmEdicao[]>([]);
  const [observacao, setObservacao] = useState(entrega?.observacao ?? "");
  const [vencimento, setVencimento] = useState("");
  const [outraEncomenda, setOutraEncomenda] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [pedindoPagamento, setPedindoPagamento] = useState(false);

  const meios = useOpcoesDoCadastro(carregarMeiosParaVenda, "", null, "financeiro/meios-de-pagamento", "os meios de pagamento");

  useEffect(() => {
    let atual = true;
    void obterConfiguracaoDeVendas().then((c) => atual && setConfiguracao(c));
    return () => {
      atual = false;
    };
  }, []);

  const { subtotal, total, pecas } = useMemo(() => totaisDaVenda(carrinho, descontoDaVenda), [carrinho, descontoDaVenda]);
  const { coberto, emAberto } = entrega ? entrega.jaCobrado(total, carrinho) : { coberto: 0, emAberto: 0 };
  const aCobrar = Math.max(total - coberto, 0);
  const restante = restanteDosPagamentos(aCobrar, pagamentos);
  const meiosRegistrados = meios.registros ?? [];
  const meiosComParcelas = useMemo(() => new Set(meiosRegistrados.filter((m) => m.aceitaParcelas).map((m) => m.id)), [meiosRegistrados]);
  const meiosDeCartao = useMemo(() => new Set(meiosRegistrados.filter((m) => m.tipo === "CartaoDeCredito" || m.tipo === "CartaoDeDebito").map((m) => m.id)), [meiosRegistrados]);

  const motivoDeSaldo = motivoDeSaldoInsuficiente(carrinho, configuracao?.permitirVendaSemEstoque, configuracao?.identificacaoNoAviso ?? undefined);
  const motivoDeNaoRegistrar = carrinho.length === 0 ? "Adicione pelo menos um produto à venda."
    : carrinho.some((l) => l.quantidade <= 0) ? "Um dos itens está com quantidade zero. Informe a quantidade ou remova o item."
    : carrinho.some((l) => l.desconto > l.quantidade * l.preco) ? "O desconto de um item é maior que o valor do próprio item."
    : descontoDaVenda > subtotal ? "O desconto da venda é maior que o total dos itens."
    : total <= 0 ? "O total da venda está zerado. Confira os preços e os descontos."
    : data === "" ? "Informe a data da venda."
    : data > hojeEmTexto() ? "A data da venda não pode ser no futuro."
    : carrinho.length > 200 ? "A venda aceita no máximo 200 itens."
    : motivoDeSaldo ? motivoDeSaldo
    : undefined;

  /** O que falta no pagamento não bloqueia o botão: registrar abre a janela para informar como foi pago. */
  const motivoDoPagamento = (lista: PagamentoEmEdicao[]) => {
    const falta = restanteDosPagamentos(aCobrar, lista);
    // Na entrega o que não for pago agora pode ficar a receber, com data.
    const ficaAReceber = Boolean(entrega) && falta > 0 && vencimento !== "";
    return lista.length === 0 && (aCobrar === 0 || ficaAReceber) ? undefined
      : lista.length === 0 ? "Informe como a venda foi paga."
      : lista.some((p) => p.meioId === "") ? "Escolha o meio de pagamento em todas as linhas do pagamento."
      : lista.length > 10 ? "No máximo 10 pagamentos."
      : motivoDosMeios(lista, meiosRegistrados) ? motivoDosMeios(lista, meiosRegistrados)
      : lista.some((p) => p.valor <= 0) ? "Uma das linhas de pagamento está sem valor."
      : falta < 0 ? `Os pagamentos passam do total em ${formatarCentavos(-falta)}.`
      : falta > 0 && !ficaAReceber ? (entrega ? `Faltam ${formatarCentavos(falta)}: informe o pagamento ou até quando o restante será pago.` : `Faltam ${formatarCentavos(falta)} para completar o total da venda.`)
      : undefined;
  };
  const motivoDePagamento = motivoDoPagamento(pagamentos);

  /** Troca o carrinho e, se alguma peça passou do saldo, avisa por toast (quando a empresa quer o aviso). */
  function trocarCarrinho(novo: LinhaDoCarrinho[]) {
    if (configuracao?.avisarVendaSemEstoque ?? true) for (const { chave, texto } of avisosDeSaldoPorLinha(carrinho, novo, configuracao?.permitirVendaSemEstoque ?? false, configuracao?.identificacaoNoAviso ?? undefined)) notificar({ tipo: "aviso", texto, chave });
    setCarrinho(novo);
  }

  function aoAdicionarProduto(produto: ProdutoParaPdv, quantidades: Record<string, number>) {
    const novo = adicionarAoCarrinho(carrinho, produto, quantidades, tipoDePreco);
    trocarCarrinho(novo);
  }

  /** Pagamento incompleto: em vez de recusar, pergunta como foi pago e conclui dali. */
  function aoRegistrar() {
    if (motivoDeNaoRegistrar || salvando) return;
    if (motivoDePagamento) {
      setPedindoPagamento(true);
      return;
    }
    void registrar();
  }

  async function registrar(lista: PagamentoEmEdicao[] = pagamentos) {
    if (motivoDeNaoRegistrar || motivoDoPagamento(lista) || salvando) return;
    setSalvando(true);
    try {
      const dados = { clienteId, data, origem, tipoDePreco, carrinho, descontoDaVenda, pagamentos: lista, observacao, meiosComParcelas, meiosDeCartao };
      const resultado = entrega ? await entrega.registrar(dados, restanteDosPagamentos(aCobrar, lista) > 0 ? vencimento : "") : await registrarAvulsa(dados);
      if (resultado.ok) {
        notificar({ tipo: "sucesso", texto: `${resultado.referencia} registrada.` });
        aoRegistrada();
        return;
      }
      notificar({ tipo: "erro", texto: resultado.erro });
    } finally {
      setSalvando(false);
    }
  }

  async function juntar() {
    if (!entrega || !outraEncomenda.trim()) return;
    const linhas = await entrega.juntar(outraEncomenda);
    if (!linhas) return;
    setCarrinho((atual) => [...atual, ...linhas.filter((l) => !atual.some((a) => a.chave === l.chave))]);
    setOutraEncomenda("");
  }

  const nomeDoMeio = (id: string) => meiosRegistrados.find((m) => m.id === id)?.nome ?? "Meio não escolhido";

  const imprimirDocumento = useImprimirDocumento();
  const imprimir = () => void imprimirDocumento(vendaEmElaboracao({ data, carrinho, subtotal, descontoDaVenda, total, pagamentos, nomeDoMeio, observacao }));

  const lateral = (
    <>
      <BlocoLateral fixo titulo="Venda" icone={<IconeUsuario />}>
        <div className="flex flex-col gap-3">
          {entrega ? (
            <p className="text-sm">
              <span className="block text-xs text-suave">Cliente</span>
              {entrega.cliente}
            </p>
          ) : (
            seletorDeCliente?.(setClienteId)
          )}
          <Campo rotulo="Data">{(id) => <CampoDeData id={id} max={hojeEmTexto()} value={data} onChange={(e) => setData(e.target.value)} />}</Campo>
          <Campo rotulo="Observação (opcional)">{(id) => <AreaDeTexto id={id} maxLength={1000} value={observacao} onChange={(e) => setObservacao(e.target.value)} />}</Campo>
        </div>
      </BlocoLateral>
      <BlocoLateral iniciaAberto={Boolean(entrega)} titulo="Resumo" icone={<IconeNota />}>
        <dl className="flex flex-col gap-1.5">
          <LinhaDoResumo rotulo="Subtotal" valor={formatarCentavos(Math.max(subtotal, 0))} />
          <LinhaDoResumo rotulo="Peças" valor={pecas} />
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="text-suave">Desconto</span>
            <div className="w-36">
              <CampoMoeda aria-label="Desconto da venda" valor={descontoDaVenda} aoMudar={setDescontoDaVenda} />
            </div>
          </div>
          <LinhaDoResumo rotulo="Total" valor={formatarCentavos(Math.max(total, 0))} forte />
          {entrega && (
            <>
              <LinhaDoResumo rotulo="Já cobrado na encomenda" valor={formatarCentavos(coberto)} />
              {emAberto > 0 && <LinhaDoResumo rotulo="Dele, ainda a receber" valor={formatarCentavos(emAberto)} />}
              <LinhaDoResumo rotulo="A cobrar agora" valor={formatarCentavos(aCobrar)} />
            </>
          )}
        </dl>
      </BlocoLateral>
      <BlocoLateral iniciaAberto={Boolean(entrega)} titulo="Pagamento" icone={<IconeCartao />}>
        {entrega && aCobrar === 0 && pagamentos.length === 0 ? (
          <p className="text-sm text-suave">Nada a cobrar nesta entrega.</p>
        ) : carrinho.length > 0 || pagamentos.length > 0 ? (
          <div className="flex flex-col gap-3">
            <PagamentosDaVenda total={aCobrar} pagamentos={pagamentos} meios={meiosRegistrados} aoMudar={setPagamentos} restanteFicaAReceber={Boolean(entrega)} repassaTaxa />
            {entrega && restante > 0 && <Campo rotulo="O restante será pago até">{(id) => <CampoDeData id={id} value={vencimento} onChange={(e) => setVencimento(e.target.value)} />}</Campo>}
          </div>
        ) : (
          <p className="text-sm text-suave">Adicione um produto para informar o pagamento.</p>
        )}
      </BlocoLateral>
    </>
  );

  return (
    <TelaDeLancamento
      titulo={entrega ? `Entregar ${entrega.referencia}` : "Nova venda"}
      lateral={lateral}
      imprimir={{ aoClicar: imprimir, motivoDesabilitado: carrinho.length === 0 ? "Adicione um produto para imprimir a venda." : undefined }}
      rotuloDoRegistrar={entrega ? "Registrar entrega" : "Registrar venda"}
      rotuloRegistrando="Registrando..."
      motivoDeNaoRegistrar={motivoDeNaoRegistrar}
      salvando={salvando}
      alterado={carrinho.length > 0}
      aoRegistrar={aoRegistrar}
      aoCancelar={aoCancelar}
    >
      <BuscaDeProdutos tipoDePreco={tipoDePreco} destacarSemSaldo={configuracao?.destacarTamanhosSemEstoque ?? true} buscar={buscarProdutosParaVenda} aoAdicionar={aoAdicionarProduto} />

      {entrega && (
        <div className="flex flex-wrap items-end gap-2">
          <Campo rotulo="Juntar outra encomenda (número)" className="flex w-64 flex-col gap-1.5">
            {(id) => (
              <Input
                id={id}
                autoComplete="off"
                value={outraEncomenda}
                onChange={(e) => setOutraEncomenda(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  void juntar();
                }}
              />
            )}
          </Campo>
          <Button type="button" variante="contorno" onClick={() => void juntar()}>
            Juntar
          </Button>
        </div>
      )}

      <CarrinhoDaVenda linhas={carrinho} aoMudar={trocarCarrinho} destacarSemSaldo={configuracao?.destacarTamanhosSemEstoque ?? true} />

      {pedindoPagamento && (
        <JanelaDePagamento
          total={aCobrar}
          pagamentos={pagamentos}
          meios={meiosRegistrados}
          salvando={salvando}
          aoMudar={setPagamentos}
          aoConcluir={(lista) => {
            setPagamentos(lista);
            void registrar(lista).then(() => setPedindoPagamento(false));
          }}
          aoFechar={() => setPedindoPagamento(false)}
        />
      )}
    </TelaDeLancamento>
  );
}
