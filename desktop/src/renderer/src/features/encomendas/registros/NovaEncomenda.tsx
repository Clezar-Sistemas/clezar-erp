import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useSugestao } from "@/shared/lib/sugestoes";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Campo } from "@/shared/ui/Campo";
import { IconeFechar } from "@/shared/ui/icones";
import { useNotificar } from "@/shared/ui/Toasts";
import { CampoMoeda } from "@/shared/inputs/CampoMoeda";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { useOpcoesDoCadastro } from "@/shared/form/useOpcoesDoCadastro";
import { BuscaDeProdutos } from "@/shared/pdv/BuscaDeProdutos";
import { CampoDoItem, ItemDoCarrinho } from "@/shared/pdv/ItemDoCarrinho";
import { PagamentosDaVenda } from "@/shared/pdv/PagamentosDaVenda";
import { avisosDeSaldoPorLinha } from "@/shared/pdv/saldo";
import { Segmentado } from "@/shared/ui/Segmentado";
import { IconeAgenda, IconeCalendario, IconeCartao, IconeDocumento, IconeNota, IconeProduto, IconeUsuario } from "@/shared/ui/icones";
import { BlocoLateral, Conferencia, LinhaDoResumo, TelaEmPassos } from "@/shared/pdv/TelaEmPassos";
import { pagamentoEmBranco, restanteDosPagamentos, type PagamentoEmEdicao } from "@/shared/pdv/tipos";
import { buscarProdutosParaEncomenda, carregarMeiosParaEncomenda, obterConfiguracaoParaEncomenda, editarEncomenda, registrarEncomenda, type ConfiguracaoDeVendas, type Encomenda } from "./api";
import { adicionarAoPedido, montarPedidoDeEncomenda, totalDoPedido, valorDaLinha, linhasDaEncomenda, type LinhaDaEncomenda } from "./valores";

interface Props {
  aoRegistrada: (encomenda: Encomenda) => void;
  /** Corrige esta encomenda (ainda sem entrega) em vez de registrar outra. O sinal já recebido não muda. */
  editando?: Encomenda;
  /** Sai da tela sem registrar (a navegação pergunta antes se há algo digitado). */
  aoCancelar?: () => void;
  /** O seletor de cliente vem de fora (o app o monta com o de Pessoas): uma feature não importa de outra. Avisa o id do escolhido. */
  seletorDeCliente: (aoEscolher: (clienteId: string | null) => void) => ReactNode;
}

function hojeEmTexto(agora = new Date()): string {
  const dois = (n: number) => String(n).padStart(2, "0");
  return `${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}`;
}

/**
 * Pedir uma encomenda: o cliente, a previsão de entrega, as peças com o preço combinado e o sinal. Cada peça é do estoque (fica
 * separada e só sai na entrega) ou para produzir. O que o sinal não cobrir fica a receber, vencendo na previsão (ou na data que for escolhida).
 */
