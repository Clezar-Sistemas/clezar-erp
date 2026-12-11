import { useMemo, useState } from "react";
import { motivoDosMeios } from "@/shared/pdv/tipos";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Campo } from "@/shared/ui/Campo";
import { Combobox } from "@/shared/ui/combobox";
import { Dialogo } from "@/shared/ui/Dialogo";
import { IconeFechar } from "@/shared/ui/icones";
import { useNotificar } from "@/shared/ui/Toasts";
import { centavosParaDecimal, formatarCentavos } from "@/shared/inputs/dinheiro";
import { useOpcoesDoCadastro } from "@/shared/form/useOpcoesDoCadastro";
import { BuscaDeProdutos } from "@/shared/pdv/BuscaDeProdutos";
import { PagamentosDaVenda } from "@/shared/pdv/PagamentosDaVenda";
import type { ProdutoParaPdv } from "@/shared/pdv/tipos";
import { buscarProdutosParaVenda, carregarContasParaVenda, carregarMeiosParaVenda, devolverVenda, type Venda } from "./api";
import { adicionarAoCarrinho, contaDaDevolucao, pagamentosParaOServidor, restanteDosPagamentos, totaisDaVenda, totalDaLinha, valorDevolvido, type LinhaDoCarrinho, type PagamentoEmEdicao } from "./valores";

interface Props {
  venda: Venda | null;
  aoFechar: () => void;
  aoDevolvida: (venda: Venda) => void;
}

/** Os campos só existem enquanto o diálogo está aberto: cada abertura começa do zero. */
export function DevolverVenda(props: Props) {
  return props.venda ? <FormularioDaDevolucao {...props} venda={props.venda} /> : null;
}

