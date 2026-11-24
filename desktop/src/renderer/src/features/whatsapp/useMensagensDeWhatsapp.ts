import { useCallback, useEffect, useState } from "react";
import { listarMensagens, type MensagemDeWhatsapp } from "./api";
import { resultadoDeMensagem } from "./eventos";

/** As últimas mensagens da fila da empresa, atualizadas ao vivo quando o worker conta como cada uma terminou. */
export function useMensagensDeWhatsapp() {
  const [mensagens, setMensagens] = useState<MensagemDeWhatsapp[] | null>(null);

  const recarregar = useCallback(async () => {
    const lista = await listarMensagens();
    if (lista) setMensagens(lista);
  }, []);

  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  useEffect(() => {
    return window.clezar.whatsapp.aoReceberEvento((evento) => {
      const resultado = resultadoDeMensagem(evento);
      if (!resultado) return;
      setMensagens((atual) => {
        // Mensagem que esta tela ainda não tem (enfileirada em outro lugar): busca a lista de novo.
        if (!atual?.some((m) => m.id === resultado.id)) {
          void recarregar();
          return atual;
        }
        return atual.map((m) => (m.id === resultado.id ? { ...m, status: resultado.status, erro: resultado.erro } : m));
      });
    });
  }, [recarregar]);

  return { mensagens };
}
