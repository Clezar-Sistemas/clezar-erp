import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Campo } from "@/shared/ui/Campo";
import { IconeFechar } from "@/shared/ui/icones";
import { useNotificar } from "@/shared/ui/Toasts";
import { CampoMoeda } from "@/shared/inputs/CampoMoeda";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { useOpcoesDoCadastro } from "@/shared/form/useOpcoesDoCadastro";
import { BuscaDeProdutos } from "@/shared/pdv/BuscaDeProdutos";
import { PagamentosDaVenda } from "@/shared/pdv/PagamentosDaVenda";
import { pagamentoEmBranco, restanteDosPagamentos, type PagamentoEmEdicao } from "@/shared/pdv/tipos";
import { buscarProdutosParaEncomenda, carregarMeiosParaEncomenda, obterConfiguracaoParaEncomenda, registrarEncomenda, type ConfiguracaoDeVendas } from "./api";
import { adicionarAoPedido, montarPedidoDeEncomenda, totalDoPedido, valorDaLinha, type LinhaDaEncomenda } from "./valores";

interface Props {
  aoRegistrada: () => void;
  /** O seletor de cliente vem de fora (o app o monta com o de Pessoas): uma feature não importa de outra. Avisa o id do escolhido. */
  seletorDeCliente: (aoEscolher: (clienteId: string | null) => void) => ReactNode;
}

function hojeEmTexto(agora = new Date()): string {
  const dois = (n: number) => String(n).padStart(2, "0");
  return `${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}`;
}

/**
 * Pedir uma encomenda: o cliente, a previsão de entrega, as peças com o preço combinado e o sinal. Nada sai do estoque. O que o sinal
 * não cobrir fica a receber, vencendo na previsão (ou na data que for escolhida).
 */
