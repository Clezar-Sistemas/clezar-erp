import { useConversas } from "@/features/whatsapp/inbox/useConversas";
import { cn } from "@/shared/lib/utils";
import { IconeWhatsapp } from "@/shared/ui/icones";

/** O atalho do topo para a caixa de entrada, com o total de mensagens não lidas. Só ganha a cor do WhatsApp aberto ou sob o mouse. */
export function BotaoDoWhatsapp({ ativo = false, aoAbrir }: { ativo?: boolean; aoAbrir: () => void }) {
  const { conversas } = useConversas();
  const naoLidas = conversas?.reduce((total, c) => total + Number(c.naoLidas), 0) ?? 0;
  const rotulo = naoLidas > 0 ? `WhatsApp (${naoLidas} não lidas)` : "WhatsApp";

  return (
    <button
      type="button"
      data-modulo="whatsapp"
      className={cn(
        "vidro relative inline-flex size-10 items-center justify-center rounded-full border hover:bg-[color-mix(in_oklab,var(--modulo)_16%,transparent)] hover:text-tinta",
        ativo ? "bg-[color-mix(in_oklab,var(--modulo)_22%,transparent)] text-tinta" : "text-suave",
      )}
      aria-current={ativo ? "page" : undefined}
      aria-label={rotulo} title={rotulo}
      onClick={aoAbrir}
    >
      <IconeWhatsapp />
      {naoLidas > 0 && (
        <span aria-hidden="true" className="absolute right-0 top-0 min-w-4 rounded-full bg-perigo px-1 text-[10px] font-semibold leading-4 text-fundo">
          {naoLidas > 99 ? "99+" : naoLidas}
        </span>
      )}
    </button>
  );
}
