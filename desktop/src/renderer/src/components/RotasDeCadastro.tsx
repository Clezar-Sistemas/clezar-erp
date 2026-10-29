import type { ReactNode } from "react";
import { useNavegacao } from "@/lib/navegacao";

interface Props {
  /** Rota da tela, por exemplo "cadastros/clientes". */
  raiz: string;
  lista: ReactNode;
  /** O formulário do cadastro: sem `id` é o cadastro novo; com `id`, a consulta; com `editar`, a edição. */
  formulario: (rota: { id?: string; editar?: boolean }) => ReactNode;
}

/**
 * Liga a lista ao formulário de um cadastro, pela rota da aba:
 * `raiz` (lista) · `raiz/novo` · `raiz/{id}` (consulta, somente leitura) · `raiz/{id}/editar`.
 */
export function RotasDeCadastro({ raiz, lista, formulario }: Props) {
  const { rota } = useNavegacao();
  const [primeiro, segundo] = rota.slice(raiz.length).split("/").filter(Boolean);

  if (primeiro === undefined) return <>{lista}</>;
  return <div className="p-6">{primeiro === "novo" ? formulario({}) : formulario({ id: primeiro, editar: segundo === "editar" })}</div>;
}
