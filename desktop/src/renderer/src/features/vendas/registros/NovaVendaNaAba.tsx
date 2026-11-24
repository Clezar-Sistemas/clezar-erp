import type { ReactNode } from "react";
import { useNavegacao } from "@/app/navegacao";
import { avisarMudanca } from "@/shared/lib/mudancas";
import { NovaVenda } from "./NovaVenda";
import { RAIZ_DAS_VENDAS } from "./valores";

/**
 * "Nova venda", a operação do módulo: o PDV numa aba. Registrar fecha a aba e volta para a de origem; a lista de vendas, se estiver
 * aberta, se atualiza sozinha.
 */
export function NovaVendaNaAba({ seletorDeCliente }: { seletorDeCliente: (aoEscolher: (clienteId: string | null) => void) => ReactNode }) {
  const { fechar } = useNavegacao();
  return (
    <NovaVenda
      seletorDeCliente={seletorDeCliente}
      aoCancelar={() => void fechar()}
      aoRegistrada={() => {
        avisarMudanca(RAIZ_DAS_VENDAS);
        void fechar({ forcar: true });
      }}
    />
  );
}
