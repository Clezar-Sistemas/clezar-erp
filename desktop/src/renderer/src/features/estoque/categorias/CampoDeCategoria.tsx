import type { Control, FieldValues, Path } from "react-hook-form";
import { SeletorDeCategoria } from "@/app/categorias/SeletorDeCategoria";
import { useArvoreDeCategorias } from "@/app/categorias/useArvoreDeCategorias";
import { obterArvoreDeCategorias } from "./api";
import { CADASTRO_DE_CATEGORIAS } from "./cadastro";

interface Props<T extends FieldValues> {
  controle: Control<T>;
  nome: Path<T>;
  rotulo: string;
  /** O texto da escolha "nenhuma" ("Nenhuma (categoria principal)"). */
  vazio: string;
  ajuda?: string;
  /** A categoria que está sendo editada: ela e as de baixo ficam de fora, para não fazer ciclo. Sem ela, todas as ativas valem. */
  editando?: string | null;
}

/**
 * Seletor das categorias de produto, em árvore (ver `SeletorDeCategoria`). Serve ao "Dentro de" da própria categoria e à categoria
 * de um produto.
 */
export function CampoDeCategoria<T extends FieldValues>(props: Props<T>) {
  const arvore = useArvoreDeCategorias(obterArvoreDeCategorias, CADASTRO_DE_CATEGORIAS.raiz);
  return <SeletorDeCategoria {...props} arvore={arvore} />;
}
