import { RotasDeCadastro } from "@/components/RotasDeCadastro";
import { PessoaFormulario } from "@/pessoas/PessoaFormulario";
import { PessoasLista } from "@/pessoas/PessoasLista";
import { CADASTRO_DE_REVENDEDORES } from "./cadastro";
import { RAIZ_DE_REVENDEDORES } from "./raiz";

/** fichas/revendedores · /novo · /{id} (consulta) · /{id}/editar · /{id}/duplicar */
export function RevendedoresRotas() {
  return (
    <RotasDeCadastro
      raiz={RAIZ_DE_REVENDEDORES}
      lista={<PessoasLista cadastro={CADASTRO_DE_REVENDEDORES} />}
      formulario={(p) => <PessoaFormulario cadastro={CADASTRO_DE_REVENDEDORES} {...p} />}
    />
  );
}
