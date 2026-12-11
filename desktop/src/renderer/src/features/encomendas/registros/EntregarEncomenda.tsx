import { useEffect, useMemo, useState } from "react";
import { hojeEmTexto } from "@/shared/lib/datas";
import { CampoDeData } from "@/shared/inputs/CampoDeData";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Campo } from "@/shared/ui/Campo";
import { Dialogo } from "@/shared/ui/Dialogo";
import { IconeFechar } from "@/shared/ui/icones";
import { useNotificar } from "@/shared/ui/Toasts";
import { CampoMoeda } from "@/shared/inputs/CampoMoeda";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { useOpcoesDoCadastro } from "@/shared/form/useOpcoesDoCadastro";
import { BuscaDeProdutos } from "@/shared/pdv/BuscaDeProdutos";
import { PagamentosDaVenda } from "@/shared/pdv/PagamentosDaVenda";
import { restanteDosPagamentos, type PagamentoEmEdicao, type ProdutoParaPdv, motivoDosMeios } from "@/shared/pdv/tipos";
import { buscarProdutosParaEncomenda, carregarMeiosParaEncomenda, carregarOutrasDoCliente, carregarProntasDeOutrosClientes, entregarEncomendas, obterEncomenda, type Encomenda, type EncomendaResumo, type ResultadoDaEntrega } from "./api";
import { montarPedidoDeEntrega, quantidadeDigitada, recebiveisQueAcompanham, type LinhaDeEstoqueDaEntrega } from "./valores";

interface Props {
  encomenda: Encomenda | null;
  aoFechar: () => void;
  aoEntregue: (resultado: ResultadoDaEntrega) => void;
}

const emCentavos = (valor: number | string) => Math.round(Number(valor) * 100);

/** Os campos só existem enquanto o diálogo está aberto: cada abertura começa do zero. */
export function EntregarEncomenda(props: Props) {
  return props.encomenda ? <FormularioDaEntrega {...props} encomenda={props.encomenda} /> : null;
}

/**
 * A entrega vira uma venda do cliente: as peças prontas desta encomenda (e das outras dele em andamento), mais as do estoque, se
 * houver. O que o cliente já pagou como sinal passa junto e não se cobra de novo; os pagamentos cobrem só o resto.
 */
