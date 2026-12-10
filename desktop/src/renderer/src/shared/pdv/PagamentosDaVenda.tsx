import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { IconeCartao, IconeFechar, IconeMais } from "@/shared/ui/icones";
import { IconeDoMeio } from "@/shared/ui/IconeDoMeio";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { cn } from "@/shared/lib/utils";
import { JanelaDePagamento } from "./JanelaDePagamento";
import { BANDEIRAS, MAXIMO_DE_PAGAMENTOS, motivoDoMeioIndisponivel, restanteDosPagamentos, type MeioParaPdv, type PagamentoEmEdicao } from "./tipos";

interface Props {
  total: number;
  pagamentos: PagamentoEmEdicao[];
  meios: MeioParaPdv[];
  aoMudar: (pagamentos: PagamentoEmEdicao[]) => void;
  /** O que faltar pagar não é erro: fica a receber (o acerto de ficha e a entrega de encomenda). */
  restanteFicaAReceber?: boolean;
  /** O documento repassa a taxa do cartão ao cliente quando o meio manda (a venda, o acerto de ficha e a entrega; o sinal da encomenda não). */
  repassaTaxa?: boolean;
  /** Mantido por compatibilidade: a lista é sempre compacta. */
  compacto?: boolean;
}

const ehCartao = (m: MeioParaPdv | undefined) => m?.tipo === "CartaoDeCredito" || m?.tipo === "CartaoDeDebito";

/** A segunda linha do pagamento: como foi pago, em poucas palavras. */
function detalhe(p: PagamentoEmEdicao, meio: MeioParaPdv | undefined): string {
  if (!meio) return "Meio não escolhido";
  const partes: string[] = [];
  const n = Math.max(Number(p.parcelas) || 1, 1);
  if (meio.aceitaParcelas) partes.push(n > 1 ? `${n}× de ${formatarCentavos(Math.round(p.valor / n))}` : "À vista");
  if (ehCartao(meio) && p.bandeira !== "Qualquer") partes.push(BANDEIRAS.find((b) => b.valor === p.bandeira)?.rotulo ?? p.bandeira);
  if (ehCartao(meio) && meio.operadora) partes.push(`paga ${meio.operadora}`);
  if (p.troco) partes.push(`recebido ${formatarCentavos(p.valor + p.troco)}, troco ${formatarCentavos(p.troco)}`);
  return partes.join(" · ") || "À vista";
}

/**
 * Os pagamentos da tela, só o que importa: uma linha por pagamento (ícone, meio, como foi pago e valor) e, embaixo, quanto do total já
 * está coberto. Adicionar e corrigir acontecem na janela de pagamento (meio, depois valor), que é a mesma da hora de registrar:
 * clicar numa linha a reabre no valor dele; o X remove.
 */
export function PagamentosDaVenda({ total, pagamentos, meios, aoMudar, restanteFicaAReceber = false, repassaTaxa = false }: Props) {
  const [janela, setJanela] = useState<{ editar?: string } | null>(null);
  const restante = restanteDosPagamentos(total, pagamentos);
  const pago = pagamentos.reduce((soma, p) => soma + p.valor, 0);
  const coberto = total > 0 ? Math.min(Math.max(pago / total, 0), 1) : 0;
  const fechado = restante === 0 && pagamentos.length > 0;
  const repassa = repassaTaxa || !restanteFicaAReceber;

  return (
    <section aria-label="Pagamentos" className="flex flex-col gap-3">
      {pagamentos.length === 0 ? (
        <p className="text-sm text-suave">Nenhum pagamento informado.</p>
      ) : (
        <ul className="flex flex-col">
          {pagamentos.map((p, i) => {
            const meio = meios.find((m) => m.id === p.meioId);
            const problema = meio ? motivoDoMeioIndisponivel(meio, repassa) : undefined;
            return (
              <li key={p.chave} className="flex items-center gap-1 border-b border-borda py-2 first:pt-0 last:border-b-0">
                <button type="button" aria-label={`Editar o pagamento ${i + 1}${meio ? `: ${meio.nome}` : ""}`} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-xl p-1 text-left transition-colors hover:bg-realce" onClick={() => setJanela({ editar: p.chave })}>
                  <span aria-hidden="true" className={cn("inline-flex size-9 shrink-0 items-center justify-center rounded-xl", meio ? "bg-[color-mix(in_oklab,var(--primaria)_14%,transparent)] text-tinta" : "bg-realce text-suave")}>
                    {meio ? <IconeDoMeio tipo={meio.tipo} className="size-5" /> : <IconeCartao className="size-5" />}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium">{meio?.nome ?? "Escolher meio"}</span>
                    <span className={cn("truncate text-xs", problema ? "text-perigo" : "text-suave")}>{problema ?? detalhe(p, meio)}</span>
                  </span>
                  <span className="shrink-0 text-sm font-medium tabular-nums">{formatarCentavos(p.valor)}</span>
                </button>
                <Button type="button" variante="fantasma" tamanho="pequeno" className="px-2" aria-label={`Remover o pagamento ${i + 1}`} onClick={() => aoMudar(pagamentos.filter((x) => x.chave !== p.chave))}>
                  <IconeFechar className="size-4" />
                </Button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex flex-col gap-1.5">
        <div className="h-1.5 overflow-hidden rounded-full bg-realce" aria-hidden="true">
          <div className={cn("h-full rounded-full transition-[width] duration-300", fechado ? "bg-sucesso" : restante < 0 ? "bg-perigo" : "bg-primaria")} style={{ width: `${coberto * 100}%` }} />
        </div>
        <p className={cn("text-right text-sm tabular-nums", fechado ? "text-sucesso" : restante > 0 && restanteFicaAReceber ? "text-suave" : "text-perigo")} role="status">
          {fechado ? "Pago por inteiro" : restante > 0 ? (restanteFicaAReceber ? `Fica a receber ${formatarCentavos(restante)}` : `Falta ${formatarCentavos(restante)}`) : `Sobra ${formatarCentavos(-restante)}`}
        </p>
      </div>

      <Button type="button" variante="contorno" tamanho="pequeno" className="w-full" disabled={pagamentos.length >= MAXIMO_DE_PAGAMENTOS} title={pagamentos.length >= MAXIMO_DE_PAGAMENTOS ? `No máximo ${MAXIMO_DE_PAGAMENTOS} pagamentos.` : undefined} onClick={() => setJanela({})}>
        <IconeMais className="mr-1 size-4" /> Adicionar pagamento
      </Button>

      {janela && (
        <JanelaDePagamento
          modo="lancar"
          total={total}
          pagamentos={pagamentos}
          meios={meios}
          editar={janela.editar}
          restanteFicaAReceber={restanteFicaAReceber}
          rotuloDoConcluir="Confirmar pagamento"
          aoMudar={aoMudar}
          aoConcluir={(lista) => {
            aoMudar(lista);
            setJanela(null);
          }}
          aoFechar={() => setJanela(null)}
        />
      )}
    </section>
  );
}
