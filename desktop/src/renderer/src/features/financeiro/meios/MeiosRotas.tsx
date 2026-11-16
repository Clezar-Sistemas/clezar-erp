import { RotasDeCadastro } from "@/app/RotasDeCadastro";
import { CADASTRO_DE_MEIOS } from "./cadastro";
import { MeioFormulario } from "./MeioFormulario";
import { MeiosLista } from "./MeiosLista";

/** As telas de meio de pagamento: raiz (lista) · /novo · /{id} (consulta) · /{id}/editar · /{id}/duplicar. */
export function MeiosRotas() {
  return <RotasDeCadastro raiz={CADASTRO_DE_MEIOS.raiz} lista={<MeiosLista />} formulario={(p) => <MeioFormulario {...p} />} />;
}
