import { resolve } from "node:path";

export interface Configuracao {
  porta: number;
  /** Só a API deve alcançar o worker: por padrão ele escuta apenas na própria máquina. */
  endereco: string;
  segredo: string;
  urlDaApi: string;
  pastaDeSessoes: string;
  caminhoDoChromium?: string;
  semSandbox: boolean;
  esperaMinimaMs: number;
  esperaMaximaMs: number;
}

const SEGREDO_MINIMO = 16;

function numero(env: NodeJS.ProcessEnv, nome: string, padrao: number): number {
  const bruto = env[nome];
  if (bruto === undefined || bruto === "") return padrao;
  const valor = Number(bruto);
  if (!Number.isFinite(valor) || valor < 0) throw new Error(`${nome} precisa ser um número válido.`);
  return valor;
}

/** Lê o ambiente e recusa começar mal configurado (sem segredo, API inválida, esperas ao contrário). */
export function lerConfiguracao(env: NodeJS.ProcessEnv): Configuracao {
  const segredo = env["WORKER_SEGREDO"] ?? "";
  if (segredo.length < SEGREDO_MINIMO) throw new Error(`WORKER_SEGREDO é obrigatório e precisa ter pelo menos ${SEGREDO_MINIMO} caracteres.`);

  const urlDaApi = env["API_URL"] ?? "";
  try {
    const url = new URL(urlDaApi);
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error();
  } catch {
    throw new Error("API_URL é obrigatório e precisa ser um endereço http ou https (ex.: http://localhost:5000).");
  }

  const esperaMinimaMs = numero(env, "ESPERA_MINIMA_MS", 1000);
  const esperaMaximaMs = numero(env, "ESPERA_MAXIMA_MS", 5000);
  if (esperaMinimaMs > esperaMaximaMs) throw new Error("ESPERA_MINIMA_MS não pode ser maior que ESPERA_MAXIMA_MS.");

  return {
    porta: numero(env, "PORT", 3110),
    endereco: env["HOST"] || "127.0.0.1",
    segredo,
    urlDaApi,
    pastaDeSessoes: resolve(env["PASTA_DE_SESSOES"] || "dados/sessoes"),
    ...(env["CHROMIUM_PATH"] ? { caminhoDoChromium: env["CHROMIUM_PATH"] } : {}),
    semSandbox: env["SEM_SANDBOX"] === "1",
    esperaMinimaMs,
    esperaMaximaMs,
  };
}
