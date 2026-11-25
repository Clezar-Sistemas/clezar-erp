import { Fragment, useLayoutEffect, useRef } from "react";
import { cn } from "@/shared/lib/utils";
import type { Balao } from "./api";
import { formatarDia, formatarHora } from "./formatos";

const SITUACOES: Record<string, string> = { Pendente: "Na fila", Enviando: "Enviando...", Falhou: "Não foi enviada" };

function Conteudo({ balao }: { balao: Balao }) {
  return (
    <>
      {balao.tipo === "Foto" && balao.fotoUrl && <img src={balao.fotoUrl} alt="Foto da conversa" className="max-h-64 rounded-lg object-contain" />}
      {balao.tipo === "Foto" && !balao.fotoUrl && <p className="italic text-suave">Foto: veja no celular.</p>}
      {balao.tipo === "Outro" && <p className="italic text-suave">{balao.texto}: veja no celular.</p>}
      {balao.tipo !== "Outro" && balao.texto && <p className="whitespace-pre-wrap break-words">{balao.texto}</p>}
    </>
  );
}

/** As mensagens, da mais antiga para a mais nova, com a rolagem no fim. */
export function Baloes({ baloes }: { baloes: Balao[] }) {
  const caixa = useRef<HTMLDivElement>(null);
  const ultimo = baloes.at(-1)?.id;
  useLayoutEffect(() => {
    if (caixa.current) caixa.current.scrollTop = caixa.current.scrollHeight;
  }, [ultimo]);

  return (
    // A foto só tem altura depois de carregar: quando carrega, quem estava no fim continua no fim.
    <div ref={caixa} onLoadCapture={() => caixa.current && (caixa.current.scrollTop = caixa.current.scrollHeight)} className="min-h-0 flex-1 overflow-y-auto bg-fundo-suave p-4">
      <ol aria-label="Mensagens" className="flex flex-col gap-1.5">
        {baloes.map((b, i) => {
          const dia = formatarDia(b.em);
          const enviada = b.direcao === "Enviada";
          return (
            <Fragment key={b.id}>
              {(i === 0 || formatarDia(baloes[i - 1]!.em) !== dia) && <li className="self-center rounded-full bg-cartao px-3 py-0.5 text-xs text-suave">{dia}</li>}
              <li
                className={cn(
                  "flex max-w-[75%] flex-col gap-1 rounded-xl border border-borda px-3 py-2 text-sm",
                  enviada ? "self-end bg-[color-mix(in_oklab,var(--primaria)_14%,var(--cartao,transparent))]" : "self-start bg-cartao",
                )}
              >
                <Conteudo balao={b} />
                <span className={cn("self-end text-xs text-suave", b.status === "Falhou" && "text-perigo")}>
                  {SITUACOES[b.status] ? `${SITUACOES[b.status]}${b.status === "Falhou" && b.erro ? `: ${b.erro}` : ""} · ` : ""}
                  {formatarHora(b.em)}
                </span>
              </li>
            </Fragment>
          );
        })}
      </ol>
    </div>
  );
}
