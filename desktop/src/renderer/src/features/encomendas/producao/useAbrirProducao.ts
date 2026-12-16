import { useNavegacao } from "@/app/navegacao";
import { sugerir } from "@/shared/lib/sugestoes";

export const ROTA_DA_PRODUCAO = "encomendas/producao";

/** Abre a tela de Produção, parada na encomenda de onde se veio. */
export function useAbrirProducao(): (encomendaId: string) => void {
  const { abrir } = useNavegacao();
  return (encomendaId) => {
    sugerir("producao.encomenda", encomendaId);
    void abrir(ROTA_DA_PRODUCAO);
  };
}
