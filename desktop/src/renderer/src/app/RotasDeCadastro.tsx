import type { ReactNode } from "react";
import { useNavegacao } from "@/app/navegacao";

interface Props {
  /** Rota da tela, por exemplo "cadastros/clientes". */
  raiz: string;
  lista: ReactNode;
  /**
   * O formulário do cadastro: sem `id` é o cadastro novo; com `id`, a consulta; com `editar`, a edição; com `duplicar`, um
   * cadastro novo a partir dele. `de` é o cadastro novo que parte de outro registro (ex.: uma subcategoria dentro da categoria `de`);
   * quem não usa isso ignora.
   */
  formulario: (rota: { id?: string; editar?: boolean; duplicar?: boolean; de?: string }) => ReactNode;
}

/**
 * Liga a lista ao formulário de um cadastro, pela rota da aba:
 * `raiz` (lista) · `raiz/novo` · `raiz/novo/{id}` (novo a partir do registro {id}) · `raiz/{id}` (consulta, somente leitura) · `raiz/{id}/editar` · `raiz/{id}/duplicar`.
 */
export function RotasDeCadastro({ raiz, lista, formulario }: Props) {
  const { rota } = useNavegacao();
  const [primeiro, segundo] = rota.slice(raiz.length).split("/").filter(Boolean);

  if (primeiro === undefined) return <>{lista}</>;
  return <>{primeiro === "novo" ? formulario({ de: segundo }) : formulario({ id: primeiro, editar: segundo === "editar", duplicar: segundo === "duplicar" })}</>;
}
