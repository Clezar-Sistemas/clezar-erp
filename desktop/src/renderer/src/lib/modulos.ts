export interface ItemDeModulo {
  /** Rota completa, por exemplo "cadastros/clientes". */
  id: string;
  rotulo: string;
  disponivel: boolean;
}

export interface Modulo {
  id: string;
  rotulo: string;
  /** Telas do módulo. Abrir o módulo leva à primeira tela disponível. */
  itens?: ItemDeModulo[];
  /** Módulos ainda não desenvolvidos aparecem no menu, desabilitados, com o motivo. */
  disponivel: boolean;
  /** Só aparece no ambiente de desenvolvimento (telas-modelo). */
  somenteDesenvolvimento?: boolean;
}

export const MODULOS: Modulo[] = [
  { id: "inicio", rotulo: "Início", disponivel: true },
  {
    id: "cadastros",
    rotulo: "Cadastros",
    disponivel: true,
    itens: [
      { id: "cadastros/clientes", rotulo: "Clientes", disponivel: true },
      { id: "cadastros/fornecedores", rotulo: "Fornecedores", disponivel: false },
      { id: "cadastros/produtos", rotulo: "Produtos", disponivel: false },
      { id: "cadastros/formas-de-pagamento", rotulo: "Formas de pagamento", disponivel: false },
    ],
  },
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

/** Rota de destino ao abrir um módulo: a primeira tela disponível dele, ou o próprio módulo. */
export function rotaDoModulo(modulo: Modulo): string {
  return modulo.itens?.find((i) => i.disponivel)?.id ?? modulo.id;
}

/** O módulo está ativo quando a rota é a dele ou uma tela dentro dele ("cadastros/clientes/novo"). */
export function moduloAtivo(modulo: Modulo, rota: string): boolean {
  return rota === modulo.id || rota.startsWith(`${modulo.id}/`);
}

const RECURSOS: Record<string, { plural: string; singular: string }> = {
  "cadastros/clientes": { plural: "Clientes", singular: "cliente" },
};

/** Título de aba para uma rota: "Clientes", "Novo cliente", "Cliente", "Editar cliente". */
export function tituloDaRota(rota: string): string {
  const raiz = Object.keys(RECURSOS).find((r) => rota === r || rota.startsWith(`${r}/`));
  if (raiz) {
    const { plural, singular } = RECURSOS[raiz]!;
    const resto = rota.slice(raiz.length).split("/").filter(Boolean);
    if (resto.length === 0) return plural;
    if (resto[0] === "novo") return `Novo ${singular}`;
    return resto[1] === "editar" ? `Editar ${singular}` : singular[0]!.toUpperCase() + singular.slice(1);
  }
  for (const modulo of MODULOS) {
    if (modulo.id === rota) return modulo.rotulo;
    const item = modulo.itens?.find((i) => i.id === rota);
    if (item) return item.rotulo;
  }
  return rota;
}
