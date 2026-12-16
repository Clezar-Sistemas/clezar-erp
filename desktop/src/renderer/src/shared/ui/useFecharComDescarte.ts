import { useCallback } from "react";
import { useConfirmar } from "@/shared/ui/Confirmacao";

/** O fechar de um registro aberto em edição: com alteração não salva, pergunta antes de descartar. */
export function useFecharComDescarte(alterado: boolean, aoFechar: () => void): () => void {
  const confirmar = useConfirmar();
  return useCallback(() => {
    if (!alterado) return aoFechar();
    void confirmar({ titulo: "Descartar alterações?", mensagem: "Há alterações não salvas. Se sair agora, elas serão perdidas.", confirmar: "Descartar e sair", cancelar: "Continuar editando", perigo: true }).then((sair) => sair && aoFechar());
  }, [alterado, aoFechar, confirmar]);
}