export function NovaEncomenda({ aoRegistrada, seletorDeCliente }: Props) {
  const notificar = useNotificar();
  const [configuracao, setConfiguracao] = useState<ConfiguracaoDeVendas | null>(null);
  const [clienteId, setClienteId] = useState<string | null>(null);
  const [data, setData] = useState(hojeEmTexto());
  const [previsao, setPrevisao] = useState("");
  const [linhas, setLinhas] = useState<LinhaDaEncomenda[]>([]);
  const [pagamentos, setPagamentos] = useState<PagamentoEmEdicao[]>([]);
  const [vencimento, setVencimento] = useState("");
  const [observacao, setObservacao] = useState("");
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

  const motivoDeNaoRegistrar = !clienteId ? "Escolha o cliente."
    : data === "" ? "Informe a data do pedido."
    : previsao === "" ? "Informe a previsão de entrega."
    : previsao < data ? "A previsão de entrega não pode ser antes do pedido."
    : linhas.length === 0 ? "Adicione ao menos uma peça."
    : linhas.some((l) => l.quantidade <= 0) ? "Há item sem quantidade."
    : total <= 0 ? "O total da encomenda precisa ser maior que zero."
    : pagamentos.some((p) => p.meioId === "") ? "Escolha o meio de cada pagamento do sinal."
    : pagamentos.some((p) => p.valor <= 0) ? "Há pagamento sem valor."
    : restante < 0 ? "O sinal passa do total da encomenda."
    : undefined;

  async function registrar() {
    if (motivoDeNaoRegistrar || salvando || !clienteId) return;
    setSalvando(true);
    try {
      const resultado = await registrarEncomenda(
        montarPedidoDeEncomenda({ clienteId, dataDoPedido: data, previsaoDeEntrega: previsao, linhas, pagamentos, vencimentoDoRestante: restante > 0 ? vencimento : "", observacao, meiosComParcelas, meiosDeCartao }),
      );
      if (resultado.ok) {
        notificar({ tipo: "sucesso", texto: `${resultado.registro.referencia} registrada.` });
        aoRegistrada();
        return;
      }
      const primeiroCampo = Object.values(resultado.campos ?? {})[0];
      notificar({ tipo: "erro", texto: primeiroCampo ?? resultado.erro ?? "Não foi possível registrar a encomenda." });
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
        <h1 className="text-lg font-semibold">Nova encomenda</h1>
        <p className="text-sm text-suave">Peças para fabricar sob pedido. Nada sai do estoque agora; o sinal entra na hora se for dinheiro ou PIX.</p>
      </header>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="sm:col-span-2">{seletorDeCliente(setClienteId)}</div>
        <Campo rotulo="Data do pedido">{(id) => <Input id={id} type="date" value={data} onChange={(e) => setData(e.target.value)} />}</Campo>
        <Campo rotulo="Previsão de entrega">{(id) => <Input id={id} type="date" value={previsao} onChange={(e) => setPrevisao(e.target.value)} />}</Campo>
      </div>

      <BuscaDeProdutos tipoDePreco="Varejo" destacarSemSaldo={configuracao?.destacarTamanhosSemEstoque ?? true} buscar={buscarProdutosParaEncomenda} aoAdicionar={(produto, quantidades) => setLinhas((c) => adicionarAoPedido(c, produto, quantidades))} />

      {linhas.length === 0 ? (
        <p className="rounded-padrao border border-dashed border-borda px-3 py-5 text-center text-sm text-suave">Nenhuma peça ainda. Busque um produto acima.</p>
      ) : (
        <div className="overflow-auto rounded-padrao border border-borda">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">Peças da encomenda</caption>
            <thead className="bg-fundo text-left text-xs text-suave">
              <tr>
                <th scope="col" className="px-2 py-1.5 font-normal">Produto</th>
                <th scope="col" className="w-24 px-2 py-1.5 text-right font-normal">Qtd.</th>
                <th scope="col" className="w-32 px-2 py-1.5 text-right font-normal">Preço</th>
                <th scope="col" className="w-28 px-2 py-1.5 text-right font-normal">Valor</th>
                <th scope="col" className="w-10 px-2 py-1.5"><span className="sr-only">Remover</span></th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => {
                const nome = `${l.referencia} ${l.tamanho}`;
                return (
                  <tr key={l.chave} className="border-t border-borda">
                    <td className="px-2 py-1">
                      <span className="font-medium">{l.referencia}</span> · {l.nome} · <span className="font-medium">{l.tamanho}</span>
                    </td>
                    <td className="px-1.5 py-1">
                      <Input aria-label={`Quantidade de ${nome}`} inputMode="numeric" autoComplete="off" className="text-right tabular-nums" value={String(l.quantidade)} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setLinhas((c) => c.map((x) => (x.chave === l.chave ? { ...x, quantidade: Math.min(99_999, Number.parseInt(e.target.value.replace(/\D/g, ""), 10) || 0) } : x)))} />
                    </td>
                    <td className="px-1.5 py-1">
                      <CampoMoeda aria-label={`Preço de ${nome}`} valor={l.preco} aoMudar={(preco) => setLinhas((c) => c.map((x) => (x.chave === l.chave ? { ...x, preco } : x)))} />
                    </td>
                    <td className="px-2 py-1 text-right tabular-nums">{formatarCentavos(valorDaLinha(l))}</td>
                    <td className="px-1 py-1 text-center">
                      <Button type="button" variante="fantasma" tamanho="pequeno" aria-label={`Remover ${nome}`} onClick={() => setLinhas((c) => c.filter((x) => x.chave !== l.chave))}>
                        <IconeFechar className="size-4" />
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Campo rotulo="Observação (opcional)" className="flex flex-col gap-1.5 sm:col-span-2">{(id) => <Input id={id} maxLength={1000} value={observacao} onChange={(e) => setObservacao(e.target.value)} />}</Campo>
        <dl className="flex flex-col justify-end gap-0.5 text-right">
          <dt className="text-xs text-suave">Total da encomenda</dt>
          <dd className="text-xl font-semibold tabular-nums">{formatarCentavos(total)}</dd>
        </dl>
      </div>

      {total > 0 && (
        <section aria-label="Sinal" className="flex flex-col gap-2">
          <h2 className="text-sm font-medium">Sinal (opcional)</h2>
          <PagamentosDaVenda total={total} pagamentos={pagamentos} meios={meiosRegistrados} aoMudar={setPagamentos} restanteFicaAReceber />
          {restante > 0 && (
            <Campo rotulo="O restante vence em (vazio: na previsão de entrega)" className="flex max-w-xs flex-col gap-1.5">
              {(id) => <Input id={id} type="date" value={vencimento} onChange={(e) => setVencimento(e.target.value)} />}
            </Campo>
          )}
        </section>
      )}

      <div className="flex justify-end">
        <Button type="submit" motivoDesabilitado={salvando ? "Registrando..." : motivoDeNaoRegistrar} lado="acima" dica="fim">
          {salvando ? "Registrando..." : "Registrar encomenda"}
        </Button>
      </div>
    </form>
  );
}
