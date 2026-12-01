import { Fragment, useLayoutEffect, useRef } from "react";
import { cn } from "@/shared/lib/utils";
import type { Balao } from "./api";
import { formatarDia, formatarHora } from "./formatos";

const SITUACOES: Record<string, string> = { Pendente: "Na fila", Enviando: "Enviando...", Falhou: "Não foi enviada" };

function Conteudo({ balao }: { balao: Balao }) {
  return (
    <>
      {balao.tipo === "Foto" && balao.fotoUrl && <img src={balao.fotoUrl} alt="Foto da conversa" className="max-h-64 rounded-lg object-contain" />}
      {balao.tipo === "Foto" && !balao.fotoUrl && <p className="italic opacity-80">Foto: veja no celular.</p>}
      {balao.tipo === "Outro" && <p className="italic opacity-80">{balao.texto}: veja no celular.</p>}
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
    <div ref={caixa} onLoadCapture={() => caixa.current && (caixa.current.scrollTop = caixa.current.scrollHeight)} className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
      <ol aria-label="Mensagens" className="flex flex-col gap-2.5">
        {baloes.map((b, i) => {
          const dia = formatarDia(b.em);
          const enviada = b.direcao === "Enviada";
          // A que falhou fica neutra: o motivo em vermelho precisa de contraste.
          const cheia = enviada && b.status !== "Falhou";
          return (
            <Fragment key={b.id}>
              {(i === 0 || formatarDia(baloes[i - 1]!.em) !== dia) && <li className="self-center rounded-full bg-campo px-3 py-0.5 text-xs text-suave">{dia}</li>}
              <li
                className={cn(
                  "surgir flex max-w-[75%] flex-col gap-1 rounded-3xl px-4 py-2.5 text-sm",
                  enviada ? "self-end rounded-br-lg" : "self-start rounded-bl-lg bg-campo",
                  cheia && "bg-primaria text-primaria-texto",
                  enviada && !cheia && "bg-campo",
                )}
              >
                <Conteudo balao={b} />
                <span className={cn("self-end text-xs", cheia ? "opacity-80" : "text-suave", b.status === "Falhou" && "text-perigo")}>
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
