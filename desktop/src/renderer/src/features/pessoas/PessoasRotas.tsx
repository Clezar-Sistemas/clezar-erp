import { RotasDeCadastro } from "@/app/RotasDeCadastro";
import { useNavegacao } from "@/app/navegacao";
import type { CadastroDePessoa } from "./cadastro";
import { PessoaFormulario, type HistoricoDaPessoa } from "./PessoaFormulario";
import { PessoasLista } from "./PessoasLista";

/** As telas de um cadastro de pessoa: raiz (lista) · /novo · /{id} (consulta) · /{id}/editar · /{id}/duplicar. */
export function PessoasRotas({ cadastro, historico }: { cadastro: CadastroDePessoa; historico?: HistoricoDaPessoa }) {
  const { rota } = useNavegacao();
  return <RotasDeCadastro raiz={cadastro.raiz(rota)} lista={<PessoasLista cadastro={cadastro} />} formulario={(p) => <PessoaFormulario cadastro={cadastro} historico={historico} {...p} />} />;
}
