import { useEffect, useRef, useState } from "react";
import { useNotificar } from "@/shared/ui/Toasts";
import { enviarLinhas, type LinhaDaImportacao, type ResultadoDaImportacao } from "./api";

/** Espera entre a última alteração e a nova conferência. */
export const ESPERA_DA_CONFERENCIA = 400;

/**
 * A conferência das linhas preenchidas: toda alteração (nelas ou na opção de criar cadastros) confere de novo no servidor, e só a resposta
 * da última vale.
 */
export function useRevisao(linhas: LinhaDaImportacao[], criarCadastros: boolean) {
  const notificar = useNotificar();
  const [resultado, setResultado] = useState<ResultadoDaImportacao | null>(null);
  const pedido = useRef(0);

  useEffect(() => {
    const este = ++pedido.current;
    if (linhas.length === 0) {
      setResultado(null);
      return;
    }
    const espera = setTimeout(async () => {
      const resposta = await enviarLinhas(linhas, true, criarCadastros);
      if (este !== pedido.current) return;
      if (resposta.ok) setResultado(resposta.valor);
      else {
        setResultado(null);
        notificar({ tipo: "erro", texto: resposta.erro });
      }
    }, ESPERA_DA_CONFERENCIA);
    return () => clearTimeout(espera);
  }, [linhas, criarCadastros, notificar]);

  return { resultado, setResultado };
}
