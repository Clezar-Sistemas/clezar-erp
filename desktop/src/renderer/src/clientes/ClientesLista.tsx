import { PessoasLista } from "@/pessoas/PessoasLista";
import { CADASTRO_DE_CLIENTES } from "./cadastro";

export function ClientesLista() {
  return <PessoasLista cadastro={CADASTRO_DE_CLIENTES} />;
}
