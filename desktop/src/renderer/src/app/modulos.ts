import { RELATORIOS, rotaDoRelatorio } from "./relatorios";

export interface ItemDeModulo {
  /** Rota completa, por exemplo "cadastros/clientes". */
  id: string;
  rotulo: string;
  /** Telas ainda não desenvolvidas aparecem na tela do módulo, esmaecidas, com o motivo. */
  disponivel: boolean;
  /** Em vez de abrir uma aba, abre um diálogo sobre a tela atual (ex.: parametrizar um módulo). */
  dialogo?: boolean;
  icone?: "mais" | "caixa" | "prancheta" | "documento" | "pessoas" | "grade" | "categoria" | "marca" | "colecao" | "composicao" | "selo" | "produto" | "banco" | "cartao" | "receber" | "pagar" | "carteira" | "extrato" | "conciliacao" | "fluxo" | "agenda";
}

/** As frentes de um módulo, na ordem padrão da tela. Relatórios é só do menu Relatórios. */
export const FRENTES = [
  { id: "registros", rotulo: "Registros e consultas" },
  { id: "operacoes", rotulo: "Operações" },
  { id: "cadastros", rotulo: "Cadastros" },
  { id: "relatorios", rotulo: "Relatórios" },
] as const;

export type IdDaFrente = (typeof FRENTES)[number]["id"];

export interface Modulo {
  id: string;
  rotulo: string;
  /** Telas do módulo, agrupadas por frente. A tela do módulo (rota = id) lista todas. */
  frentes?: Partial<Record<IdDaFrente, ItemDeModulo[]>>;
  /** Falso deixa o módulo no menu desabilitado, com o motivo. */
  disponivel: boolean;
  /** Só aparece no ambiente de desenvolvimento (telas-modelo). */
  somenteDesenvolvimento?: boolean;
  /** Módulo da administração da plataforma: só o administrador o vê, e ele não vê nenhum outro. */
  somenteAdministrador?: boolean;
  /** Abre por outro caminho (a engrenagem no pé da barra lateral, um botão do topo), não pela lista de módulos. */
  foraDoMenu?: boolean;
}

/** Todo módulo abre, mesmo sem nenhuma tela dentro: a tela do módulo mostra só o que existe. */
function modulo(id: string, rotulo: string, frentes: Modulo["frentes"]): Modulo {
  return { id, rotulo, frentes, disponivel: true };
}

