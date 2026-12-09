/**
 * O catálogo dos relatórios do sistema: daqui saem os itens de menu e o cadastro de relatórios. Relatório novo é uma linha aqui
 * (e a tela dele em App.tsx). Os personalizados, quando existirem, entram como outro `tipo`, vindos do servidor.
 */
export interface Relatorio {
  /** Fim da rota: "relatorios/<chave>". */
  chave: string;
  nome: string;
  /** Módulo de que o relatório trata (filtro do cadastro de relatórios). */
  moduloId: "vendas" | "fichas" | "compras" | "estoque" | "financeiro";
  tipo: "padrao" | "personalizado";
}

export const RELATORIOS: Relatorio[] = [
  { chave: "vendas-por-produto", nome: "Vendas por produto", moduloId: "vendas", tipo: "padrao" },
  { chave: "resumo-de-vendas", nome: "Resumo de vendas", moduloId: "vendas", tipo: "padrao" },
  { chave: "posicao-do-estoque", nome: "Posição do estoque e produtos parados", moduloId: "estoque", tipo: "padrao" },
  { chave: "fichas-em-aberto", nome: "Fichas em aberto por revendedor", moduloId: "fichas", tipo: "padrao" },
  { chave: "compras-por-fornecedor", nome: "Compras por fornecedor", moduloId: "compras", tipo: "padrao" },
  { chave: "resultado-por-categoria", nome: "Resultado por categoria", moduloId: "financeiro", tipo: "padrao" },
];

/** A tela do relatório, no menu Relatórios. */
export const rotaDoRelatorio = (r: Relatorio) => `relatorios/${r.chave}`;
