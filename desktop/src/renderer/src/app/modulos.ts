export interface ItemDeModulo {
  /** Rota completa, por exemplo "cadastros/clientes". */
  id: string;
  rotulo: string;
  /** Telas ainda não desenvolvidas aparecem na tela do módulo, esmaecidas, com o motivo. */
  disponivel: boolean;
  icone?: "mais" | "caixa" | "prancheta" | "documento" | "pessoas";
}

/** As quatro frentes de cada módulo, na ordem em que aparecem na tela do módulo. */
export const FRENTES = [
  { id: "cadastros", rotulo: "Cadastros" },
  { id: "operacoes", rotulo: "Operações" },
  { id: "registros", rotulo: "Registros e consultas" },
  { id: "relatorios", rotulo: "Relatórios" },
] as const;

export type IdDaFrente = (typeof FRENTES)[number]["id"];

export interface Modulo {
  id: string;
  rotulo: string;
  /** Telas do módulo, agrupadas nas quatro frentes. A tela do módulo (rota = id) lista todas. */
  frentes?: Partial<Record<IdDaFrente, ItemDeModulo[]>>;
  /** Módulo sem nenhuma tela pronta aparece no menu desabilitado, com o motivo. */
  disponivel: boolean;
  /** Só aparece no ambiente de desenvolvimento (telas-modelo). */
  somenteDesenvolvimento?: boolean;
}

const pronto = (modulo: Pick<Modulo, "frentes">) => Object.values(modulo.frentes ?? {}).some((itens) => itens.some((i) => i.disponivel));

function modulo(id: string, rotulo: string, frentes: Modulo["frentes"]): Modulo {
  return { id, rotulo, frentes, disponivel: pronto({ frentes }) };
}

export const MODULOS: Modulo[] = [
  { id: "inicio", rotulo: "Início", disponivel: true },
  modulo("vendas", "Vendas", {
    cadastros: [{ id: "cadastros/clientes", rotulo: "Clientes", disponivel: true, icone: "pessoas" }],
    operacoes: [
      { id: "vendas/nova", rotulo: "Nova venda", disponivel: false, icone: "mais" },
      { id: "vendas/faturar-encomendas", rotulo: "Faturar encomendas", disponivel: false, icone: "caixa" },
      { id: "vendas/faturar-fichas", rotulo: "Faturar fichas", disponivel: false, icone: "prancheta" },
    ],
    registros: [{ id: "vendas/consultar", rotulo: "Consultar vendas", disponivel: false, icone: "documento" }],
  }),
  modulo("encomendas", "Encomendas", {
    // A mesma tela de Vendas, aberta por aqui (a cor da aba é a do módulo).
    cadastros: [{ id: "encomendas/clientes", rotulo: "Clientes", disponivel: true, icone: "pessoas" }],
    operacoes: [{ id: "encomendas/nova", rotulo: "Nova encomenda", disponivel: false, icone: "mais" }],
    registros: [{ id: "encomendas/consultar", rotulo: "Consultar encomendas", disponivel: false, icone: "documento" }],
  }),
  modulo("fichas", "Fichas", {
    // Ficha é de revendedor, não de cliente.
    cadastros: [{ id: "fichas/revendedores", rotulo: "Revendedores", disponivel: true, icone: "pessoas" }],
    operacoes: [
      { id: "fichas/nova", rotulo: "Nova ficha", disponivel: false, icone: "mais" },
      { id: "fichas/acerto", rotulo: "Acerto de ficha", disponivel: false, icone: "prancheta" },
    ],
    registros: [{ id: "fichas/consultar", rotulo: "Consultar fichas", disponivel: false, icone: "documento" }],
  }),
  modulo("compras", "Compras", {
    cadastros: [{ id: "compras/fornecedores", rotulo: "Fornecedores", disponivel: true, icone: "pessoas" }],
    operacoes: [{ id: "compras/nova", rotulo: "Nova compra", disponivel: false, icone: "mais" }],
    registros: [{ id: "compras/consultar", rotulo: "Consultar compras", disponivel: false, icone: "documento" }],
  }),
  modulo("estoque", "Estoque", {
    cadastros: [
      { id: "estoque/produtos", rotulo: "Produtos", disponivel: false, icone: "caixa" },
      { id: "estoque/grades", rotulo: "Grades de tamanho", disponivel: false, icone: "caixa" },
    ],
    operacoes: [{ id: "estoque/ajuste", rotulo: "Ajuste de estoque", disponivel: false, icone: "prancheta" }],
    registros: [{ id: "estoque/movimentacoes", rotulo: "Movimentações", disponivel: false, icone: "documento" }],
  }),
  modulo("financeiro", "Financeiro", {
    cadastros: [
      { id: "financeiro/formas-de-pagamento", rotulo: "Formas de pagamento", disponivel: false },
      { id: "financeiro/taxas-de-cartao", rotulo: "Taxas de cartão", disponivel: false },
    ],
    registros: [
      { id: "financeiro/contas-a-receber", rotulo: "Contas a receber", disponivel: false, icone: "documento" },
      { id: "financeiro/contas-a-pagar", rotulo: "Contas a pagar", disponivel: false, icone: "documento" },
    ],
  }),
  modulo("fiscal", "Fiscal", {
    operacoes: [{ id: "fiscal/emitir", rotulo: "Emitir nota", disponivel: false, icone: "mais" }],
    registros: [{ id: "fiscal/notas", rotulo: "Notas emitidas", disponivel: false, icone: "documento" }],
  }),
  { id: "exemplo", rotulo: "Padrões (exemplo)", disponivel: true, somenteDesenvolvimento: true },
];

