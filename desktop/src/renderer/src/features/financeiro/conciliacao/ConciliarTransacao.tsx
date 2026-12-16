import { useEffect, useMemo, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Carregando } from "@/shared/ui/Estados";
import { Dialogo } from "@/shared/ui/Dialogo";
import { useNotificar } from "@/shared/ui/Toasts";
import { formatarData } from "@/shared/lib/formatos";
import { cn } from "@/shared/lib/utils";
import { reais } from "@/features/financeiro/titulos/valores";
import { carregarBaixasExistentes, carregarCandidatos, carregarSugestoes, conciliar, vincularBaixas, type BaixaExistente, type CandidatoDeConciliacao, type SugestaoDeConciliacao, type TransacaoBancaria } from "./api";

interface Props {
  /** O lançamento do banco a conciliar; nulo fecha o diálogo. */
  transacao: TransacaoBancaria | null;
  aoFechar: () => void;
  aoConciliado: () => void;
}

/** As listas só existem enquanto há um lançamento: cada conciliação começa do zero. */
export function ConciliarTransacao(props: Props) {
  return props.transacao ? <Formulario {...props} transacao={props.transacao} /> : null;
}

const centavos = (valor: number | string) => Math.round(Number(valor) * 100);

/**
 * Liga o lançamento do banco aos títulos que ele pagou. O sistema sugere os grupos cuja soma bate com o valor; dá para marcar à mão.
 * Antes de confirmar, mostra o que entra (ou sai) pelos títulos e a diferença para o banco: ela vira taxa, desconto ou juros nas baixas.
 */
