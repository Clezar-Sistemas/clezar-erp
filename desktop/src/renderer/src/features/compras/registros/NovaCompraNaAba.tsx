import { useNavegacao } from "@/app/navegacao";
import { avisarMudanca } from "@/shared/lib/mudancas";
import { NovaCompra } from "./NovaCompra";
import { RAIZ_DAS_COMPRAS } from "./valores";

/** "Nova compra", a operação do módulo, numa aba. Registrar fecha a aba e volta para a de origem; a lista, se estiver aberta, se atualiza sozinha. */
export function NovaCompraNaAba() {
  const { fechar } = useNavegacao();
  return (
    <NovaCompra
      aoFechar={() => void fechar()}
      aoRegistrada={() => {
        avisarMudanca(RAIZ_DAS_COMPRAS);
        void fechar({ forcar: true });
      }}
    />
  );
}
