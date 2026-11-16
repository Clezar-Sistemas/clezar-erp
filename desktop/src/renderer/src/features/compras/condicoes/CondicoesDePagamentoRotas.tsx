import { RotasDeCadastro } from "@/app/RotasDeCadastro";
import { CADASTRO_DE_CONDICOES_DE_PAGAMENTO } from "./cadastro";
import { CondicaoDePagamentoFormulario } from "./CondicaoDePagamentoFormulario";
import { CondicoesDePagamentoLista } from "./CondicoesDePagamentoLista";

/** As telas da condição de pagamento: raiz (lista) · /novo · /{id} (consulta) · /{id}/editar · /{id}/duplicar. */
export function CondicoesDePagamentoRotas() {
  return <RotasDeCadastro raiz={CADASTRO_DE_CONDICOES_DE_PAGAMENTO.raiz} lista={<CondicoesDePagamentoLista />} formulario={(p) => <CondicaoDePagamentoFormulario {...p} />} />;
}