export const MODULOS: Modulo[] = [
  { id: "inicio", rotulo: "Início", disponivel: true },
  modulo("vendas", "Vendas", {
    cadastros: [
      { id: "cadastros/clientes", rotulo: "Clientes", disponivel: true, icone: "pessoas" },
    ],
    operacoes: [{ id: "vendas/vendas/nova", rotulo: "Nova venda", disponivel: true, icone: "mais" }],
    registros: [{ id: "vendas/vendas", rotulo: "Vendas", disponivel: true, icone: "documento" }],
  }),
  modulo("encomendas", "Encomendas", {
    // A mesma tela de Vendas, aberta por aqui (a cor da aba é a do módulo).
    cadastros: [{ id: "encomendas/clientes", rotulo: "Clientes", disponivel: true, icone: "pessoas" }],
    operacoes: [{ id: "encomendas/encomendas/nova", rotulo: "Nova encomenda", disponivel: true, icone: "mais" }],
    registros: [{ id: "encomendas/encomendas", rotulo: "Encomendas", disponivel: true, icone: "documento" }],
  }),
  modulo("fichas", "Fichas", {
    // Ficha é de revendedor, não de cliente.
    cadastros: [{ id: "fichas/revendedores", rotulo: "Revendedores", disponivel: true, icone: "pessoas" }],
    operacoes: [{ id: "fichas/fichas/nova", rotulo: "Nova ficha", disponivel: true, icone: "mais" }],
    registros: [{ id: "fichas/fichas", rotulo: "Fichas", disponivel: true, icone: "documento" }],
  }),
  modulo("compras", "Compras", {
    cadastros: [
      { id: "compras/fornecedores", rotulo: "Fornecedores", disponivel: true, icone: "pessoas" },
      { id: "compras/condicoes-de-pagamento", rotulo: "Condições de pagamento", disponivel: true, icone: "prancheta" },
    ],
    operacoes: [{ id: "compras/compras/nova", rotulo: "Nova compra", disponivel: true, icone: "mais" }],
    registros: [{ id: "compras/compras", rotulo: "Compras", disponivel: true, icone: "documento" }],
  }),
  modulo("estoque", "Estoque", {
    cadastros: [
      // Produto é o cadastro principal do estoque: vem primeiro, os de apoio seguem em ordem alfabética.
      { id: "estoque/produtos", rotulo: "Produtos", disponivel: true, icone: "produto" },
      { id: "estoque/categorias", rotulo: "Categorias", disponivel: true, icone: "categoria" },
      { id: "estoque/colecoes", rotulo: "Coleções", disponivel: true, icone: "colecao" },
      { id: "estoque/composicoes", rotulo: "Composições", disponivel: true, icone: "composicao" },
      { id: "estoque/selos", rotulo: "Selos", disponivel: true, icone: "selo" },
      { id: "estoque/grades", rotulo: "Grades", disponivel: true, icone: "grade" },
      { id: "estoque/marcas", rotulo: "Marcas", disponivel: true, icone: "marca" },
    ],
    operacoes: [
      { id: "estoque/editar-produtos-em-lote", rotulo: "Editar produtos em lote", disponivel: true, icone: "produto" },
      { id: "estoque/gerar-catalogo", rotulo: "Gerar catálogo", disponivel: true, icone: "documento" },
      { id: "estoque/importar-produtos", rotulo: "Importar produtos", disponivel: true, icone: "documento" },
      { id: "estoque/carga-inicial", rotulo: "Carga inicial", disponivel: true, icone: "documento" },
    ],
    registros: [
      { id: "estoque/saldos", rotulo: "Saldo de estoque", disponivel: true, icone: "caixa" },
      { id: "estoque/movimentacoes", rotulo: "Movimentações de estoque", disponivel: true, icone: "documento" },
      { id: "estoque/inventario", rotulo: "Inventário", disponivel: true, icone: "caixa" },
    ],
  }),
  modulo("financeiro", "Financeiro", {
    cadastros: [
      { id: "financeiro/categorias", rotulo: "Categorias", disponivel: true, icone: "categoria" },
      { id: "financeiro/contas", rotulo: "Contas bancárias", disponivel: true, icone: "banco" },
      { id: "financeiro/meios-de-pagamento", rotulo: "Meios de pagamento", disponivel: true, icone: "cartao" },
      { id: "financeiro/operadoras", rotulo: "Operadoras", disponivel: true, icone: "banco" },
      { id: "financeiro/contas-recorrentes", rotulo: "Contas recorrentes", disponivel: true, icone: "agenda" },
    ],
    operacoes: [
      { id: "financeiro/contas-a-receber/novo", rotulo: "Novo contas a receber", disponivel: true, icone: "mais" },
      { id: "financeiro/contas-a-pagar/novo", rotulo: "Novo contas a pagar", disponivel: true, icone: "mais" },
      { id: "financeiro/gerar-contas-recorrentes", rotulo: "Gerar contas recorrentes", disponivel: true, icone: "agenda" },
    ],
    registros: [
      { id: "financeiro/contas-a-receber", rotulo: "Contas a receber", disponivel: true, icone: "receber" },
      { id: "financeiro/contas-a-pagar", rotulo: "Contas a pagar", disponivel: true, icone: "pagar" },
      { id: "financeiro/saldos", rotulo: "Saldo das contas", disponivel: true, icone: "carteira" },
      { id: "financeiro/extrato", rotulo: "Extrato das contas", disponivel: true, icone: "extrato" },
      { id: "financeiro/conciliacao", rotulo: "Conciliação bancária", disponivel: true, icone: "conciliacao" },
      { id: "financeiro/fluxo-de-caixa", rotulo: "Fluxo de caixa", disponivel: true, icone: "fluxo" },
      { id: "financeiro/agenda-do-cartao", rotulo: "Agenda do cartão", disponivel: true, icone: "agenda" },
    ],
  }),
  modulo("fiscal", "Fiscal", {}),
  // Os relatórios do sistema ficam todos aqui (não nos menus dos módulos), com o cadastro deles.
  modulo("relatorios", "Relatórios", {
    cadastros: [{ id: "relatorios/cadastro", rotulo: "Cadastro de relatórios", disponivel: true, icone: "documento" }],
    relatorios: RELATORIOS.map((r) => ({ id: rotaDoRelatorio(r), rotulo: r.nome, disponivel: true, icone: "fluxo" })),
  }),
  // A caixa de entrada (ADR 0019). Abre pelo botão do topo.
  { id: "whatsapp", rotulo: "WhatsApp", disponivel: true, foraDoMenu: true },
  // As configurações são da empresa; cada módulo contribui com a sua. Abre pela engrenagem no pé da barra lateral.
  {
    ...modulo("empresa", "Configurações da empresa", {
      // Uma operação por módulo; as que ainda não têm parâmetros aparecem esmaecidas.
      operacoes: [
        { id: "vendas/configuracao", rotulo: "Parametrizar vendas", disponivel: true, dialogo: true, icone: "prancheta" },
        { id: "encomendas/configuracao", rotulo: "Parametrizar encomendas", disponivel: true, dialogo: true, icone: "prancheta" },
        { id: "whatsapp/numeros", rotulo: "Números de WhatsApp", disponivel: true, dialogo: true, icone: "prancheta" },
        { id: "empresa/parametros-de-compras", rotulo: "Parametrizar compras", disponivel: false, icone: "prancheta" },
        { id: "empresa/parametros-de-estoque", rotulo: "Parametrizar estoque", disponivel: false, icone: "prancheta" },
        { id: "empresa/parametros-do-financeiro", rotulo: "Parametrizar financeiro", disponivel: false, icone: "prancheta" },
      ],
      registros: [{ id: "empresa/auditoria", rotulo: "Auditoria", disponivel: true, icone: "documento" }],
      cadastros: [
        { id: "empresa/empresas", rotulo: "Cadastro de empresa", disponivel: true, icone: "caixa" },
        { id: "empresa/espelhos-de-impressao", rotulo: "Espelhos de impressão", disponivel: true, icone: "documento" },
        { id: "empresa/modelos-de-catalogo", rotulo: "Modelos de catálogo", disponivel: true, icone: "documento" },
      ],
    }),
    foraDoMenu: true,
  },
  // Telas-modelo de desenvolvimento: fora do menu (o ícone de quatro quadrados aparecia para todo mundo e abria "não desenvolvido").
  { id: "exemplo", rotulo: "Padrões (exemplo)", disponivel: true, somenteDesenvolvimento: true, foraDoMenu: true },
  {
    ...modulo("administracao", "Administração", {
      cadastros: [
        { id: "administracao/empresas", rotulo: "Empresas", disponivel: true, icone: "caixa" },
        { id: "administracao/usuarios", rotulo: "Usuários", disponivel: true, icone: "pessoas" },
        { id: "administracao/integracoes", rotulo: "Integrações", disponivel: true, icone: "prancheta" },
      ],
      operacoes: [{ id: "administracao/jobs", rotulo: "Jobs", disponivel: true, icone: "documento" }],
    }),
    somenteAdministrador: true,
  },
];

