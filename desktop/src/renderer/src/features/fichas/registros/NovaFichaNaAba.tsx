import { useNavegacao } from "@/app/navegacao";
import { avisarMudanca } from "@/shared/lib/mudancas";
import { NovaFicha } from "./NovaFicha";
import { RAIZ_DAS_FICHAS } from "./valores";

/** "Nova ficha", a operação do módulo, numa aba. Enviar fecha a aba e volta para a de origem; a lista de fichas, se estiver aberta, se atualiza sozinha. */
export function NovaFichaNaAba({ revendedorInicial }: { revendedorInicial?: string }) {
  const { fechar } = useNavegacao();
  return (
    <NovaFicha
      revendedorInicial={revendedorInicial}
      aoCancelar={() => void fechar()}
      aoRegistrada={() => {
        avisarMudanca(RAIZ_DAS_FICHAS);
        void fechar({ forcar: true });
      }}
    />
  );
}
