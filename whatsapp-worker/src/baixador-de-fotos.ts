import type { BaixadorDeFotos } from "./tipos.js";

const TIPOS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const LIMITE_DE_BYTES = 10 * 1024 * 1024;
const PRAZO_MS = 15_000;

export interface OpcoesDoBaixador {
  /** A API do ClezarERP: as fotos do modo local vêm dela, por http. */
  urlDaApi: string;
  buscar?: typeof fetch;
}

/**
 * Baixa a foto de uma mensagem. A API só aceita endereços de fotos da própria empresa; aqui vale uma segunda trava, para o worker nunca
 * ser usado para buscar outra coisa: só `https:` ou a própria API, sem seguir redirecionamentos, só JPEG/PNG/WebP e até 10 MB.
 */
export function criarBaixadorDeFotos({ urlDaApi, buscar = fetch }: OpcoesDoBaixador): BaixadorDeFotos {
  const origemDaApi = new URL(urlDaApi).origin;

  return async (url) => {
    let alvo: URL;
    try {
      alvo = new URL(url);
    } catch {
      throw new Error("endereço inválido.");
    }
    if (alvo.protocol !== "https:" && alvo.origin !== origemDaApi) throw new Error("endereço não permitido.");

    const resposta = await buscar(alvo, { redirect: "error", signal: AbortSignal.timeout(PRAZO_MS) });
    if (!resposta.ok) throw new Error(`o servidor respondeu ${resposta.status}.`);
    const mimetype = (resposta.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
    const extensao = TIPOS[mimetype];
    if (!extensao) throw new Error("o arquivo não é uma imagem JPEG, PNG ou WebP.");
    if (Number(resposta.headers.get("content-length") ?? 0) > LIMITE_DE_BYTES) throw new Error("a foto é maior que 10 MB.");

    const dados = Buffer.from(await resposta.arrayBuffer());
    if (dados.length === 0 || dados.length > LIMITE_DE_BYTES) throw new Error("a foto está vazia ou é maior que 10 MB.");
    return { mimetype, dados, nome: `${alvo.pathname.split("/").pop()?.replace(/\.[a-z]+$/i, "") || "foto"}.${extensao}` };
  };
}
