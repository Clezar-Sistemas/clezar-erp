import { useNavegacao } from "@/app/navegacao";
import { avisarMudanca } from "@/shared/lib/mudancas";
import { NovaCompra } from "./NovaCompra";
import { RAIZ_DAS_COMPRAS } from "./valores";

/**
 * "Nova compra", a operação do módulo: uma aba só com o diálogo de registro. Registrar (ou cancelar) fecha a aba e volta para a de
 * origem; a lista de compras, se estiver aberta, se atualiza sozinha.
 */
export function NovaCompraNaAba() {
  const { fechar } = useNavegacao();
  return (
    <>
      <h1 className="sr-only">Nova compra</h1>
      <NovaCompra
        aberto
        aoFechar={() => void fechar({ forcar: true })}
        aoRegistrada={() => {
          avisarMudanca(RAIZ_DAS_COMPRAS);
          void fechar({ forcar: true });
        }}
      />
    </>
  );
}
