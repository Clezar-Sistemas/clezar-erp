import { useConversas } from "@/features/whatsapp/inbox/useConversas";
import { IconeWhatsapp } from "@/shared/ui/icones";

/** O atalho do topo para a caixa de entrada, com o total de mensagens não lidas. */
export function BotaoDoWhatsapp({ aoAbrir }: { aoAbrir: () => void }) {
  const { conversas } = useConversas();
  const naoLidas = conversas?.reduce((total, c) => total + Number(c.naoLidas), 0) ?? 0;
  const rotulo = naoLidas > 0 ? `WhatsApp (${naoLidas} não lidas)` : "WhatsApp";

  return (
    <button type="button" className="relative inline-flex size-9 items-center justify-center rounded-full text-suave hover:bg-realce hover:text-texto" aria-label={rotulo} title={rotulo} onClick={aoAbrir}>
      <IconeWhatsapp />
      {naoLidas > 0 && (
        <span aria-hidden="true" className="absolute right-0 top-0 min-w-4 rounded-full bg-perigo px-1 text-[10px] font-semibold leading-4 text-fundo">
          {naoLidas > 99 ? "99+" : naoLidas}
        </span>
      )}
    </button>
  );
}
