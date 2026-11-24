import type { ReactNode } from "react";
import { useNavegacao } from "@/app/navegacao";
import { avisarMudanca } from "@/shared/lib/mudancas";
import { NovaEncomenda } from "./NovaEncomenda";
import { RAIZ_DAS_ENCOMENDAS } from "./valores";

/** "Nova encomenda", a operação do módulo, numa aba. Registrar fecha a aba e volta para a de origem; a lista, se estiver aberta, se atualiza sozinha. */
export function NovaEncomendaNaAba({ seletorDeCliente }: { seletorDeCliente: (aoEscolher: (clienteId: string | null) => void) => ReactNode }) {
  const { fechar } = useNavegacao();
  return (
    <NovaEncomenda
      seletorDeCliente={seletorDeCliente}
      aoCancelar={() => void fechar()}
      aoRegistrada={() => {
        avisarMudanca(RAIZ_DAS_ENCOMENDAS);
        void fechar({ forcar: true });
      }}
    />
  );
}
