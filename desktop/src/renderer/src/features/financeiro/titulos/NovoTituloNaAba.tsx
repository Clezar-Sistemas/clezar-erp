import { useNavegacao } from "@/app/navegacao";
import { avisarMudanca } from "@/shared/lib/mudancas";
import type { LadoDoTitulo } from "./api";
import { NovoTitulo } from "./NovoTitulo";
import { RAIZ_DO_TITULO } from "./valores";

/** "Novo contas a receber" e "Novo contas a pagar", as operações do módulo, numa aba. Lançar fecha a aba e volta para a de origem; a lista, se estiver aberta, se atualiza sozinha. */
export function NovoTituloNaAba({ lado }: { lado: LadoDoTitulo }) {
  const { fechar } = useNavegacao();
  return (
    <NovoTitulo
      key={lado}
      lado={lado}
      aoFechar={() => void fechar()}
      aoLancado={() => {
        avisarMudanca(RAIZ_DO_TITULO[lado]);
        void fechar({ forcar: true });
      }}
    />
  );
}
