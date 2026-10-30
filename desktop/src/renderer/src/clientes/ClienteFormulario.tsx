import { PessoaFormulario } from "@/pessoas/PessoaFormulario";
import { CADASTRO_DE_CLIENTES } from "./cadastro";

/** Cadastro, consulta (somente leitura) e edição de cliente. */
export function ClienteFormulario(props: { id?: string; editar?: boolean; duplicar?: boolean }) {
  return <PessoaFormulario cadastro={CADASTRO_DE_CLIENTES} {...props} />;
}
