import { useCallback, useEffect, useRef, useState } from "react";
import { listarConversas, type Conversa } from "./api";

/** As conversas da empresa, relidas quando chega aviso de conversa nova ou alterada. */
export function useConversas(busca = "") {
  const [conversas, setConversas] = useState<Conversa[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  // Só a resposta do pedido mais novo vale (a busca muda enquanto a anterior ainda está a caminho).
  const pedido = useRef(0);

  const recarregar = useCallback(async () => {
    const meu = ++pedido.current;
    const lista = await listarConversas(busca.trim() || undefined).catch(() => null);
    if (meu !== pedido.current) return;
    setFalhou(lista === null);
    if (lista) setConversas(lista);
  }, [busca]);

  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  useEffect(
    () =>
      window.clezar?.whatsapp?.aoReceberEvento((evento) => {
        if (evento.tipo === "conversa") void recarregar();
      }),
    [recarregar],
  );

  return { conversas, falhou, recarregar };
}
