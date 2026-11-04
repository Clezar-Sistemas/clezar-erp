import { RotasDeCadastro } from "@/app/RotasDeCadastro";
import type { CadastroComNome } from "./cadastro";
import { CadastroComNomeFormulario } from "./CadastroComNomeFormulario";
import { CadastroComNomeLista } from "./CadastroComNomeLista";

/** As telas de um cadastro com nome: raiz (lista) · /novo · /{id} (consulta) · /{id}/editar · /{id}/duplicar. */
export function CadastroComNomeRotas({ cadastro }: { cadastro: CadastroComNome }) {
  return <RotasDeCadastro raiz={cadastro.raiz} lista={<CadastroComNomeLista cadastro={cadastro} />} formulario={(p) => <CadastroComNomeFormulario cadastro={cadastro} {...p} />} />;
}
