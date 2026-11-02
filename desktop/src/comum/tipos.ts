import type { components } from "./api/schema";

export type SessaoAutenticada = components["schemas"]["SessaoAutenticada"];
export type EmpresaResumo = components["schemas"]["EmpresaResumo"];

export interface EstadoSessao {
  servidor: string | null;
  autenticado: boolean;
  usuarioNome: string;
  usuarioLogin: string;
  deveTrocarSenha: boolean;
  empresaAtivaId: string | null;
  empresas: EmpresaResumo[];
}

export type ResultadoAcao = { ok: true } | { ok: false; erro: string };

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
  versao: string;
  servidor: {
    definir(url: string): Promise<ResultadoAcao>;
  };
  sessao: {
    estado(): Promise<EstadoSessao>;
    login(login: string, senha: string): Promise<ResultadoAcao>;
    selecionarEmpresa(empresaId: string): Promise<ResultadoAcao>;
    trocarSenha(senhaAtual: string, novaSenha: string): Promise<ResultadoAcao>;
    sair(): Promise<void>;
    aoMudar(ouvinte: (estado: EstadoSessao) => void): () => void;
  };
  api: {
    requisitar(requisicao: RequisicaoApi): Promise<RespostaApi>;
  };
  /** Consulta de endereço (ViaCEP e OpenStreetMap), feita pelo processo principal. */
  endereco: {
    consultarCep(cep: string): Promise<ResultadoCep>;
    localizar(endereco: EnderecoParaLocalizar): Promise<ResultadoLocalizacao>;
    /** Municípios de uma UF (IBGE), em ordem alfabética. */
    cidades(uf: string): Promise<ResultadoCidades>;
  };
  atualizacao: {
    estado(): Promise<EstadoAtualizacao>;
    instalar(): Promise<void>;
    aoMudar(ouvinte: (estado: EstadoAtualizacao) => void): () => void;
  };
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

export type EstadoAtualizacao =
  | { status: "nenhuma" }
  | { status: "baixando"; versao: string }
  | { status: "pronta"; versao: string }
  /** Sem assinatura (macOS), a instalação é manual: o usuário pega o novo instalador com o administrador. */
  | { status: "manual"; versao: string };