function Formulario({ transacao, aoFechar, aoConciliado }: Props & { transacao: TransacaoBancaria }) {
  const notificar = useNotificar();
  const credito = Number(transacao.valor) > 0;
  const alvo = Math.abs(centavos(transacao.valor));
  const [sugestoes, setSugestoes] = useState<SugestaoDeConciliacao[] | null>(null);
  const [candidatos, setCandidatos] = useState<CandidatoDeConciliacao[] | null>(null);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [baixas, setBaixas] = useState<BaixaExistente[]>([]);
  const [vinculadas, setVinculadas] = useState<Set<string>>(new Set());
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    let atual = true;
    void carregarSugestoes(transacao.id).then((s) => atual && setSugestoes(s ?? []));
    void carregarCandidatos(transacao.id).then((c) => atual && setCandidatos(c ?? []));
    void carregarBaixasExistentes(transacao.id).then((b) => atual && setBaixas(b ?? []));
    return () => {
      atual = false;
    };
  }, [transacao.id]);

  const esperado = useMemo(() => (candidatos ?? []).filter((c) => marcados.has(c.id)).reduce((soma, c) => soma + centavos(c.esperado), 0), [candidatos, marcados]);
  const diferenca = esperado - alvo;
  const motivoDeNaoConciliar = marcados.size === 0 ? "Marque ao menos um título." : undefined;
  const somaDasBaixas = baixas.filter((b) => vinculadas.has(b.baixaId)).reduce((soma, b) => soma + centavos(b.movimentado), 0);
  const motivoDeNaoVincular = vinculadas.size === 0 ? "Marque ao menos uma baixa." : somaDasBaixas !== alvo ? `As baixas somam ${reais(somaDasBaixas / 100)} e o banco movimentou ${reais(alvo / 100)}.` : undefined;

  function alternar(id: string) {
    setMarcados((atuais) => {
      const novos = new Set(atuais);
      if (!novos.delete(id)) novos.add(id);
      return novos;
    });
  }

  function alternarBaixa(id: string) {
    setVinculadas((atuais) => {
      const novos = new Set(atuais);
      if (!novos.delete(id)) novos.add(id);
      return novos;
    });
  }

  async function vincular() {
    if (motivoDeNaoVincular || salvando) return;
    setSalvando(true);
    try {
      const resultado = await vincularBaixas(transacao.id, [...vinculadas]);
      if (!resultado.ok) {
        notificar({ tipo: "erro", texto: Object.values(resultado.campos ?? {})[0] ?? resultado.erro ?? "Não foi possível vincular as baixas." });
        return;
      }
      notificar({ tipo: "sucesso", texto: "Lançamento ligado às baixas que já existiam." });
      aoConciliado();
      aoFechar();
    } finally {
      setSalvando(false);
    }
  }

  async function confirmar() {
    if (motivoDeNaoConciliar || salvando) return;
    setSalvando(true);
    try {
      const resultado = await conciliar(transacao.id, [...marcados]);
      if (!resultado.ok) {
        notificar({ tipo: "erro", texto: Object.values(resultado.campos ?? {})[0] ?? resultado.erro ?? "Não foi possível conciliar." });
        return;
      }
      const ajuste = centavos(resultado.registro.ajuste);
      notificar({
        tipo: "sucesso",
        texto: `Conciliado: ${resultado.registro.baixas} baixa${resultado.registro.baixas === 1 ? "" : "s"} lançada${resultado.registro.baixas === 1 ? "" : "s"}${ajuste === 0 ? "." : `, com ${credito ? (ajuste > 0 ? "taxa" : "juros") : ajuste > 0 ? "desconto" : "juros"} de ${reais(Math.abs(ajuste) / 100)}.`}`,
      });
      aoConciliado();
      aoFechar();
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialogo aberto aoFechar={aoFechar} titulo="Conciliar lançamento do banco" largura="max-w-3xl">
      <div className="flex flex-col gap-4">
        <p className="text-sm text-suave">
          {formatarData(transacao.data)} · {transacao.conta} · {transacao.descricao} ·{" "}
          <strong className={cn("tabular-nums", credito ? "text-sucesso" : "text-perigo")}>{credito ? `+${reais(transacao.valor)}` : reais(transacao.valor)}</strong>
        </p>

        <section aria-label="Sugestões" className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">Sugestões</h3>
          {!sugestoes ? (
            <Carregando rotulo="Procurando títulos que somam esse valor" linhas={2} />
          ) : sugestoes.length === 0 ? (
            <p className="text-sm text-suave">Nenhum grupo de títulos soma esse valor. Marque os títulos à mão, abaixo.</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {sugestoes.map((s) => (
                <li key={s.tituloIds.join(",")} className="flex items-center justify-between gap-3 rounded-padrao border border-borda px-3 py-2 text-sm">
                  <span>
                    {s.descricao} · <span className="tabular-nums">{reais(s.esperado)}</span>
                    {Number(s.diferenca) !== 0 && <span className="text-suave"> (diferença de {reais(Math.abs(Number(s.diferenca)))})</span>}
                  </span>
                  <Button type="button" tamanho="pequeno" variante="contorno" onClick={() => setMarcados(new Set(s.tituloIds))}>
                    Usar esta
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-label="Títulos em aberto" className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">{credito ? "Contas a receber em aberto" : "Contas a pagar em aberto"}</h3>
          {!candidatos ? (
            <Carregando rotulo="Carregando os títulos" linhas={3} />
          ) : candidatos.length === 0 ? (
            <p className="text-sm text-suave">Nenhum título em aberto para ligar a este lançamento.</p>
          ) : (
            <div className="max-h-64 overflow-auto rounded-xl border border-borda">
              <table className="w-full border-collapse text-sm">
                <caption className="sr-only">Títulos em aberto que este lançamento pode ter pago</caption>
                <thead>
                  <tr className="sticky top-0 bg-fundo text-left text-xs text-suave">
                    <th scope="col" className="w-10 px-3 py-2" />
                    <th scope="col" className="px-3 py-2 font-medium">Título</th>
                    <th scope="col" className="px-3 py-2 font-medium">{credito ? "Cliente" : "Fornecedor"}</th>
                    <th scope="col" className="px-3 py-2 font-medium">Vence em</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Saldo</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Esperado</th>
                  </tr>
                </thead>
                <tbody>
                  {candidatos.map((c) => (
                    <tr key={c.id} className="border-t border-borda">
                      <td className="px-3 py-1.5">
                        <input type="checkbox" aria-label={`Marcar ${c.referencia}`} checked={marcados.has(c.id)} onChange={() => alternar(c.id)} />
                      </td>
                      <td className="px-3 py-1.5">
                        {c.referencia} · {c.descricao}
                        {c.meioDePagamento && <span className="text-suave"> · {c.meioDePagamento}</span>}
                      </td>
                      <td className="px-3 py-1.5">{c.pessoa ?? ""}</td>
                      <td className="px-3 py-1.5 tabular-nums">{formatarData(c.vencimento)}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{reais(c.saldo)}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{reais(c.esperado)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {baixas.length > 0 && (
          <section aria-label="Baixas já lançadas" className="flex flex-col gap-2">
            <h3 className="text-sm font-medium">Já baixou à mão? Ligue o lançamento a estas baixas</h3>
            <ul className="flex max-h-40 flex-col gap-1 overflow-auto">
              {baixas.map((b) => (
                <li key={b.baixaId}>
                  <label className="flex cursor-pointer items-center gap-3 rounded-padrao border border-borda px-3 py-1.5 text-sm">
                    <input type="checkbox" aria-label={`Vincular a baixa de ${b.referencia}`} checked={vinculadas.has(b.baixaId)} onChange={() => alternarBaixa(b.baixaId)} />
                    <span className="flex-1">
                      {b.referencia} · {b.descricao}
                      {b.pessoa && <span className="text-suave"> · {b.pessoa}</span>} · <span className="tabular-nums">{formatarData(b.data)}</span>
                    </span>
                    <span className="tabular-nums">{reais(b.movimentado)}</span>
                  </label>
                </li>
              ))}
            </ul>
            <div className="flex justify-end">
              <Button type="button" variante="contorno" tamanho="pequeno" onClick={() => void vincular()} ocupado={salvando} motivoDesabilitado={motivoDeNaoVincular}>
                {salvando ? "Ligando..." : "Ligar às baixas marcadas"}
              </Button>
            </div>
          </section>
        )}

        <p className="text-sm" aria-live="polite">
          Marcados: <strong className="tabular-nums">{reais(esperado / 100)}</strong> · banco: <strong className="tabular-nums">{reais(alvo / 100)}</strong>
          {marcados.size > 0 && diferenca !== 0 && (
            <span className="text-suave">
              {" "}
              · a diferença de {reais(Math.abs(diferenca) / 100)} vira {credito ? (diferenca > 0 ? "taxa" : "juros") : diferenca > 0 ? "desconto" : "juros"} nas baixas
            </span>
          )}
        </p>

        <div className="flex justify-end gap-3">
          <Button type="button" variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="button" onClick={() => void confirmar()} ocupado={salvando} motivoDesabilitado={motivoDeNaoConciliar}>
            {salvando ? "Conciliando..." : "Conciliar"}
          </Button>
        </div>
      </div>
    </Dialogo>
  );
}
