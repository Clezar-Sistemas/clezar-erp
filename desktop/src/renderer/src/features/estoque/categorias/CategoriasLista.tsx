import type { ColunaGrid } from "@/shared/grid/logica";
import { ListaDeCadastro } from "@/features/estoque/ListaDeCadastro";
import { alterarSituacaoDaCategoria, carregarCategorias, type CategoriaResumo } from "./api";
import { CADASTRO_DE_CATEGORIAS } from "./cadastro";

const SIM_NAO = [{ valor: "true", rotulo: "Sim" }, { valor: "false", rotulo: "Não" }];

// Os `id` são os nomes que o servidor publica para ordenar e filtrar (ver CategoriaService). Sem ordem pedida, a lista vem
// na ordem da árvore: cada categoria seguida das suas subcategorias.
const COLUNAS: ColunaGrid<CategoriaResumo>[] = [
  { id: "caminho", titulo: "Categoria", celula: (c) => c.caminho, larguraPadrao: 420, ordenavel: true, filtro: { tipo: "texto" } },
  { id: "ativo", titulo: "Ativo", celula: (c) => (c.ativo ? "Sim" : "Não"), ordenavel: true, agrupavel: true, filtro: { tipo: "selecao", opcoes: SIM_NAO } },
];

export function CategoriasLista() {
  return <ListaDeCadastro textos={CADASTRO_DE_CATEGORIAS} raiz={CADASTRO_DE_CATEGORIAS.raiz} colunas={COLUNAS} carregar={carregarCategorias} alterarSituacao={alterarSituacaoDaCategoria} />;
}