/** O administrador usa só a administração; os demais usuários, só o sistema. */
export function modulosVisiveis(desenvolvimento: boolean, administrador = false): Modulo[] {
  return MODULOS.filter((m) => (administrador ? m.somenteAdministrador : !m.somenteAdministrador && !m.foraDoMenu && (desenvolvimento || !m.somenteDesenvolvimento)));
}

/** Rota em que a navegação começa: o Início do sistema, ou a Administração para o administrador. */
export function rotaInicial(administrador: boolean): string {
  return administrador ? "administracao" : "inicio";
}

function todosOsItens(m: Modulo): ItemDeModulo[] {
  return Object.values(m.frentes ?? {}).flat();
}

/**
 * Uma operação "nova" pode abrir já com a pessoa escolhida ("vendas/vendas/nova/{id}"): é a mesma tela, na mesma aba, da rota sem o id.
 */
function semContato(rota: string): string {
  return rota.replace(/(\/nova)\/[^/]+$/, "$1");
}

/** O id que acompanha a rota de uma operação "nova", se houver. */
export function pessoaDaRota(rota: string, operacao: string): string | undefined {
  return rota.startsWith(`${operacao}/`) ? rota.slice(operacao.length + 1) : undefined;
}

/** O módulo a que a rota pertence: a tela do próprio módulo ("vendas") ou uma das telas dele ("cadastros/clientes/novo"). */
export function moduloDaRota(rota: string): Modulo | undefined {
  return MODULOS.find((m) => rota === m.id || rota.startsWith(`${m.id}/`) || todosOsItens(m).some((i) => rota === i.id || rota.startsWith(`${i.id}/`)));
}

