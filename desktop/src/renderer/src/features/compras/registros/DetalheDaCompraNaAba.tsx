import { useNavegacao } from "@/app/navegacao";
import { avisarMudanca } from "@/shared/lib/mudancas";
import { DetalheDaCompra } from "./DetalheDaCompra";
import { RAIZ_DAS_COMPRAS } from "./valores";

/**
 * Uma compra aberta em sua própria aba ("compras/compras/{id}"): é por onde a conta a pagar leva à compra de origem. Fechar volta para a
 * aba anterior; cancelar atualiza a lista de compras e a de contas a pagar, se estiverem abertas.
 */
export function DetalheDaCompraNaAba({ compraId }: { compraId: string }) {
  const { fechar } = useNavegacao();
  return (
    <>
      <h1 className="sr-only">Compra</h1>
      <DetalheDaCompra
        compraId={compraId}
        aoFechar={() => void fechar({ forcar: true })}
        aoCancelada={() => {
          avisarMudanca(RAIZ_DAS_COMPRAS);
          avisarMudanca("financeiro/contas-a-pagar");
        }}
      />
    </>
  );
}
