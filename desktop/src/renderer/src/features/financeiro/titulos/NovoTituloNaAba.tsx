import { useNavegacao } from "@/app/navegacao";
import { avisarMudanca } from "@/shared/lib/mudancas";
import type { LadoDoTitulo } from "./api";
import { NovoTitulo } from "./NovoTitulo";
import { RAIZ_DO_TITULO } from "./valores";

/**
 * "Novo contas a receber" e "Novo contas a pagar", as operações do módulo: uma aba só com o diálogo de lançamento. Lançar (ou cancelar) fecha
 * a aba e volta para a de origem; a lista, se estiver aberta, se atualiza sozinha.
 */
export function NovoTituloNaAba({ lado }: { lado: LadoDoTitulo }) {
  const { fechar } = useNavegacao();
  return (
    <>
      <h1 className="sr-only">{lado === "receber" ? "Novo contas a receber" : "Novo contas a pagar"}</h1>
      <NovoTitulo
        lado={lado}
        aberto
        aoFechar={() => void fechar({ forcar: true })}
        aoLancado={() => {
          avisarMudanca(RAIZ_DO_TITULO[lado]);
          void fechar({ forcar: true });
        }}
      />
    </>
  );
}
