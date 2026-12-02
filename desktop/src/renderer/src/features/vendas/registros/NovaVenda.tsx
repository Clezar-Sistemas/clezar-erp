import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Input } from "@/shared/ui/campos";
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
import { IconeCalendario, IconeCartao, IconeDocumento, IconeNota, IconeProduto, IconeUsuario } from "@/shared/ui/icones";
import { BlocoLateral, Conferencia, LinhaDoResumo, TelaEmPassos } from "@/shared/pdv/TelaEmPassos";
import type { ProdutoParaPdv } from "@/shared/pdv/tipos";
import { avisosDeSaldoPorLinha } from "@/shared/pdv/saldo";
import { adicionarAoCarrinho, montarPedido, pagamentoEmBranco, restanteDosPagamentos, totaisDaVenda, totalDaLinha, type LinhaDoCarrinho, type PagamentoEmEdicao } from "./valores";

interface Props {
  /** Depois de registrar: a lista se atualiza e a tela fecha. */
  aoRegistrada: () => void;
  /** Sai da tela sem registrar (a navegação pergunta antes se há algo digitado). */
  aoCancelar?: () => void;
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

/** A venda do ERP é de balcão e a varejo; origem e tabela de preço de outros canais ficam para o PDV, que será um sistema à parte. */
const origem: OrigemDaVenda = "Balcao";
const tipoDePreco: TipoDePreco = "Varejo";

/**
 * O PDV, orientado a busca e teclado: busca de produtos, quantidades por tamanho, carrinho, pagamentos que fecham com o total e o botão
 * de registrar (que diz o que falta quando está indisponível). O servidor é a palavra final: saldo, meios e valores são conferidos lá.
 */
export function NovaVenda({ aoRegistrada, aoCancelar, seletorDeCliente }: Props) {
  const notificar = useNotificar();
  const [configuracao, setConfiguracao] = useState<ConfiguracaoDeVendas | null>(null);
  const [clienteId, setClienteId] = useState<string | null>(null);
  const [data, setData] = useState(hojeEmTexto());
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

  const motivoDeNaoRegistrar = carrinho.length === 0 ? "Adicione pelo menos um produto à venda."
    : carrinho.some((l) => l.quantidade <= 0) ? "Um dos itens está com quantidade zero. Informe a quantidade ou remova o item."
    : carrinho.some((l) => l.desconto > l.quantidade * l.preco) ? "O desconto de um item é maior que o valor do próprio item."
    : descontoDaVenda > subtotal ? "O desconto da venda é maior que o total dos itens."
    : total <= 0 ? "O total da venda está zerado. Confira os preços e os descontos."
    : data === "" ? "Informe a data da venda."
    : pagamentos.length === 0 ? "Informe como a venda foi paga, no passo Pagamento."
    : pagamentos.some((p) => p.meioId === "") ? "Escolha o meio de pagamento em todas as linhas do pagamento."
    : pagamentos.some((p) => p.valor <= 0) ? "Uma das linhas de pagamento está sem valor."
    : restante !== 0 ? (restante > 0 ? `Faltam ${formatarCentavos(restante)} para completar o total da venda.` : `Os pagamentos passam do total em ${formatarCentavos(-restante)}.`)
    : undefined;

  /** Troca o carrinho e, se alguma peça passou do saldo, avisa por toast (quando a empresa quer o aviso). */
  function trocarCarrinho(novo: LinhaDoCarrinho[]) {
    if (configuracao?.avisarVendaSemEstoque ?? true) for (const { chave, texto } of avisosDeSaldoPorLinha(carrinho, novo, configuracao?.permitirVendaSemEstoque ?? false, configuracao?.identificacaoNoAviso ?? undefined)) notificar({ tipo: "aviso", texto, chave });
    setCarrinho(novo);
  }

  function aoAdicionarProduto(produto: ProdutoParaPdv, quantidades: Record<string, number>) {
    const novo = adicionarAoCarrinho(carrinho, produto, quantidades, tipoDePreco);
    trocarCarrinho(novo);
    // O primeiro pagamento já nasce com o total, para o caso comum (um meio só) ser só escolher o meio.
    if (pagamentos.length === 1 && pagamentos[0]!.meioId === "") setPagamentos([{ ...pagamentos[0]!, valor: Math.max(totaisDaVenda(novo, descontoDaVenda).total, 0) }]);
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

  const nomeDoMeio = (id: string) => meiosRegistrados.find((m) => m.id === id)?.nome ?? "Meio não escolhido";

  const principal = (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,2fr)_12rem_minmax(0,2fr)]">
        {seletorDeCliente(setClienteId)}
        <Campo rotulo="Data" icone={<IconeCalendario />}>{(id) => <Input id={id} type="date" value={data} onChange={(e) => setData(e.target.value)} />}</Campo>
        <Campo rotulo="Observação (opcional)" icone={<IconeNota />}>{(id) => <Input id={id} maxLength={1000} value={observacao} onChange={(e) => setObservacao(e.target.value)} />}</Campo>
      </div>

      <BuscaDeProdutos tipoDePreco={tipoDePreco} destacarSemSaldo={configuracao?.destacarTamanhosSemEstoque ?? true} buscar={buscarProdutosParaVenda} aoAdicionar={aoAdicionarProduto} />

      <CarrinhoDaVenda linhas={carrinho} aoMudar={trocarCarrinho} destacarSemSaldo={configuracao?.destacarTamanhosSemEstoque ?? true} />
    </>
  );

