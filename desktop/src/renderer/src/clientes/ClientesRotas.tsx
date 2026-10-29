import { RotasDeCadastro } from "@/components/RotasDeCadastro";
import { ClienteFormulario } from "./ClienteFormulario";
import { ClientesLista } from "./ClientesLista";

/** cadastros/clientes · /novo · /{id} (consulta) · /{id}/editar */
export function ClientesRotas() {
  return <RotasDeCadastro raiz="cadastros/clientes" lista={<ClientesLista />} formulario={(p) => <ClienteFormulario {...p} />} />;
}
