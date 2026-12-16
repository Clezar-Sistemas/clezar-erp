import type { components } from "@comum/api/schema";
import type { SituacaoDaVersao } from "@comum/tipos";

type Buscar = (url: string, init?: RequestInit) => Promise<Response>;

const FORMATO = /^\d+\.\d+\.\d+$/;

/** Compara `x.y.z` número a número. Valor fora do formato não bloqueia ninguém: um erro de digitação no servidor não pode travar o app. */
export function menorQue(atual: string, minima: string): boolean {
  if (!FORMATO.test(atual) || !FORMATO.test(minima)) return false;
  const a = atual.split(".").map(Number);
  const m = minima.split(".").map(Number);
  const i = a.findIndex((parte, n) => parte !== m[n]);
  return i >= 0 && a[i]! < m[i]!;
}

/** Onde o app é publicado: o último GitHub Release do repositório, que é público (ADR 0028). */
export const PUBLICACAO = "https://github.com/Clezar-Sistemas/clezar-erp/releases/latest/download";

/** O instalador de nome fixo da última versão. Vazio onde não há instalador. */
export function instaladorPublicado(plataforma: string): string {
  const nome = plataforma === "darwin" ? "ClezarERP.dmg" : plataforma === "win32" ? "ClezarERP-Setup.exe" : "";
  return nome ? `${PUBLICACAO}/${nome}` : "";
}

/** Pergunta ao servidor a versão mínima. `null` quando não deu para perguntar (tentar de novo). */
export async function consultarVersao(servidor: string, atual: string, buscar: Buscar = fetch): Promise<SituacaoDaVersao | null> {
  try {
    const r = await buscar(`${servidor}/api/versao`, { signal: AbortSignal.timeout(8_000) });
    // Servidor anterior a essa rota: não exige versão nenhuma.
    if (r.status === 404) return { exigeAtualizar: false, atual, minima: "", link: "" };
    if (!r.ok) return null;
    const dados = (await r.json()) as components["schemas"]["VersaoDoDesktop"];
    const minima = dados.versaoMinima ?? "";
    const link = dados.linkDeDownload ?? "";
    // O link abre no navegador do sistema: só https.
    return { exigeAtualizar: menorQue(atual, minima), atual, minima, link: link.startsWith("https://") ? link : "" };
  } catch {
    return null;
  }
}
