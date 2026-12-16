import type { components } from "./api/schema";

export type SessaoAutenticada = components["schemas"]["SessaoAutenticada"];
export type EmpresaResumo = components["schemas"]["EmpresaResumo"];

export interface EstadoSessao {
  servidor: string | null;
  autenticado: boolean;
  usuarioNome: string;
  usuarioLogin: string;
  /** Endereço da foto de quem está logado; sem foto, nulo. */
  usuarioFotoUrl?: string | null;
  deveTrocarSenha: boolean;
  /** Administrador da plataforma: usa só a administração (empresas e usuários), nunca o sistema de uma empresa. */
  administrador: boolean;
  empresaAtivaId: string | null;
  empresas: EmpresaResumo[];
}

export type ResultadoAcao = { ok: true } | { ok: false; erro: string };
export type ResultadoDoPdf = { ok: true } | { ok: false; cancelado?: boolean; erro?: string };

export interface RequisicaoApi {
  metodo: string;
  /** Caminho + query, sempre começando por /api/. O host é o servidor configurado, nunca vem do renderer. */
  caminho: string;
  cabecalhos: Record<string, string>;
  corpo?: string;
}

export interface RespostaApi {
  status: number;
  cabecalhos: Record<string, string>;
  corpo: string;
}

/** Contrato entre o renderer e o processo principal (exposto em window.clezar pelo preload). */
export interface ClezarBridge {
  app: {
    versao(): Promise<string>;
  };
  janela: {
    /** Os botões da janela (Windows) e os diálogos do sistema seguem o tema escolhido no app. */
    tema(tema: TemaDaJanela): Promise<void>;
  };
  servidor: {
    /** O servidor já responde? Se sim e há uma sessão guardada, ela é retomada. */
    disponivel(): Promise<boolean>;
    /** Esta versão do app ainda é aceita pelo servidor? `null` quando não deu para perguntar. */
    versao(): Promise<SituacaoDaVersao | null>;
    /** Abre no navegador o link de download informado pelo servidor. */
    baixarNovaVersao(): Promise<void>;
  };
  sessao: {
    estado(): Promise<EstadoSessao>;
    login(login: string, senha: string): Promise<ResultadoAcao>;
    selecionarEmpresa(empresaId: string): Promise<ResultadoAcao>;
    trocarSenha(senhaAtual: string, novaSenha: string): Promise<ResultadoAcao>;
    sair(): Promise<void>;
    /** Pede a sessão de novo ao servidor (depois de mudar algo que vem nela, como a foto). */
    recarregar(): Promise<void>;
    aoMudar(ouvinte: (estado: EstadoSessao) => void): () => void;
  };
  api: {
    requisitar(requisicao: RequisicaoApi): Promise<RespostaApi>;
  };
  impressao: {
    /** Pergunta onde salvar e grava em PDF o que a janela mostra na impressão. */
    salvarPdf(nomeSugerido: string): Promise<ResultadoDoPdf>;
    /** Abre a janela de impressão do sistema com o que a janela mostra na impressão. */
    imprimir(): Promise<ResultadoDoPdf>;
  };
  /** Consulta de endereço (ViaCEP e OpenStreetMap), feita pelo processo principal. */
  endereco: {
    consultarCep(cep: string): Promise<ResultadoCep>;
    localizar(endereco: EnderecoParaLocalizar): Promise<ResultadoLocalizacao>;
    /** Municípios de uma UF (IBGE), em ordem alfabética. */
    cidades(uf: string): Promise<ResultadoCidades>;
  };
  /** WhatsApp automático (ADR 0018): o envio é pela API; aqui só chegam os eventos ao vivo dos números. */
  whatsapp: {
    /**
     * Ouve os eventos ao vivo dos números de WhatsApp da empresa (QR code, status, resultado de envio, conversa que mudou). Só ouve: quem abre a conexão
     * com a API é o processo principal, que tem o token. Devolve a função que para de ouvir.
     */
    aoReceberEvento(ouvinte: (evento: EventoDeWhatsapp) => void): () => void;
  };
  atualizacao: {
    estado(): Promise<EstadoAtualizacao>;
    instalar(): Promise<void>;
    /** Verifica agora (e baixa, se houver versão nova), sem esperar a próxima verificação. */
    verificar(): Promise<void>;
    aoMudar(ouvinte: (estado: EstadoAtualizacao) => void): () => void;
  };
}

/**
 * Algo que aconteceu num número de WhatsApp. `tipo`: `qr` (dados é o QR code, segredo de login: só mostrar, nunca guardar),
 * `status` (dados é o novo status do número) ou `mensagem` (dados é um JSON com `id`, `status`, `destino` e `erro` da mensagem).
 */
export interface EventoDeWhatsapp {
  tipo: string;
  numeroId: string;
  dados: string | null;
}

export type ResultadoCidades = { ok: true; cidades: string[] } | { ok: false; erro: string };

export type ResultadoCep = { ok: true; logradouro: string; bairro: string; cidade: string; uf: string } | { ok: false; erro: string };

export type ResultadoLocalizacao = { ok: true; latitude: number; longitude: number } | { ok: false; erro: string };

export interface EnderecoParaLocalizar {
  logradouro: string;
  numero: string;
  bairro: string;
  cidade: string;
  uf: string;
}

export interface SituacaoDaVersao {
  /** O app está abaixo da versão mínima e não pode ser usado. */
  exigeAtualizar: boolean;
  atual: string;
  minima: string;
  /** Onde baixar a versão nova; vazio quando o servidor não informa. */
  link: string;
}

export type TemaDaJanela = "claro" | "escuro";

export type EstadoAtualizacao =
  | { status: "nenhuma" }
  /** `progresso`: de 0 a 100. */
  | { status: "baixando"; versao: string; progresso: number }
  | { status: "falhou"; versao: string }
  | { status: "pronta"; versao: string }
  /** Sem assinatura (macOS), a instalação é manual: o usuário pega o novo instalador com o administrador. */
  | { status: "manual"; versao: string };
