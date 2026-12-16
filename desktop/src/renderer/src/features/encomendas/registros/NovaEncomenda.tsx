import { useEffect, useMemo, useState, type ReactNode } from "react";
import { hojeEmTexto } from "@/shared/lib/datas";
import { CampoDeData } from "@/shared/inputs/CampoDeData";
import { useSugestao } from "@/shared/lib/sugestoes";
import { AreaDeTexto, Input } from "@/shared/ui/campos";
import { Campo } from "@/shared/ui/Campo";
import { useNotificar } from "@/shared/ui/Toasts";
import { CampoMoeda } from "@/shared/inputs/CampoMoeda";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { useOpcoesDoCadastro } from "@/shared/form/useOpcoesDoCadastro";
import { BuscaDeProdutos } from "@/shared/pdv/BuscaDeProdutos";
import { CampoDoItem, ItemDoCarrinho } from "@/shared/pdv/ItemDoCarrinho";
import { JanelaDePagamento } from "@/shared/pdv/JanelaDePagamento";
import { PagamentosDaVenda } from "@/shared/pdv/PagamentosDaVenda";
import { avisosDeSaldoPorLinha, motivoDeSaldoInsuficiente } from "@/shared/pdv/saldo";
import { Segmentado } from "@/shared/ui/Segmentado";
import { IconeCalendario, IconeCartao, IconeNota, IconeUsuario } from "@/shared/ui/icones";
import { useImprimirDocumento } from "@/shared/impressao/documento";
import { BlocoLateral, LinhaDoResumo, TelaDeLancamento, type RegistroAberto } from "@/shared/pdv/TelaDeLancamento";
import { pagamentoEmBranco, restanteDosPagamentos, type PagamentoEmEdicao, motivoDosMeios } from "@/shared/pdv/tipos";
import { buscarProdutosParaEncomenda, carregarMeiosParaEncomenda, obterConfiguracaoParaEncomenda, obterTamanhosDasGrades, editarEncomenda, registrarEncomenda, type ConfiguracaoDeVendas, type Encomenda } from "./api";
import { encomendaEmElaboracao } from "./impressao";
import { adicionarAoPedido, adicionarSobMedida, montarPedidoDeEncomenda, totalDoPedido, valorDaLinha, linhasDaEncomenda, type LinhaDaEncomenda } from "./valores";

interface Props {
  aoRegistrada: (encomenda: Encomenda) => void;
  /** Corrige esta encomenda (ainda sem entrega) em vez de registrar outra. O sinal já recebido não muda. */
  editando?: Encomenda;
  registro?: RegistroAberto;
  /** Sai da tela sem registrar (a navegação pergunta antes se há algo digitado). */
  aoCancelar?: () => void;
  /** O seletor de cliente vem de fora (o app o monta com o de Pessoas): uma feature não importa de outra. Avisa o id do escolhido. */
  seletorDeCliente: (aoEscolher: (clienteId: string | null) => void) => ReactNode;
}

/**
 * Pedir uma encomenda: o cliente, a previsão de entrega, as peças com o preço combinado e o sinal. Cada peça é do estoque (fica
 * separada e só sai na entrega) ou para produzir. O que o sinal não cobrir fica a receber, vencendo na previsão (ou na data que for escolhida).
 */
