import { RotasDeCadastro } from "@/components/RotasDeCadastro";
import { useNavegacao } from "@/lib/navegacao";
import type { CadastroDePessoa } from "./cadastro";
import { PessoaFormulario } from "./PessoaFormulario";
import { PessoasLista } from "./PessoasLista";

/** As telas de um cadastro de pessoa: raiz (lista) · /novo · /{id} (consulta) · /{id}/editar · /{id}/duplicar. */
export function PessoasRotas({ cadastro }: { cadastro: CadastroDePessoa }) {
  const { rota } = useNavegacao();
  return <RotasDeCadastro raiz={cadastro.raiz(rota)} lista={<PessoasLista cadastro={cadastro} />} formulario={(p) => <PessoaFormulario cadastro={cadastro} {...p} />} />;
}
