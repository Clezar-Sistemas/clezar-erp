import { useEffect } from "react";
import { resultadoDeMensagem } from "@/features/whatsapp/eventos";
import { formatarTelefone } from "@/features/whatsapp/NumeroDeWhatsappCard";
import { useNotificar } from "@/shared/ui/Toasts";

/**
 * Avisa, em qualquer tela, quando uma mensagem de WhatsApp não saiu (e por quê). A mensagem sai em segundo plano, depois da pessoa
 * já ter fechado o diálogo de envio: sem este aviso, a falha ficaria invisível. Não desenha nada.
 */
export function AvisosDeWhatsapp() {
  const notificar = useNotificar();

  useEffect(() => {
    return window.clezar.whatsapp.aoReceberEvento((evento) => {
      const resultado = resultadoDeMensagem(evento);
      if (resultado?.status !== "Falhou") return;
      notificar({ tipo: "erro", texto: `A mensagem para ${formatarTelefone(resultado.destino)} não foi enviada${resultado.erro ? `: ${resultado.erro}` : "."}` });
    });
  }, [notificar]);

  return null;
}