  const pagamento = pagamentos.length > 0 ? <PagamentosDaVenda total={total} pagamentos={pagamentos} meios={meiosRegistrados} aoMudar={setPagamentos} repassaTaxa /> : <p className="rounded-padrao border border-dashed border-borda px-3 py-6 text-center text-sm text-suave">Adicione um produto no passo Principal para informar o pagamento.</p>;

  const resumo = (
    <Conferencia
      dados={[
        { rotulo: "Cliente", valor: clienteId ? "Cliente escolhido" : "Consumidor final" },
        { rotulo: "Data", valor: data.split("-").reverse().join("/") },
        { rotulo: "Observação", valor: observacao || "—" },
      ]}
      itens={carrinho.map((l) => ({ chave: l.chave, descricao: `${l.referencia} · ${l.nome} · ${l.tamanho}`, quantidade: l.quantidade, total: formatarCentavos(Math.max(totalDaLinha(l), 0)) }))}
    />
  );

  const lateral = (
    <>
      <BlocoLateral titulo="Resumo" icone={<IconeNota />}>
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
        </dl>
      </BlocoLateral>
      <BlocoLateral titulo="Pagamento" icone={<IconeCartao />}>
        {pagamentos.length === 0 ? (
          <p className="text-sm text-suave">Nenhum pagamento informado.</p>
        ) : (
          <dl className="flex flex-col gap-1.5">
            {pagamentos.map((p) => (
              <LinhaDoResumo key={p.chave} rotulo={nomeDoMeio(p.meioId)} valor={formatarCentavos(p.valor)} />
            ))}
            {restante !== 0 && <LinhaDoResumo rotulo={restante > 0 ? "Falta" : "Sobra"} valor={formatarCentavos(Math.abs(restante))} />}
          </dl>
        )}
      </BlocoLateral>
    </>
  );

  return (
    <TelaEmPassos
      titulo="Nova venda"
      passos={[
        { id: "principal", rotulo: "Principal", icone: <IconeProduto />, conteudo: principal },
        { id: "pagamento", rotulo: "Pagamento", icone: <IconeCartao />, conteudo: pagamento },
        { id: "resumo", rotulo: "Resumo", icone: <IconeDocumento />, conteudo: resumo },
      ]}
      lateral={lateral}
      rotuloDoRegistrar="Registrar venda"
      rotuloRegistrando="Registrando..."
      motivoDeNaoRegistrar={motivoDeNaoRegistrar}
      salvando={salvando}
      alterado={carrinho.length > 0}
      aoRegistrar={() => void registrar()}
      aoCancelar={aoCancelar}
    />
  );
}
