import { RotasDeCadastro } from "@/components/RotasDeCadastro";
import { PessoaFormulario } from "@/pessoas/PessoaFormulario";
import { PessoasLista } from "@/pessoas/PessoasLista";
import { CADASTRO_DE_FORNECEDORES } from "./cadastro";
import { RAIZ_DE_FORNECEDORES } from "./raiz";

/** compras/fornecedores · /novo · /{id} (consulta) · /{id}/editar · /{id}/duplicar */
export function FornecedoresRotas() {
  return (
    <RotasDeCadastro
      raiz={RAIZ_DE_FORNECEDORES}
      lista={<PessoasLista cadastro={CADASTRO_DE_FORNECEDORES} />}
      formulario={(p) => <PessoaFormulario cadastro={CADASTRO_DE_FORNECEDORES} {...p} />}
    />
  );
}
