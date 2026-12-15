/**
 * Todos os atalhos de teclado do app, com o que cada um faz e a combinação padrão. A pessoa pode trocar qualquer combinação
 * (o servidor guarda as trocas dela, separadas para Mac e Windows); quem não trocou usa o padrão daqui.
 *
 * Combinação: modificadores e uma tecla, ligados por "+": "mod+s". `mod` é Cmd no Mac e Ctrl no Windows; `ctrl` é sempre a
 * tecla Ctrl. As teclas que o formato não aceita têm nome: `mais` (+), `barra` (/), `espaco`. O mesmo formato vale no servidor.
 */
export type GrupoDeAtalho = "Geral" | "Módulos" | "Cadastros e lançamentos" | "Listas e módulos" | "Abas";

export interface DefinicaoDeAtalho {
  descricao: string;
  grupo: GrupoDeAtalho;
  padrao: string;
  /** Padrão só do Mac, quando a convenção dele é outra. */
  padraoNoMac?: string;
  /** Vale com o cursor dentro de um campo de texto? Combinações com modificador valem; as de tecla solta (como "+") não, para não atrapalhar quem digita. */
  emCampos: boolean;
}

export const CATALOGO = {
  busca: { descricao: "Pesquisar módulos e operações", grupo: "Geral", padrao: "mod+k", emCampos: true },
  atalhos: { descricao: "Ver e trocar os atalhos", grupo: "Geral", padrao: "mod+barra", emCampos: true },
  // Os módulos da barra lateral, de cima para baixo: o 1 é o Início.
  "modulo.1": { descricao: "1º módulo da barra lateral (Início)", grupo: "Módulos", padrao: "mod+1", emCampos: true },
  "modulo.2": { descricao: "2º módulo da barra lateral", grupo: "Módulos", padrao: "mod+2", emCampos: true },
  "modulo.3": { descricao: "3º módulo da barra lateral", grupo: "Módulos", padrao: "mod+3", emCampos: true },
  "modulo.4": { descricao: "4º módulo da barra lateral", grupo: "Módulos", padrao: "mod+4", emCampos: true },
  "modulo.5": { descricao: "5º módulo da barra lateral", grupo: "Módulos", padrao: "mod+5", emCampos: true },
  "modulo.6": { descricao: "6º módulo da barra lateral", grupo: "Módulos", padrao: "mod+6", emCampos: true },
  "modulo.7": { descricao: "7º módulo da barra lateral", grupo: "Módulos", padrao: "mod+7", emCampos: true },
  "modulo.8": { descricao: "8º módulo da barra lateral", grupo: "Módulos", padrao: "mod+8", emCampos: true },
  "modulo.9": { descricao: "9º módulo da barra lateral", grupo: "Módulos", padrao: "mod+9", emCampos: true },
  salvar: { descricao: "Salvar ou registrar", grupo: "Cadastros e lançamentos", padrao: "mod+s", emCampos: true },
  voltar: { descricao: "Voltar para a tela anterior", grupo: "Cadastros e lançamentos", padrao: "escape", emCampos: true },
  novo: { descricao: "Novo registro (na lista) ou novo produto (na venda, ficha e encomenda); no campo de cliente, novo cliente", grupo: "Cadastros e lançamentos", padrao: "mais", emCampos: false },
  imprimir: { descricao: "Imprimir o que está na tela", grupo: "Cadastros e lançamentos", padrao: "mod+p", emCampos: true },
  "lista.proxima": { descricao: "Descer: linha da lista ou opção da tela do módulo", grupo: "Listas e módulos", padrao: "arrowdown", emCampos: false },
  "lista.anterior": { descricao: "Subir: linha da lista ou opção da tela do módulo", grupo: "Listas e módulos", padrao: "arrowup", emCampos: false },
  "lista.esquerda": { descricao: "Ir para a esquerda nas opções da tela do módulo", grupo: "Listas e módulos", padrao: "arrowleft", emCampos: false },
  "lista.direita": { descricao: "Ir para a direita nas opções da tela do módulo", grupo: "Listas e módulos", padrao: "arrowright", emCampos: false },
  "lista.abrir": { descricao: "Abrir o registro da linha", grupo: "Listas e módulos", padrao: "enter", emCampos: false },
  "lista.acoes": { descricao: "Abrir as ações da linha", grupo: "Listas e módulos", padrao: "shift+enter", emCampos: false },
  "lista.buscar": { descricao: "Ir para a busca da lista", grupo: "Listas e módulos", padrao: "barra", emCampos: false },
  "lista.atualizar": { descricao: "Atualizar a lista", grupo: "Listas e módulos", padrao: "f5", emCampos: true },
  "aba.proxima": { descricao: "Próxima aba", grupo: "Abas", padrao: "ctrl+tab", emCampos: true },
  "aba.anterior": { descricao: "Aba anterior", grupo: "Abas", padrao: "ctrl+shift+tab", emCampos: true },
  "aba.fechar": { descricao: "Fechar a aba", grupo: "Abas", padrao: "mod+w", emCampos: true },
} as const satisfies Record<string, DefinicaoDeAtalho>;

export type IdDeAtalho = keyof typeof CATALOGO;

export const IDS_DE_ATALHO = Object.keys(CATALOGO) as IdDeAtalho[];

export const GRUPOS_DE_ATALHO: GrupoDeAtalho[] = ["Geral", "Módulos", "Cadastros e lançamentos", "Listas e módulos", "Abas"];

/** Os atalhos de módulo, na ordem da barra lateral. */
export const ATALHOS_DE_MODULO = ["modulo.1", "modulo.2", "modulo.3", "modulo.4", "modulo.5", "modulo.6", "modulo.7", "modulo.8", "modulo.9"] as const satisfies IdDeAtalho[];

export function definicaoDe(id: IdDeAtalho): DefinicaoDeAtalho {
  return CATALOGO[id];
}

export function padraoDe(id: IdDeAtalho, mac: boolean): string {
  const definicao: DefinicaoDeAtalho = CATALOGO[id];
  return (mac && definicao.padraoNoMac) || definicao.padrao;
}
