import { cn } from "@/shared/lib/utils";
import type { Conversa } from "./api";
import { nomeDaConversa, quando } from "./formatos";

interface Props {
  conversas: Conversa[];
  selecionadaId: string | null;
  /** Com mais de um número, cada linha diz por qual a conversa chegou. */
  mostrarNumero: boolean;
  aoEscolher: (id: string) => void;
}

export function ListaDeConversas({ conversas, selecionadaId, mostrarNumero, aoEscolher }: Props) {
  return (
    <ul aria-label="Conversas">
      {conversas.map((c) => (
        <li key={c.id}>
          <button
            type="button"
            aria-current={c.id === selecionadaId ? "true" : undefined}
            onClick={() => aoEscolher(c.id)}
            className={cn("flex w-full flex-col gap-0.5 border-b border-borda px-3 py-2.5 text-left hover:bg-realce", c.id === selecionadaId && "bg-realce")}
          >
            <span className="flex items-baseline justify-between gap-2">
              <span className="truncate font-medium">{nomeDaConversa(c)}</span>
              <span className="shrink-0 text-xs text-suave">{quando(c.ultimaMensagemEm)}</span>
            </span>
            <span className="flex items-center justify-between gap-2">
              <span className="truncate text-sm text-suave">{c.previa}</span>
              {Number(c.naoLidas) > 0 && (
                <span aria-label={`${c.naoLidas} não lidas`} className="min-w-5 shrink-0 rounded-full bg-primaria px-1.5 text-center text-xs font-medium text-primaria-texto">
                  {c.naoLidas}
                </span>
              )}
            </span>
            {mostrarNumero && <span className="truncate text-xs text-suave">{c.numeroApelido}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}