export function modulosVisiveis(desenvolvimento: boolean): Modulo[] {
  return MODULOS.filter((m) => desenvolvimento || !m.somenteDesenvolvimento);
}

function todosOsItens(m: Modulo): ItemDeModulo[] {
  return Object.values(m.frentes ?? {}).flat();
}

/** O módulo a que a rota pertence: a tela do próprio módulo ("vendas") ou uma das telas dele ("cadastros/clientes/novo"). */
export function moduloDaRota(rota: string): Modulo | undefined {
  return MODULOS.find((m) => rota === m.id || rota.startsWith(`${m.id}/`) || todosOsItens(m).some((i) => rota === i.id || rota.startsWith(`${i.id}/`)));
}

/** Rota de destino ao abrir um módulo: a tela do próprio módulo. */
export function rotaDoModulo(m: Modulo): string {
  return m.id;
}

export function moduloAtivo(m: Modulo, rota: string): boolean {
  return moduloDaRota(rota)?.id === m.id;
}

const RECURSOS: Record<string, { plural: string; cadastro: string }> = {
  "cadastros/clientes": { plural: "Clientes", cadastro: "Cadastro de cliente" },
  "encomendas/clientes": { plural: "Clientes", cadastro: "Cadastro de cliente" },
  "fichas/revendedores": { plural: "Revendedores", cadastro: "Cadastro de revendedor" },
  "compras/fornecedores": { plural: "Fornecedores", cadastro: "Cadastro de fornecedor" },
};

/** Título de aba para uma rota: "Vendas", "Clientes", "Cadastro de cliente". */
export function tituloDaRota(rota: string): string {
  const raiz = Object.keys(RECURSOS).find((r) => rota === r || rota.startsWith(`${r}/`));
  if (raiz) {
    const { plural, cadastro } = RECURSOS[raiz]!;
    // A lista tem o nome do cadastro; novo, consulta, edição e cópia dividem a aba "Cadastro de ...", sem o nome do registro.
    return rota === raiz ? plural : cadastro;
  }
  for (const m of MODULOS) {
    if (m.id === rota) return m.rotulo;
    const item = todosOsItens(m).find((i) => i.id === rota);
    if (item) return item.rotulo;
  }
  return rota;
}

/**
 * Telas que um módulo abre de outro: a mesma tela, com outra rota só para o módulo (e a cor) de quem abriu.
 * A chave é a rota do módulo "de fora", e o valor, a rota da tela de origem.
 */
const MESMA_TELA: Record<string, string> = {
  "encomendas/clientes": "cadastros/clientes",
};

/** A rota da tela de origem ("encomendas/clientes/c1" → "cadastros/clientes/c1"): duas rotas com a mesma canônica são a mesma tela. */
export function rotaCanonica(rota: string): string {
  for (const [alias, origem] of Object.entries(MESMA_TELA)) {
    if (rota === alias || rota.startsWith(`${alias}/`)) return origem + rota.slice(alias.length);
  }
  return rota;
}

/**
 * O tipo de tela de uma rota: o que decide se duas telas disputam a mesma aba. Só pode haver uma aba de cada tipo.
 * Todas as telas de um registro de um cadastro (novo, consulta e edição, de qualquer registro) são do mesmo tipo
 * ("cadastros/clientes#registro"); qualquer outra rota é um tipo só dela (a lista, a tela do módulo, uma consulta...).
 */
export function tipoDaRota(rota: string): string {
  const canonica = rotaCanonica(rota);
  for (const modulo of MODULOS) {
    for (const item of todosOsItens(modulo)) {
      if (canonica.startsWith(`${item.id}/`)) return `${item.id}#registro`;
    }
  }
  return canonica;
}
