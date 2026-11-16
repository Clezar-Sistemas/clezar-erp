import { CategoriasEmArvoreLista } from "@/app/categorias/CategoriasEmArvoreLista";
import { alterarSituacaoDaCategoria, carregarCategorias } from "./api";
import { CADASTRO_DE_CATEGORIAS } from "./cadastro";

/** A lista das categorias de produto, em árvore (ver `CategoriasEmArvoreLista`). */
export function CategoriasLista() {
  return <CategoriasEmArvoreLista cadastro={CADASTRO_DE_CATEGORIAS} carregar={carregarCategorias} alterarSituacao={alterarSituacaoDaCategoria} />;
}
