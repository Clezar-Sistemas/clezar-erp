import { useMemo } from "react";
import { useArvoreDeCategorias } from "@/app/categorias/useArvoreDeCategorias";
import type { OpcaoDeFiltro } from "@/shared/grid/logica";
import { obterArvoreDeCategorias } from "./api";
import { CADASTRO_DE_CATEGORIAS } from "./cadastro";

/**
 * As categorias ativas, na ordem da árvore e com o caminho completo ("Feminino › Adulto"), como opções de um filtro de lista.
 * Filtrar por uma categoria traz também os produtos das de baixo. Recarrega quando o cadastro de categorias muda em outra tela.
 */
export function useOpcoesDeCategoria(): OpcaoDeFiltro[] {
  const arvore = useArvoreDeCategorias(obterArvoreDeCategorias, CADASTRO_DE_CATEGORIAS.raiz);
  return useMemo(() => (arvore ?? []).filter((c) => c.ativo).map((c) => ({ valor: c.id, rotulo: c.caminho })), [arvore]);
}
