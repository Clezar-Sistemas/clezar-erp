import { useNavegacao } from "@/lib/navegacao";
import { ClienteFormulario } from "./ClienteFormulario";
import { ClientesLista } from "./ClientesLista";

const RAIZ = "cadastros/clientes";

/** cadastros/clientes · /novo · /{id} (consulta) · /{id}/editar */
export function ClientesRotas() {
  const { rota } = useNavegacao();
  const resto = rota.slice(RAIZ.length).split("/").filter(Boolean);

  if (resto.length === 0) return <ClientesLista />;
  if (resto[0] === "novo") return (
      <div className="p-6">
        <ClienteFormulario />
      </div>
    );
  return (
    <div className="p-6">
      <ClienteFormulario id={resto[0]} editar={resto[1] === "editar"} />
    </div>
  );
}
