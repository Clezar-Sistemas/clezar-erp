import { RotasDeCadastro } from "@/components/RotasDeCadastro";
import { ClienteFormulario } from "./ClienteFormulario";
import { useNavegacao } from "@/lib/navegacao";
import { ClientesLista } from "./ClientesLista";
import { raizDosClientes } from "./raiz";

/** {cadastros|encomendas}/clientes · /novo · /{id} (consulta) · /{id}/editar · /{id}/duplicar */
export function ClientesRotas() {
  const { rota } = useNavegacao();
  return <RotasDeCadastro raiz={raizDosClientes(rota)} lista={<ClientesLista />} formulario={(p) => <ClienteFormulario {...p} />} />;
}