export function NovaEncomenda({ aoRegistrada, aoCancelar, seletorDeCliente, editando }: Props) {
  const notificar = useNotificar();
  const [configuracao, setConfiguracao] = useState<ConfiguracaoDeVendas | null>(null);
  const [clienteId, setClienteId] = useState<string | null>(editando?.clienteId ?? null);
  const [data, setData] = useState(editando?.dataDoPedido ?? hojeEmTexto());
  const [previsao, setPrevisao] = useState(editando?.previsaoDeEntrega ?? "");
  // O calendário do Início abre esta tela já com a data em que a pessoa clicou.
  useSugestao("encomenda.previsao", setPrevisao);
  const [linhas, setLinhas] = useState<LinhaDaEncomenda[]>(() => (editando ? linhasDaEncomenda(editando) : []));
  const [pagamentos, setPagamentos] = useState<PagamentoEmEdicao[]>([]);
  const [vencimento, setVencimento] = useState("");
  const [observacao, setObservacao] = useState(editando?.observacao ?? "");
  const [salvando, setSalvando] = useState(false);

  const meios = useOpcoesDoCadastro(carregarMeiosParaEncomenda, "", null, "financeiro/meios-de-pagamento", "os meios de pagamento");
  const meiosRegistrados = meios.registros ?? [];
  const meiosComParcelas = useMemo(() => new Set(meiosRegistrados.filter((m) => m.aceitaParcelas).map((m) => m.id)), [meiosRegistrados]);
  const meiosDeCartao = useMemo(() => new Set(meiosRegistrados.filter((m) => m.tipo === "CartaoDeCredito" || m.tipo === "CartaoDeDebito").map((m) => m.id)), [meiosRegistrados]);

  useEffect(() => {
    let atual = true;
    void obterConfiguracaoParaEncomenda().then((c) => atual && setConfiguracao(c));
    return () => {
      atual = false;
    };
  }, []);

  const total = useMemo(() => totalDoPedido(linhas), [linhas]);
  const restante = restanteDosPagamentos(total, pagamentos);

  const motivoDeNaoRegistrar = !clienteId ? "Escolha o cliente da encomenda."
    : data === "" ? "Informe a data do pedido."
    : previsao === "" ? "Informe a previsão de entrega."
    : previsao < data ? "A previsão de entrega não pode ser antes da data do pedido."
    : linhas.length === 0 ? "Adicione pelo menos uma peça à encomenda."
    : linhas.some((l) => l.quantidade <= 0) ? "Uma das peças está com quantidade zero. Informe a quantidade ou remova a peça."
    : total <= 0 ? "O total da encomenda está zerado. Confira os preços."
    : pagamentos.some((p) => p.meioId === "") ? "Escolha o meio de pagamento em todas as linhas do sinal."
    : pagamentos.some((p) => p.valor <= 0) ? "Uma das linhas do sinal está sem valor."
    : restante < 0 ? `O sinal passa do total da encomenda em ${formatarCentavos(-restante)}.`
    : undefined;

  /** Troca as peças e avisa por toast quando as que saem do estoque passam do que há livre. */
  function trocarLinhas(novas: LinhaDaEncomenda[]) {
    if (configuracao?.avisarVendaSemEstoque ?? true) {
      const doEstoque = (lista: LinhaDaEncomenda[]) => lista.filter((l) => l.doEstoque);
      for (const { chave, texto } of avisosDeSaldoPorLinha(doEstoque(linhas), doEstoque(novas), configuracao?.permitirVendaSemEstoque ?? false, configuracao?.identificacaoNoAviso ?? undefined)) notificar({ tipo: "aviso", texto, chave });
    }
    setLinhas(novas);
  }

  const alterar = (chave: string, mudanca: Partial<LinhaDaEncomenda>) => trocarLinhas(linhas.map((l) => (l.chave === chave ? { ...l, ...mudanca } : l)));

  async function registrar() {
    if (motivoDeNaoRegistrar || salvando || !clienteId) return;
    setSalvando(true);
    try {
      const pedido = montarPedidoDeEncomenda({ clienteId, dataDoPedido: data, previsaoDeEntrega: previsao, linhas, pagamentos, vencimentoDoRestante: restante > 0 ? vencimento : "", observacao, meiosComParcelas, meiosDeCartao });
      const resultado = editando
        ? await editarEncomenda(editando.id, { clienteId, dataDoPedido: data, previsaoDeEntrega: previsao, itens: pedido.itens, vencimentoDaDiferenca: vencimento || null, observacao: pedido.observacao, versao: editando.versao })
        : await registrarEncomenda(pedido);
      if (resultado.ok) {
        notificar({ tipo: "sucesso", texto: `${resultado.registro.referencia} ${editando ? "alterada" : "registrada"}.` });
        aoRegistrada(resultado.registro);
        return;
      }
      const primeiroCampo = Object.values(resultado.campos ?? {})[0];
      notificar({ tipo: "erro", texto: primeiroCampo ?? resultado.erro ?? "Não foi possível salvar a encomenda." });
    } finally {
      setSalvando(false);
    }
  }

  const nomeDoMeio = (id: string) => meiosRegistrados.find((m) => m.id === id)?.nome ?? "Meio não escolhido";
  const pecas = linhas.reduce((soma, l) => soma + l.quantidade, 0);

  const principal = (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_12rem]">
        {seletorDeCliente(setClienteId)}
        <Campo rotulo="Data do pedido" icone={<IconeCalendario />}>{(id) => <Input id={id} type="date" value={data} onChange={(e) => setData(e.target.value)} />}</Campo>
        <Campo rotulo="Previsão de entrega" icone={<IconeAgenda />}>{(id) => <Input id={id} type="date" value={previsao} onChange={(e) => setPrevisao(e.target.value)} />}</Campo>
      </div>

      <BuscaDeProdutos tipoDePreco="Varejo" destacarSemSaldo={configuracao?.destacarTamanhosSemEstoque ?? true} buscar={buscarProdutosParaEncomenda} aoAdicionar={(produto, quantidades) => trocarLinhas(adicionarAoPedido(linhas, produto, quantidades))} />

      {linhas.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-borda px-3 py-8 text-center text-sm text-suave">Nenhuma peça ainda. Busque um produto acima.</p>
      ) : (
        <ul aria-label="Peças da encomenda" className="flex flex-col gap-2">
          {linhas.map((l) => {
            const nome = `${l.referencia} ${l.tamanho}`;
            return (
              <ItemDoCarrinho
                key={l.chave}
                imagemUrl={l.imagemUrl}
                produtoId={l.produtoId}
                nome={l.nome}
                referencia={l.referencia}
                tamanho={l.tamanho}
                rotuloAcessivel={nome}
                quantidade={l.quantidade}
                aoMudarQuantidade={(quantidade) => alterar(l.chave, { quantidade })}
                semSaldo={l.doEstoque && l.quantidade > l.saldo && (configuracao?.destacarTamanhosSemEstoque ?? true)}
                total={formatarCentavos(valorDaLinha(l))}
                aoRemover={() => setLinhas((c) => c.filter((x) => x.chave !== l.chave))}
              >
                <div className="flex flex-col gap-1 text-[0.6875rem] text-suave">
                  Sai de
                  <Segmentado
                    rotulo={`De onde sai ${nome}`}
                    semRotulo
                    opcoes={[{ valor: "estoque", rotulo: "Estoque" }, { valor: "producao", rotulo: "Produção" }]}
                    valor={l.doEstoque ? "estoque" : "producao"}
                    aoMudar={(valor) => alterar(l.chave, { doEstoque: valor === "estoque" })}
                  />
                </div>
                <CampoDoItem rotulo="Preço">
                  <CampoMoeda aria-label={`Preço de ${nome}`} valor={l.preco} aoMudar={(preco) => alterar(l.chave, { preco })} />
                </CampoDoItem>
              </ItemDoCarrinho>
            );
          })}
        </ul>
      )}

      <Campo rotulo="Observação (opcional)" icone={<IconeNota />}>{(id) => <Input id={id} maxLength={1000} value={observacao} onChange={(e) => setObservacao(e.target.value)} />}</Campo>
    </>
  );

  const diferenca = editando ? total - Math.round(Number(editando.total) * 100) : 0;
  const pagamento = editando ? (
    <section aria-label="Diferença" className="flex flex-col gap-2 text-sm">
      <p>
        {diferenca === 0 ? "O total não mudou." : diferenca > 0 ? `O total sobe ${formatarCentavos(diferenca)}: a diferença vira conta a receber.` : `O total desce ${formatarCentavos(-diferenca)}: o que há a receber diminui.`}
        <span className="text-suave"> O sinal já recebido não muda.</span>
      </p>
      {diferenca > 0 && (
        <Campo rotulo="A diferença vence em" icone={<IconeCalendario />} ajuda="Vazio: vence na previsão de entrega." className="flex max-w-xs flex-col gap-1.5">
          {(id) => <Input id={id} type="date" value={vencimento} onChange={(e) => setVencimento(e.target.value)} />}
        </Campo>
      )}
    </section>
  ) :
    total > 0 ? (
      <section aria-label="Sinal" className="flex flex-col gap-2">
        <h2 className="text-sm font-medium">Sinal (opcional)</h2>
        <PagamentosDaVenda total={total} pagamentos={pagamentos} meios={meiosRegistrados} aoMudar={setPagamentos} restanteFicaAReceber />
        {restante > 0 && (
          <Campo rotulo="O restante vence em" icone={<IconeCalendario />} ajuda="Vazio: vence na previsão de entrega." className="flex max-w-xs flex-col gap-1.5">
            {(id) => <Input id={id} type="date" value={vencimento} onChange={(e) => setVencimento(e.target.value)} />}
          </Campo>
        )}
      </section>
    ) : (
      <p className="rounded-padrao border border-dashed border-borda px-3 py-6 text-center text-sm text-suave">Adicione uma peça no passo Principal para informar o sinal.</p>
    );

  const resumo = (
    <Conferencia
      dados={[
        { rotulo: "Cliente", valor: clienteId ? "Cliente escolhido" : "—" },
        { rotulo: "Data do pedido", valor: data.split("-").reverse().join("/") },
        { rotulo: "Previsão de entrega", valor: previsao ? previsao.split("-").reverse().join("/") : "—" },
        { rotulo: "Observação", valor: observacao || "—" },
      ]}
      itens={linhas.map((l) => ({ chave: l.chave, descricao: `${l.referencia} · ${l.nome} · ${l.tamanho} · ${l.doEstoque ? "do estoque" : "produzir"}`, quantidade: l.quantidade, total: formatarCentavos(valorDaLinha(l)) }))}
    />
  );

  const lateral = (
    <>
      <BlocoLateral titulo="Resumo" icone={<IconeNota />}>
        <dl className="flex flex-col gap-1.5">
          <LinhaDoResumo rotulo="Peças" valor={pecas} />
          <LinhaDoResumo rotulo="Total da encomenda" valor={formatarCentavos(total)} forte />
        </dl>
      </BlocoLateral>
      <BlocoLateral titulo="Sinal" icone={<IconeCartao />}>
        {pagamentos.length === 0 ? (
          <p className="text-sm text-suave">Nenhum sinal informado.</p>
        ) : (
          <dl className="flex flex-col gap-1.5">
            {pagamentos.map((p) => (
              <LinhaDoResumo key={p.chave} rotulo={nomeDoMeio(p.meioId)} valor={formatarCentavos(p.valor)} />
            ))}
            {restante > 0 && <LinhaDoResumo rotulo="Fica a receber" valor={formatarCentavos(restante)} />}
          </dl>
        )}
      </BlocoLateral>
    </>
  );

  return (
    <TelaEmPassos
      titulo={editando ? "Editar encomenda" : "Nova encomenda"}
      passos={[
        { id: "principal", rotulo: "Principal", icone: <IconeProduto />, conteudo: principal },
        { id: "pagamento", rotulo: editando ? "Diferença" : "Sinal", icone: <IconeCartao />, conteudo: pagamento },
        { id: "resumo", rotulo: "Resumo", icone: <IconeDocumento />, conteudo: resumo },
      ]}
      lateral={lateral}
      rotuloDoRegistrar={editando ? "Salvar alterações" : "Registrar encomenda"}
      rotuloRegistrando={editando ? "Salvando..." : "Registrando..."}
      motivoDeNaoRegistrar={motivoDeNaoRegistrar}
      salvando={salvando}
      alterado={linhas.length > 0}
      aoRegistrar={() => void registrar()}
      aoCancelar={aoCancelar}
    />
  );
}