/** A rota é a tela de um módulo (a de Vendas, a das Configurações da empresa...)? Essas telas são menu, não um desvio: não têm "Voltar". */
export function ehTelaDeModulo(rota: string): boolean {
  return MODULOS.some((m) => m.id === rota);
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
  "estoque/grades": { plural: "Grades", cadastro: "Cadastro de grade" },
  "estoque/produtos": { plural: "Produtos", cadastro: "Cadastro de produto" },
  "estoque/categorias": { plural: "Categorias", cadastro: "Cadastro de categoria" },
  "estoque/marcas": { plural: "Marcas", cadastro: "Cadastro de marca" },
  "estoque/colecoes": { plural: "Coleções", cadastro: "Cadastro de coleção" },
  "estoque/composicoes": { plural: "Composições", cadastro: "Cadastro de composição" },
  "estoque/selos": { plural: "Selos", cadastro: "Cadastro de selo" },
  "financeiro/categorias": { plural: "Categorias", cadastro: "Cadastro de categoria" },
  "financeiro/contas": { plural: "Contas bancárias", cadastro: "Cadastro de conta bancária" },
  "compras/condicoes-de-pagamento": { plural: "Condições de pagamento", cadastro: "Cadastro de condição de pagamento" },
  "financeiro/meios-de-pagamento": { plural: "Meios de pagamento", cadastro: "Cadastro de meio de pagamento" },
  "financeiro/operadoras": { plural: "Operadoras", cadastro: "Cadastro de operadora" },
  "financeiro/contas-recorrentes": { plural: "Contas recorrentes", cadastro: "Cadastro de conta recorrente" },
  "administracao/empresas": { plural: "Empresas", cadastro: "Cadastro de empresa" },
  "administracao/usuarios": { plural: "Usuários", cadastro: "Cadastro de usuário" },
  "administracao/integracoes": { plural: "Integrações", cadastro: "Configuração de integração" },
  "administracao/jobs": { plural: "Jobs", cadastro: "Jobs" },
  "empresa/auditoria": { plural: "Auditoria", cadastro: "Auditoria" },
  "empresa/empresas": { plural: "Minhas empresas", cadastro: "Cadastro de empresa" },
  "empresa/espelhos-de-impressao": { plural: "Espelhos de impressão", cadastro: "Espelho de impressão" },
  "empresa/modelos-de-catalogo": { plural: "Modelos de catálogo", cadastro: "Modelo de catálogo" },
};

/** "financeiro/contas-a-receber/venda/{id}/{referencia}": as contas a receber de uma venda só. */
export const ROTA_DOS_TITULOS_DA_VENDA = "financeiro/contas-a-receber/venda";

/** A venda de uma rota de títulos; nulo para as outras rotas. */
export function vendaDaRota(rota: string): { id: string; referencia: string } | null {
  if (!rota.startsWith(`${ROTA_DOS_TITULOS_DA_VENDA}/`)) return null;
  const [id, referencia] = rota.slice(ROTA_DOS_TITULOS_DA_VENDA.length + 1).split("/");
  return id ? { id, referencia: referencia ?? "venda" } : null;
}

function tituloDosTitulosDaVenda(rota: string): string | null {
  const venda = vendaDaRota(rota);
  return venda && `Títulos da ${venda.referencia}`;
}

/** Título de aba para uma rota: "Vendas", "Clientes", "Cadastro de cliente". */
export function tituloDaRota(rota: string): string {
  const daVenda = tituloDosTitulosDaVenda(rota);
  if (daVenda) return daVenda;
  const base = semContato(rota);
  if (base !== rota) return tituloDaRota(base);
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
  // Os títulos de uma venda têm a própria aba: não disputam a do lançamento novo.
  if (rota.startsWith(`${ROTA_DOS_TITULOS_DA_VENDA}/`)) return ROTA_DOS_TITULOS_DA_VENDA;
  const base = semContato(rota);
  if (base !== rota) return tipoDaRota(base);
  const canonica = rotaCanonica(rota);
  for (const modulo of MODULOS) {
    for (const item of todosOsItens(modulo)) {
      if (canonica.startsWith(`${item.id}/`)) return `${item.id}#registro`;
    }
  }
  return canonica;
}
