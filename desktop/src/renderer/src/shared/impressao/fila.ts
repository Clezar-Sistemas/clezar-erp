import { useSyncExternalStore } from "react";
import type { DocumentoImpresso } from "./documento";

/**
 * O documento que está na pré-visualização. Fica fora do React para qualquer tela (ou ação de linha) poder pedir a
 * impressão sem precisar de um provedor em volta; quem desenha é o `VisualizadorDeImpressao`, montado uma vez no app.
 */
let atual: DocumentoImpresso | null = null;
const ouvintes = new Set<() => void>();

function trocar(documento: DocumentoImpresso | null) {
  atual = documento;
  ouvintes.forEach((avisar) => avisar());
}

export const abrirImpressao = (documento: DocumentoImpresso) => trocar(documento);
export const fecharImpressao = () => trocar(null);

export function useDocumentoParaImprimir() {
  return useSyncExternalStore(
    (avisar) => {
      ouvintes.add(avisar);
      return () => ouvintes.delete(avisar);
    },
    () => atual,
  );
}
