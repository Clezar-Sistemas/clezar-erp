import { CategoriasEmArvoreLista } from "@/app/categorias/CategoriasEmArvoreLista";
import type { ColunaGrid } from "@/shared/grid/logica";
import { alterarSituacaoDeCategoriaFinanceira, carregarCategoriasFinanceiras, type CategoriaFinanceiraResumo } from "./api";
import { CADASTRO_DE_CATEGORIAS_FINANCEIRAS } from "./cadastro";
import { NATUREZAS } from "./valores";

// Os `id` são os nomes que o servidor publica para filtrar (ver CategoriaFinanceiraService).
const COLUNAS: ColunaGrid<CategoriaFinanceiraResumo>[] = [
  { id: "natureza", titulo: "Natureza", celula: (c) => c.natureza, larguraPadrao: 140, agrupavel: true, filtro: { tipo: "selecao", opcoes: NATUREZAS, emPilulas: true, todos: "Todas" } },
];

/** A lista das categorias financeiras, em árvore (ver `CategoriasEmArvoreLista`), com a natureza de cada uma. */
export function CategoriasFinanceirasLista() {
  return (
    <CategoriasEmArvoreLista
      cadastro={CADASTRO_DE_CATEGORIAS_FINANCEIRAS}
      carregar={carregarCategoriasFinanceiras}
      alterarSituacao={alterarSituacaoDeCategoriaFinanceira}
      colunasExtras={COLUNAS}
    />
  );
}
