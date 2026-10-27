export interface Modulo {
  id: string;
  rotulo: string;
  /** Módulos ainda não desenvolvidos aparecem no menu, desabilitados, com o motivo. */
  disponivel: boolean;
  /** Só aparece no ambiente de desenvolvimento (telas-modelo). */
  somenteDesenvolvimento?: boolean;
}

export const MODULOS: Modulo[] = [
  { id: "inicio", rotulo: "Início", disponivel: true },
  { id: "cadastros", rotulo: "Cadastros", disponivel: false },
  { id: "estoque", rotulo: "Estoque", disponivel: false },
  { id: "vendas", rotulo: "Vendas", disponivel: false },
  { id: "financeiro", rotulo: "Financeiro", disponivel: false },
  { id: "fichas", rotulo: "Fichas", disponivel: false },
  { id: "encomendas", rotulo: "Encomendas", disponivel: false },
  { id: "compras", rotulo: "Compras", disponivel: false },
  { id: "fiscal", rotulo: "Fiscal", disponivel: false },
  { id: "exemplo", rotulo: "Padrões (exemplo)", disponivel: true, somenteDesenvolvimento: true },
];

export function modulosVisiveis(desenvolvimento: boolean): Modulo[] {
  return MODULOS.filter((m) => desenvolvimento || !m.somenteDesenvolvimento);
}
