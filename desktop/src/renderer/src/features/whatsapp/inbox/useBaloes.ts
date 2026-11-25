import { useCallback, useEffect, useRef, useState } from "react";
import { listarBaloes, type Balao, type Conversa } from "./api";

/** As mensagens de uma conversa. Relê quando passa mensagem nela ou quando a fila do número dela muda. */
export function useBaloes(conversa: Conversa) {
  const [baloes, setBaloes] = useState<Balao[] | null>(null);
  const pedido = useRef(0);
  const { id, numeroId } = conversa;

  const recarregar = useCallback(async () => {
    const meu = ++pedido.current;
    const lista = await listarBaloes(id).catch(() => null);
    if (meu === pedido.current && lista) setBaloes(lista);
  }, [id]);

  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  useEffect(
    () =>
      window.clezar.whatsapp.aoReceberEvento((evento) => {
        const daConversa = evento.tipo === "conversa" && (evento.dados?.includes(id) ?? false);
        if (daConversa || (evento.tipo === "mensagem" && evento.numeroId === numeroId)) void recarregar();
      }),
    [id, numeroId, recarregar],
  );

  return { baloes, recarregar };
}
