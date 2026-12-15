import { useEffect, useState } from "react";
import type { EstadoAtualizacao } from "@comum/tipos";

/** A situação da atualização do app, como o processo principal a informa. */
export function useAtualizacao(): EstadoAtualizacao {
  const [estado, setEstado] = useState<EstadoAtualizacao>({ status: "nenhuma" });

  useEffect(() => {
    void window.clezar.atualizacao.estado().then(setEstado);
    return window.clezar.atualizacao.aoMudar(setEstado);
  }, []);

  return estado;
}