/** Troca ou devolução: o que voltou, o que se leva no lugar e para onde vai a diferença. */
function FormularioDaDevolucao({ venda, aoFechar, aoDevolvida }: Props & { venda: Venda }) {
  const notificar = useNotificar();
  const [quantidades, setQuantidades] = useState<Record<string, string>>({});
  const [troca, setTroca] = useState<LinhaDoCarrinho[]>([]);
  const [pagamentos, setPagamentos] = useState<PagamentoEmEdicao[]>([]);
  const [contaId, setContaId] = useState("");
  const [paraEncomenda, setParaEncomenda] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [salvando, setSalvando] = useState(false);

  const meios = useOpcoesDoCadastro(carregarMeiosParaVenda, "", null, "financeiro/meios-de-pagamento", "os meios de pagamento");
  const contas = useOpcoesDoCadastro(carregarContasParaVenda, "", null, "financeiro/contas", "as contas");
  const meiosRegistrados = meios.registros ?? [];
  const comParcelas = useMemo(() => new Set(meiosRegistrados.filter((m) => m.aceitaParcelas).map((m) => m.id)), [meiosRegistrados]);
  const deCartao = useMemo(() => new Set(meiosRegistrados.filter((m) => m.tipo === "CartaoDeCredito" || m.tipo === "CartaoDeDebito").map((m) => m.id)), [meiosRegistrados]);

  const disponivel = (i: Venda["itens"][number]) => Number(i.quantidade) - Number(i.devolvida);
  const itens = venda.itens.filter((i) => disponivel(i) > 0);
  const voltando = Object.fromEntries(itens.map((i) => [i.id, Number(quantidades[i.id] || 0)]));
  const acima = itens.find((i) => voltando[i.id]! > disponivel(i));
  const algum = itens.some((i) => voltando[i.id]! > 0);
  const devolvido = algum && !acima ? valorDevolvido(venda, voltando) : 0;
  const totalDaTroca = totaisDaVenda(troca, 0).total;
  const { aPagar, abatido, emDinheiro } = contaDaDevolucao(devolvido, totalDaTroca, Math.round(Number(venda.saldoAReceber) * 100));

  const motivoDeNaoDevolver = !algum ? "Informe o que voltou."
    : acima ? `${acima.referencia} ${acima.tamanho}: só dá para devolver ${disponivel(acima)}.`
    : aPagar > 0 && pagamentos.some((p) => p.meioId === "") ? "Escolha o meio de cada pagamento."
    : aPagar > 0 && motivoDosMeios(pagamentos, meiosRegistrados) ? motivoDosMeios(pagamentos, meiosRegistrados)
    : aPagar > 0 && restanteDosPagamentos(aPagar, pagamentos) !== 0 ? "Os pagamentos precisam fechar a diferença."
    : emDinheiro > 0 && contaId === "" ? "Escolha de qual conta sai o dinheiro."
    : motivo.trim().length < 3 ? "Explique o motivo."
    : undefined;

  const adicionar = (produto: ProdutoParaPdv, q: Record<string, number>) => setTroca((atual) => adicionarAoCarrinho(atual, produto, q, venda.tipoDePreco));

  async function devolver() {
    if (motivoDeNaoDevolver || salvando) return;
    setSalvando(true);
    try {
      const resultado = await devolverVenda(venda.id, {
        data: null,
        motivo: motivo.trim(),
        itens: itens.filter((i) => voltando[i.id]! > 0).map((i) => ({ itemDeVendaId: i.id, quantidade: voltando[i.id]! })),
        voltarParaEncomenda: paraEncomenda,
        troca: troca.map((l) => ({ skuId: l.skuId, quantidade: l.quantidade, precoUnitario: centavosParaDecimal(l.preco), desconto: centavosParaDecimal(0) })),
        pagamentos: aPagar > 0 ? pagamentosParaOServidor(pagamentos, comParcelas, deCartao) : [],
        contaBancariaId: emDinheiro > 0 ? contaId : null,
      });
      if (resultado.ok) {
        notificar({ tipo: "sucesso", texto: troca.length > 0 ? `Troca da ${venda.referencia} registrada.` : `Devolução da ${venda.referencia} registrada.` });
        aoDevolvida(resultado.registro);
        aoFechar();
        return;
      }
      notificar({ tipo: "erro", texto: Object.values(resultado.campos ?? {})[0] ?? resultado.erro ?? "Não foi possível registrar a devolução." });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialogo aberto aoFechar={aoFechar} titulo={`Trocar ou devolver · ${venda.referencia}`} largura="max-w-4xl">
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void devolver();
        }}
      >
        <div className="max-h-56 overflow-auto rounded-padrao border border-borda">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">Peças da venda</caption>
            <thead className="sticky top-0 bg-fundo text-left text-xs text-suave">
              <tr>
                <th scope="col" className="px-2 py-1.5 font-normal">Produto</th>
                <th scope="col" className="w-28 px-2 py-1.5 text-right font-normal">Pode voltar</th>
                <th scope="col" className="w-28 px-2 py-1.5 text-right font-normal">Voltou</th>
              </tr>
            </thead>
            <tbody>
              {itens.map((i) => (
                <tr key={i.id} className="border-t border-borda">
                  <td className="px-2 py-1">
                    <span className="font-medium">{i.referencia}</span> · {i.produto} · <span className="font-medium">{i.tamanho}</span>
                  </td>
                  <td className="px-2 py-1 text-right tabular-nums">{disponivel(i)}</td>
                  <td className="px-1.5 py-1">
                    <Input aria-label={`Voltou de ${i.referencia} ${i.tamanho}`} inputMode="numeric" autoComplete="off" className="text-right tabular-nums" value={quantidades[i.id] ?? ""} onChange={(e) => setQuantidades((q) => ({ ...q, [i.id]: e.target.value.replace(/\D/g, "").slice(0, 5) }))} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {venda.itens.some((i) => i.origem === "Encomenda") && (
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" checked={paraEncomenda} onChange={(e) => setParaEncomenda(e.target.checked)} />
            Peça de encomenda volta para a encomenda (pronta, a entregar de novo) em vez do estoque
          </label>
        )}

        <details className="rounded-padrao border border-borda p-3">
          <summary className="cursor-pointer text-sm font-medium">Levar outra peça no lugar {troca.length > 0 ? `(${troca.length})` : ""}</summary>
          <div className="mt-3 flex flex-col gap-3">
            <BuscaDeProdutos tipoDePreco={venda.tipoDePreco} buscar={buscarProdutosParaVenda} aoAdicionar={adicionar} />
            {troca.length > 0 && (
              <ul className="flex flex-col divide-y divide-borda rounded-padrao border border-borda text-sm">
                {troca.map((l) => (
                  <li key={l.chave} className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5">
                    <span>
                      {l.referencia} · {l.nome} · {l.tamanho} · {l.quantidade} × {formatarCentavos(l.preco)} = {formatarCentavos(totalDaLinha(l))}
                    </span>
                    <Button type="button" variante="fantasma" tamanho="pequeno" aria-label={`Remover ${l.referencia} ${l.tamanho} da troca`} onClick={() => setTroca((c) => c.filter((x) => x.chave !== l.chave))}>
                      <IconeFechar className="size-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </details>

        <dl aria-label="Resumo da devolução" className="ml-auto grid grid-cols-[auto_auto] gap-x-6 gap-y-0.5 text-sm tabular-nums">
          <dt className="text-suave">Peças que voltam</dt>
          <dd className="text-right">{formatarCentavos(devolvido)}</dd>
          {totalDaTroca > 0 && (
            <>
              <dt className="text-suave">Peças que saem</dt>
              <dd className="text-right">{formatarCentavos(totalDaTroca)}</dd>
            </>
          )}
          {abatido > 0 && (
            <>
              <dt className="text-suave">Abate do que há a receber</dt>
              <dd className="text-right">{formatarCentavos(abatido)}</dd>
            </>
          )}
          <dt className="font-medium">{aPagar > 0 ? "O cliente paga" : "Devolver em dinheiro"}</dt>
          <dd className="text-right font-semibold">{formatarCentavos(aPagar > 0 ? aPagar : emDinheiro)}</dd>
        </dl>

        {aPagar > 0 && <PagamentosDaVenda total={aPagar} pagamentos={pagamentos} meios={meiosRegistrados} aoMudar={setPagamentos} repassaTaxa />}
        {emDinheiro > 0 && (
          <Campo rotulo="Conta de onde sai o dinheiro" className="flex max-w-sm flex-col gap-1.5">
            {(id) => <Combobox id={id} valor={contaId} aoMudar={setContaId} opcoes={contas.opcoes} somenteDaLista />}
          </Campo>
        )}

        <Campo rotulo="Motivo">{(id) => <Input id={id} maxLength={300} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>

        <div className="flex justify-end gap-3">
          <Button type="button" variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" motivoDesabilitado={salvando ? "Registrando..." : motivoDeNaoDevolver}>
            {salvando ? "Registrando..." : troca.length > 0 ? "Registrar troca" : "Registrar devolução"}
          </Button>
        </div>
      </form>
    </Dialogo>
  );
}