export function NovaEncomenda({ aoRegistrada, aoCancelar, seletorDeCliente, editando, registro }: Props) {
  const notificar = useNotificar();
  const [configuracao, setConfiguracao] = useState<ConfiguracaoDeVendas | null>(null);
  const [tamanhos, setTamanhos] = useState<string[]>([]);
  const [clienteId, setClienteId] = useState<string | null>(editando?.clienteId ?? null);
  const [data, setData] = useState(editando?.dataDoPedido ?? hojeEmTexto());
  const [previsao, setPrevisao] = useState(editando?.previsaoDeEntrega ?? "");
  const [hora, setHora] = useState(editando?.horaDeEntrega?.slice(0, 5) ?? "");
  // O calendário do Início abre esta tela já com a data (e, na semana, a hora) em que a pessoa clicou.
  useSugestao("encomenda.previsao", setPrevisao);
  useSugestao("encomenda.hora", setHora);
  const [linhas, setLinhas] = useState<LinhaDaEncomenda[]>(() => (editando ? linhasDaEncomenda(editando) : []));
  const [pagamentos, setPagamentos] = useState<PagamentoEmEdicao[]>([]);
  const [vencimento, setVencimento] = useState("");
  const [observacao, setObservacao] = useState(editando?.observacao ?? "");
  const [salvando, setSalvando] = useState(false);
  const [pedindoPagamento, setPedindoPagamento] = useState(false);

  const meios = useOpcoesDoCadastro(carregarMeiosParaEncomenda, "", null, "financeiro/meios-de-pagamento", "os meios de pagamento");
  const meiosRegistrados = meios.registros ?? [];
  const meiosComParcelas = useMemo(() => new Set(meiosRegistrados.filter((m) => m.aceitaParcelas).map((m) => m.id)), [meiosRegistrados]);
  const meiosDeCartao = useMemo(() => new Set(meiosRegistrados.filter((m) => m.tipo === "CartaoDeCredito" || m.tipo === "CartaoDeDebito").map((m) => m.id)), [meiosRegistrados]);

  useEffect(() => {
    let atual = true;
    void obterConfiguracaoParaEncomenda().then((c) => atual && setConfiguracao(c));
    void obterTamanhosDasGrades().then((t) => atual && setTamanhos(t));
    return () => {
      atual = false;
    };
  }, []);

  const total = useMemo(() => totalDoPedido(linhas), [linhas]);
  const restante = restanteDosPagamentos(total, pagamentos);

  // Na edição, "alterado" é estar diferente do que está salvo.
  const assinatura = JSON.stringify([clienteId, data, previsao, hora, linhas, observacao, vencimento]);
  const [salva] = useState(assinatura);
  const alterado = editando ? assinatura !== salva : linhas.length > 0;

  const motivoDeNaoRegistrar = editando && !alterado ? "Nada foi alterado."
    : !clienteId ? "Escolha o cliente da encomenda."
    : data === "" ? "Informe a data do pedido."
    : data > hojeEmTexto() ? "A data do pedido não pode ser no futuro."
    : linhas.length > 200 ? "A encomenda aceita no máximo 200 itens."
    : !editando && motivoDeSaldoInsuficiente(linhas.filter((l) => l.doEstoque), configuracao?.permitirVendaSemEstoque, configuracao?.identificacaoNoAviso ?? undefined) ? motivoDeSaldoInsuficiente(linhas.filter((l) => l.doEstoque), configuracao?.permitirVendaSemEstoque, configuracao?.identificacaoNoAviso ?? undefined)
    : previsao === "" ? "Informe a previsão de entrega."
    : previsao < data ? "A previsão de entrega não pode ser antes da data do pedido."
    : linhas.length === 0 ? "Adicione pelo menos uma peça à encomenda."
    : linhas.some((l) => l.quantidade <= 0) ? "Uma das peças está com quantidade zero. Informe a quantidade ou remova a peça."
    : linhas.some((l) => !l.skuId && l.preco <= 0) ? "Informe o preço da peça fora do cadastro."
    : total <= 0 ? "O total da encomenda está zerado. Confira os preços."
    : pagamentos.some((p) => p.meioId === "") ? "Escolha o meio de pagamento em todas as linhas do sinal."
    : motivoDosMeios(pagamentos, meiosRegistrados, false) ? motivoDosMeios(pagamentos, meiosRegistrados, false)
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

  /** Sem sinal lançado, pergunta como o cliente está pagando; dá para seguir sem pagar nada agora. */
  function aoRegistrar() {
    if (motivoDeNaoRegistrar || salvando) return;
    if (!editando && pagamentos.length === 0) {
      setPedindoPagamento(true);
      return;
    }
    void registrar();
  }

  async function registrar(lista: PagamentoEmEdicao[] = pagamentos) {
    if (motivoDeNaoRegistrar || salvando || !clienteId) return;
    setSalvando(true);
    try {
      const pedido = montarPedidoDeEncomenda({ clienteId, dataDoPedido: data, previsaoDeEntrega: previsao, horaDeEntrega: hora, linhas, pagamentos: lista, vencimentoDoRestante: restanteDosPagamentos(total, lista) > 0 ? vencimento : "", observacao, meiosComParcelas, meiosDeCartao });
      const resultado = editando
        ? await editarEncomenda(editando.id, { clienteId, dataDoPedido: data, previsaoDeEntrega: previsao, ...(hora ? { horaDeEntrega: hora } : {}), itens: pedido.itens, vencimentoDaDiferenca: vencimento || null, observacao: pedido.observacao, versao: editando.versao })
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

  const diferenca = editando ? total - Math.round(Number(editando.total) * 100) : 0;
  const imprimirDocumento = useImprimirDocumento();
  const imprimir = () => void imprimirDocumento(encomendaEmElaboracao({ data, previsao, hora, linhas, total, pagamentos, nomeDoMeio, observacao }));

  const lateral = (
    <>
      <BlocoLateral fixo titulo="Encomenda" icone={<IconeUsuario />}>
        <div className="flex flex-col gap-3">
          {seletorDeCliente(setClienteId)}
          <Campo rotulo="Data do pedido">{(id) => <CampoDeData id={id} max={hojeEmTexto()} value={data} onChange={(e) => setData(e.target.value)} />}</Campo>
          <Campo rotulo="Previsão de entrega" ajuda="Data e, se combinada, a hora.">{(id) => <CampoDeData id={id} value={previsao} onChange={(e) => setPrevisao(e.target.value)} hora={{ value: hora, onChange: setHora }} />}</Campo>
          <Campo rotulo="Observação (opcional)">{(id) => <AreaDeTexto id={id} maxLength={1000} value={observacao} onChange={(e) => setObservacao(e.target.value)} />}</Campo>
        </div>
      </BlocoLateral>
      <BlocoLateral iniciaAberto={false} titulo="Resumo" icone={<IconeNota />}>
        <dl className="flex flex-col gap-1.5">
          <LinhaDoResumo rotulo="Peças" valor={pecas} />
          <LinhaDoResumo rotulo="Total da encomenda" valor={formatarCentavos(total)} forte />
        </dl>
      </BlocoLateral>
      {editando ? (
        <BlocoLateral iniciaAberto={false} titulo="Diferença" icone={<IconeCartao />}>
          <div className="flex flex-col gap-2 text-sm">
            <p>
              {diferenca === 0 ? "O total não mudou." : diferenca > 0 ? `O total sobe ${formatarCentavos(diferenca)}: a diferença vira conta a receber.` : `O total desce ${formatarCentavos(-diferenca)}: o que há a receber diminui.`}
              <span className="text-suave"> O sinal já recebido não muda.</span>
            </p>
            {diferenca > 0 && (
              <Campo rotulo="A diferença vence em" icone={<IconeCalendario />} ajuda="Vazio: vence na previsão de entrega." className="flex flex-col gap-1.5">
                {(id) => <CampoDeData id={id} value={vencimento} onChange={(e) => setVencimento(e.target.value)} />}
              </Campo>
            )}
          </div>
        </BlocoLateral>
      ) : (
        <BlocoLateral iniciaAberto={false} titulo="Sinal (opcional)" icone={<IconeCartao />}>
          {total > 0 ? (
            <div className="flex flex-col gap-2">
              <PagamentosDaVenda total={total} pagamentos={pagamentos} meios={meiosRegistrados} aoMudar={setPagamentos} restanteFicaAReceber />
              {restante > 0 && (
                <Campo rotulo="O restante vence em" icone={<IconeCalendario />} ajuda="Vazio: vence na previsão de entrega." className="flex flex-col gap-1.5">
                  {(id) => <CampoDeData id={id} value={vencimento} onChange={(e) => setVencimento(e.target.value)} />}
                </Campo>
              )}
            </div>
          ) : (
            <p className="text-sm text-suave">Adicione uma peça para informar o sinal.</p>
          )}
        </BlocoLateral>
      )}
    </>
  );

  return (
    <TelaDeLancamento
      titulo={editando ? "Editar encomenda" : "Nova encomenda"}
      lateral={lateral}
      imprimir={{ aoClicar: imprimir, motivoDesabilitado: linhas.length === 0 ? "Adicione uma peça para imprimir a encomenda." : undefined }}
      rotuloDoRegistrar={editando ? "Salvar alterações" : "Registrar encomenda"}
      rotuloRegistrando={editando ? "Salvando..." : "Registrando..."}
      motivoDeNaoRegistrar={motivoDeNaoRegistrar}
      salvando={salvando}
      alterado={alterado}
      registro={registro}
      aoRegistrar={aoRegistrar}
      aoCancelar={aoCancelar}
    >
      <BuscaDeProdutos tipoDePreco="Varejo" destacarSemSaldo={configuracao?.destacarTamanhosSemEstoque ?? true} buscar={buscarProdutosParaEncomenda} aoAdicionar={(produto, quantidades) => trocarLinhas(adicionarAoPedido(linhas, produto, quantidades))} semProduto={{ tamanhos, aoAdicionar: (tamanho, quantidade) => trocarLinhas(adicionarSobMedida(linhas, tamanho, quantidade)) }} />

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
                rodape={
                  <label className="flex items-center gap-2 text-xs text-suave">
                    Observação
                    <Input aria-label={`Observação de ${nome}`} className="h-9 flex-1 text-sm text-texto" maxLength={300} value={l.observacao ?? ""} onChange={(e) => alterar(l.chave, { observacao: e.target.value })} />
                  </label>
                }
              >
                {l.skuId && <div className="flex flex-col gap-1 text-[0.6875rem] text-suave">
                  Sai de
                  <Segmentado
                    rotulo={`De onde sai ${nome}`}
                    semRotulo
                    opcoes={[{ valor: "estoque", rotulo: "Estoque" }, { valor: "producao", rotulo: "Produção" }]}
                    valor={l.doEstoque ? "estoque" : "producao"}
                    aoMudar={(valor) => alterar(l.chave, { doEstoque: valor === "estoque" })}
                  />
                </div>}
                <CampoDoItem rotulo="Preço">
                  <CampoMoeda aria-label={`Preço de ${nome}`} valor={l.preco} aoMudar={(preco) => alterar(l.chave, { preco })} />
                </CampoDoItem>
              </ItemDoCarrinho>
            );
          })}
        </ul>
      )}

      {pedindoPagamento && (
        <JanelaDePagamento
          modo="lancar"
          restanteFicaAReceber
          total={total}
          pagamentos={pagamentos}
          meios={meiosRegistrados}
          salvando={salvando}
          rotuloDoConcluir="Registrar encomenda"
          aoMudar={setPagamentos}
          aoConcluir={(lista) => {
            setPagamentos(lista);
            void registrar(lista).then(() => setPedindoPagamento(false));
          }}
          semPagamento={{ rotulo: "Registrar sem pagamento", aoEscolher: () => void registrar([]).then(() => setPedindoPagamento(false)) }}
          aoFechar={() => setPedindoPagamento(false)}
        />
      )}
    </TelaDeLancamento>
  );
}
