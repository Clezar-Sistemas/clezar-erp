import type { ReactNode } from "react";
import { useNavegacao } from "@/lib/navegacao";

interface Props {
  /** Rota da tela, por exemplo "cadastros/clientes". */
  raiz: string;
  lista: ReactNode;
  /** O formulário do cadastro: sem `id` é o cadastro novo; com `id`, a consulta; com `editar`, a edição; com `duplicar`, um cadastro novo a partir dele. */
  formulario: (rota: { id?: string; editar?: boolean; duplicar?: boolean }) => ReactNode;
}

/**
 * Liga a lista ao formulário de um cadastro, pela rota da aba:
 * `raiz` (lista) · `raiz/novo` · `raiz/{id}` (consulta, somente leitura) · `raiz/{id}/editar` · `raiz/{id}/duplicar`.
 */
export function RotasDeCadastro({ raiz, lista, formulario }: Props) {
  const { rota } = useNavegacao();
  const [primeiro, segundo] = rota.slice(raiz.length).split("/").filter(Boolean);

  if (primeiro === undefined) return <>{lista}</>;
  return <>{primeiro === "novo" ? formulario({}) : formulario({ id: primeiro, editar: segundo === "editar", duplicar: segundo === "duplicar" })}</>;
}
