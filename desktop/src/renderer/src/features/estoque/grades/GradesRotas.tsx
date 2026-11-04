import { RotasDeCadastro } from "@/app/RotasDeCadastro";
import { CADASTRO_DE_GRADES } from "./cadastro";
import { GradeFormulario } from "./GradeFormulario";
import { GradesLista } from "./GradesLista";

/** As telas de grade: raiz (lista) · /novo · /{id} (consulta) · /{id}/editar · /{id}/duplicar. */
export function GradesRotas() {
  return <RotasDeCadastro raiz={CADASTRO_DE_GRADES.raiz} lista={<GradesLista />} formulario={(p) => <GradeFormulario {...p} />} />;
}