function FormularioDaEntrega({ encomenda, aoFechar, aoEntregue }: Props & { encomenda: Encomenda }) {
  const notificar = useNotificar();
  const [outras, setOutras] = useState<Encomenda[] | null>(null);
  // Encomendas de outros clientes que quem retira leva junto: as candidatas (carregadas ao abrir a seção) e as já escolhidas.
  const [candidatas, setCandidatas] = useState<EncomendaResumo[] | null>(null);
  const [deOutros, setDeOutros] = useState<Encomenda[]>([]);
  const [data, setData] = useState(hojeEmTexto());
  const [quantidades, setQuantidades] = useState<Record<string, string>>(() => Object.fromEntries(encomenda.itens.filter((i) => Number(i.disponivel) > 0).map((i) => [i.id, String(Number(i.disponivel))])));
  const [estoque, setEstoque] = useState<LinhaDeEstoqueDaEntrega[]>([]);
  const [desconto, setDesconto] = useState(0);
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
    void carregarOutrasDoCliente(encomenda.clienteId, encomenda.id).then((lista) => atual && setOutras(lista)).catch(() => atual && setOutras([]));
    return () => {
      atual = false;
    };
  }, [encomenda.clienteId, encomenda.id]);

  const todas = useMemo(() => [encomenda, ...(outras ?? []), ...deOutros], [encomenda, outras, deOutros]);

  function carregarCandidatas() {
    if (candidatas !== null) return;
    void carregarProntasDeOutrosClientes(encomenda.clienteId, encomenda.id).then(setCandidatas).catch(() => setCandidatas([]));
  }

  async function alternarDeOutro(resumo: EncomendaResumo, levar: boolean) {
    if (!levar) {
      setDeOutros((atual) => atual.filter((e) => e.id !== resumo.id));
      setQuantidades((q) => Object.fromEntries(Object.entries(q).filter(([id]) => !deOutros.find((e) => e.id === resumo.id)?.itens.some((i) => i.id === id))));
      return;
    }
    const { registro } = await obterEncomenda(resumo.id);
    if (!registro) {
      notificar({ tipo: "erro", texto: `Não foi possível abrir a ${resumo.referencia}.` });
      return;
    }
    setDeOutros((atual) => [...atual, registro]);
    setQuantidades((q) => ({ ...q, ...Object.fromEntries(registro.itens.filter((i) => Number(i.disponivel) > 0).map((i) => [i.id, String(Number(i.disponivel))])) }));
  }
  const itens = useMemo(() => todas.flatMap((e) => e.itens.filter((i) => Number(i.disponivel) > 0).map((i) => ({ encomenda: e, item: i }))), [todas]);

  const entregas = itens.map(({ item }) => ({ itemDeEncomendaId: item.id, quantidade: quantidadeDigitada(quantidades[item.id] ?? "") })).filter((e) => e.quantidade !== 0);
  const valorDasEncomendas = itens.reduce((soma, { item }) => soma + (quantidadeDigitada(quantidades[item.id] ?? "") || 0) * emCentavos(item.precoUnitario), 0);
  const valorDoEstoque = estoque.reduce((soma, l) => soma + l.quantidade * l.preco, 0);
  const total = valorDasEncomendas + valorDoEstoque - desconto;

  // O que passa junto: o recebido das encomendas que fazem parte da entrega (só as que têm peça nela).
  const envolvidas = todas.filter((e) => entregas.some((x) => e.itens.some((i) => i.id === x.itemDeEncomendaId)));
  const { jaCoberto } = useMemo(() => recebiveisQueAcompanham(envolvidas, total), [envolvidas, total]);
  const aCobrar = Math.max(total - jaCoberto, 0);
  const restante = restanteDosPagamentos(aCobrar, pagamentos);

  const confuso = entregas.some((e) => Number.isNaN(e.quantidade));
  const acima = itens.find(({ item }) => (quantidadeDigitada(quantidades[item.id] ?? "") || 0) > Number(item.disponivel));
  const motivoDeNaoEntregar = data === "" ? "Informe a data da entrega."
    : data > hojeEmTexto() ? "A data da entrega não pode ser no futuro."
    : confuso ? "Confira as quantidades."
    : acima ? `${acima.item.referencia} ${acima.item.tamanho}: só há ${Number(acima.item.disponivel)} pronta(s) e ainda não entregue(s).`
    : entregas.length === 0 && estoque.length === 0 ? "Informe o que está sendo entregue."
    : estoque.some((l) => l.quantidade <= 0) ? "Há peça do estoque sem quantidade."
    : total <= 0 ? "O total da entrega precisa ser maior que zero."
    : pagamentos.some((p) => p.meioId === "") ? "Escolha o meio de cada pagamento."
    : motivoDosMeios(pagamentos, meiosRegistrados) ? motivoDosMeios(pagamentos, meiosRegistrados)
    : pagamentos.some((p) => p.valor <= 0) ? "Há pagamento sem valor."
    : restante < 0 ? "Os pagamentos passam do que falta cobrar."
    : restante > 0 && vencimento === "" ? "Informe até quando o restante será pago."
    : undefined;

  function aoAdicionarDoEstoque(produto: ProdutoParaPdv, q: Record<string, number>) {
    setEstoque((atual) => {
      const resultado = [...atual];
      for (const t of produto.tamanhos) {
        const quantidade = q[t.tamanho] ?? 0;
        if (quantidade <= 0) continue;
        const existente = resultado.findIndex((l) => l.skuId === t.skuId);
        if (existente >= 0) resultado[existente] = { ...resultado[existente]!, quantidade: resultado[existente]!.quantidade + quantidade };
        else resultado.push({ chave: crypto.randomUUID(), skuId: t.skuId, referencia: produto.referencia, nome: produto.nome, tamanho: t.tamanho, quantidade, preco: emCentavos(t.precoVarejo ?? produto.precoVarejo) });
      }
      return resultado;
    });
  }

  async function entregar() {
    if (motivoDeNaoEntregar || salvando) return;
    setSalvando(true);
    try {
      const resultado = await entregarEncomendas(
        montarPedidoDeEntrega({
          clienteId: encomenda.clienteId,
          data,
          entregas: entregas.map((e) => ({ itemDeEncomendaId: e.itemDeEncomendaId, quantidade: e.quantidade })),
          estoque,
          descontoDaVenda: desconto,
          pagamentos,
          vencimentoDoRestante: restante > 0 ? vencimento : "",
          observacao,
          meiosComParcelas,
          meiosDeCartao,
        }),
      );
      if (resultado.ok) {
        notificar({ tipo: "sucesso", texto: `Entrega registrada na ${resultado.registro.vendaReferencia}.` });
        aoEntregue(resultado.registro);
        aoFechar();
        return;
      }
      const primeiroCampo = Object.values(resultado.campos ?? {})[0];
      notificar({ tipo: "erro", texto: primeiroCampo ?? resultado.erro ?? "Não foi possível registrar a entrega." });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialogo aberto aoFechar={aoFechar} titulo={`Entregar ${encomenda.referencia}`} largura="max-w-4xl">
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void entregar();
        }}
      >
        <p className="text-sm text-suave">
          {encomenda.cliente}: a entrega vira uma venda dele. Só dá para entregar o que está pronto.
          {outras === null ? " Procurando as outras encomendas dele..." : outras.length > 0 ? ` Há mais ${outras.length} encomenda(s) em andamento dele: dá para entregar tudo junto.` : ""}
        </p>

        <div className="max-h-64 overflow-auto rounded-padrao border border-borda">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">Peças prontas para entregar</caption>
            <thead className="sticky top-0 bg-fundo text-left text-xs text-suave">
              <tr>
                <th scope="col" className="px-2 py-1.5 font-normal">Encomenda · Produto</th>
                <th scope="col" className="w-24 px-2 py-1.5 text-right font-normal">Pronta</th>
                <th scope="col" className="w-24 px-2 py-1.5 text-right font-normal">Preço</th>
                <th scope="col" className="w-28 px-2 py-1.5 text-right font-normal">Entregar</th>
              </tr>
            </thead>
            <tbody>
              {itens.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-3 py-4 text-center text-suave">Nada pronto para entregar ainda. Registre a produção, ou entregue só peças do estoque abaixo.</td>
                </tr>
              )}
              {itens.map(({ encomenda: e, item: i }) => (
                <tr key={i.id} className="border-t border-borda">
                  <td className="px-2 py-1">
                    <span className="text-suave">{e.referencia} ·</span> <span className="font-medium">{i.referencia}</span> · {i.produto} · <span className="font-medium">{i.tamanho}</span>
                    {i.observacao && <span className="block text-xs text-suave">{i.observacao}</span>}
                  </td>
                  <td className="px-2 py-1 text-right tabular-nums">{Number(i.disponivel)}</td>
                  <td className="px-2 py-1 text-right tabular-nums">{formatarCentavos(emCentavos(i.precoUnitario))}</td>
                  <td className="px-1.5 py-1">
                    <Input aria-label={`Entregar de ${e.referencia} ${i.referencia} ${i.tamanho}`} inputMode="numeric" autoComplete="off" className="text-right tabular-nums" value={quantidades[i.id] ?? ""} onFocus={(ev) => ev.currentTarget.select()} onChange={(ev) => setQuantidades((q) => ({ ...q, [i.id]: ev.target.value.replace(/\D/g, "").slice(0, 5) }))} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <details className="rounded-padrao border border-borda p-3" onToggle={(e) => e.currentTarget.open && carregarCandidatas()}>
          <summary className="cursor-pointer text-sm font-medium">Levar também encomendas de outros clientes {deOutros.length > 0 ? `(${deOutros.length})` : ""}</summary>
          <div className="mt-3 flex flex-col gap-2 text-sm">
            <p className="text-suave">A venda continua sendo de {encomenda.cliente}, que retira. O que cada cliente já pagou como sinal passa junto e não se cobra de novo.</p>
            {candidatas === null ? (
              <p className="text-suave">Procurando...</p>
            ) : candidatas.length === 0 ? (
              <p className="text-suave">Nenhuma encomenda de outro cliente com peça pronta.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-borda rounded-padrao border border-borda">
                {candidatas.map((c) => (
                  <li key={c.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-1.5">
                      <input type="checkbox" checked={deOutros.some((e) => e.id === c.id)} onChange={(ev) => void alternarDeOutro(c, ev.target.checked)} />
                      <span>
                        {c.referencia} · {c.cliente} · {Number(c.fabricadas) - Number(c.entregues)} peça(s) pronta(s)
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </details>

        <details className="rounded-padrao border border-borda p-3">
          <summary className="cursor-pointer text-sm font-medium">Levar também peças do estoque {estoque.length > 0 ? `(${estoque.length})` : ""}</summary>
          <div className="mt-3 flex flex-col gap-3">
            <BuscaDeProdutos tipoDePreco="Varejo" buscar={buscarProdutosParaEncomenda} aoAdicionar={aoAdicionarDoEstoque} />
            {estoque.length > 0 && (
              <ul className="flex flex-col divide-y divide-borda rounded-padrao border border-borda text-sm">
                {estoque.map((l) => (
                  <li key={l.chave} className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5">
                    <span>
                      {l.referencia} · {l.nome} · {l.tamanho} · {l.quantidade} × {formatarCentavos(l.preco)}
                    </span>
                    <Button type="button" variante="fantasma" tamanho="pequeno" aria-label={`Remover ${l.referencia} ${l.tamanho} do estoque`} onClick={() => setEstoque((c) => c.filter((x) => x.chave !== l.chave))}>
                      <IconeFechar className="size-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </details>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <Campo rotulo="Data da entrega">{(id) => <CampoDeData id={id} max={hojeEmTexto()} value={data} onChange={(e) => setData(e.target.value)} />}</Campo>
          <Campo rotulo="Desconto da venda">{(id) => <CampoMoeda id={id} valor={desconto} aoMudar={setDesconto} />}</Campo>
          <dl aria-label="Resumo da entrega" className="grid grid-cols-[auto_auto] gap-x-6 gap-y-0.5 text-sm tabular-nums sm:col-span-2 sm:ml-auto">
            <dt className="text-suave">Total da venda</dt>
            <dd className="text-right font-semibold">{formatarCentavos(Math.max(total, 0))}</dd>
            <dt className="text-suave">Já pago como sinal</dt>
            <dd className="text-right">-{formatarCentavos(jaCoberto)}</dd>
            <dt className="font-medium">A cobrar agora</dt>
            <dd className="text-right font-semibold">{formatarCentavos(aCobrar)}</dd>
          </dl>
        </div>

        {aCobrar > 0 && (
          <>
            <PagamentosDaVenda total={aCobrar} pagamentos={pagamentos} meios={meiosRegistrados} aoMudar={setPagamentos} restanteFicaAReceber repassaTaxa />
            {restante > 0 && (
              <Campo rotulo="O restante será pago até" className="flex max-w-xs flex-col gap-1.5">
                {(id) => <CampoDeData id={id} value={vencimento} onChange={(e) => setVencimento(e.target.value)} />}
              </Campo>
            )}
          </>
        )}

        <Campo rotulo="Observação (opcional)">{(id) => <Input id={id} maxLength={1000} value={observacao} onChange={(e) => setObservacao(e.target.value)} />}</Campo>

        <div className="flex justify-end gap-3">
          <Button type="button" variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" motivoDesabilitado={salvando ? "Registrando..." : motivoDeNaoEntregar}>
            {salvando ? "Registrando..." : "Registrar entrega"}
          </Button>
        </div>
      </form>
    </Dialogo>
  );
}
