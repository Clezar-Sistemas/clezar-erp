import { timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { GerenciadorDeSessoes } from "./gerenciador-de-sessoes.js";
import { ErroDeSessao } from "./tipos.js";

const LIMITE_DO_CORPO = 64 * 1024;
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TEXTO_MAXIMO = 4000;
const FOTOS_MAXIMAS = 10;
const URL_MAXIMA = 600;

export const CABECALHO_DO_SEGREDO = "x-worker-segredo";

class ErroDeRequisicao extends Error {
  constructor(
    readonly status: number,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

/** A porta do worker: só a API fala com ela, e só com o segredo compartilhado. */
export function criarServidor(gerenciador: GerenciadorDeSessoes, segredo: string): Server {
  const esperado = Buffer.from(segredo);

  const autorizado = (req: IncomingMessage): boolean => {
    const recebido = Buffer.from(String(req.headers[CABECALHO_DO_SEGREDO] ?? ""));
    return recebido.length === esperado.length && timingSafeEqual(recebido, esperado);
  };

  return createServer((req, res) => {
    tratar(req, res).catch((erro: unknown) => {
      if (erro instanceof ErroDeRequisicao) return responder(res, erro.status, erro.message);
      if (erro instanceof ErroDeSessao) return responder(res, 409, erro.message);
      console.error("[servidor] Erro inesperado:", erro instanceof Error ? erro.message : erro);
      return responder(res, 500, "Erro interno.");
    });
  });

  async function tratar(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? "/", "http://worker");
    if (req.method === "GET" && url.pathname === "/saude") return responder(res, 200, "ok");
    if (!autorizado(req)) throw new ErroDeRequisicao(401, "Segredo inválido.");
    if (req.method !== "POST") throw new ErroDeRequisicao(404, "Rota desconhecida.");

    const sessao = /^\/sessoes\/([^/]+)\/(iniciar|encerrar)$/.exec(url.pathname);
    if (sessao) {
      const corpo = await lerCorpo(req);
      const chave = { empresaId: guid(corpo["empresaId"], "empresaId"), numeroId: guid(decodeURIComponent(sessao[1]!), "numeroId") };
      if (sessao[2] === "iniciar") gerenciador.iniciar(chave);
      else await gerenciador.encerrar(chave);
      return responder(res, 204);
    }

    if (url.pathname === "/mensagens") {
      const corpo = await lerCorpo(req);
      const chave = { empresaId: guid(corpo["empresaId"], "empresaId"), numeroId: guid(corpo["numeroId"], "numeroId") };
      const destino = typeof corpo["destino"] === "string" ? corpo["destino"] : "";
      const texto = typeof corpo["texto"] === "string" ? corpo["texto"] : "";
      if (!/^\d{10,15}$/.test(destino)) throw new ErroDeRequisicao(400, "destino inválido.");
      const fotos = corpo["fotos"] ?? [];
      if (!Array.isArray(fotos) || fotos.length > FOTOS_MAXIMAS || !fotos.every((f) => typeof f === "string" && f.length > 0 && f.length <= URL_MAXIMA)) {
        throw new ErroDeRequisicao(400, "fotos inválidas.");
      }
      // Só de fotos, o texto pode ficar vazio; sem fotos, a mensagem precisa de texto.
      if (texto.length > TEXTO_MAXIMO || (texto.trim() === "" && fotos.length === 0)) throw new ErroDeRequisicao(400, "texto inválido.");
      gerenciador.enviar(chave, { mensagemId: guid(corpo["mensagemId"], "mensagemId"), destino, texto, fotos: fotos as string[] });
      return responder(res, 202);
    }

    throw new ErroDeRequisicao(404, "Rota desconhecida.");
  }
}

function guid(valor: unknown, campo: string): string {
  if (typeof valor !== "string" || !GUID.test(valor)) throw new ErroDeRequisicao(400, `${campo} inválido.`);
  return valor.toLowerCase();
}

async function lerCorpo(req: IncomingMessage): Promise<Record<string, unknown>> {
  const pedacos: Buffer[] = [];
  let total = 0;
  for await (const pedaco of req) {
    total += (pedaco as Buffer).length;
    if (total > LIMITE_DO_CORPO) throw new ErroDeRequisicao(413, "Corpo grande demais.");
    pedacos.push(pedaco as Buffer);
  }
  try {
    const valor: unknown = JSON.parse(Buffer.concat(pedacos).toString("utf8"));
    if (valor === null || typeof valor !== "object" || Array.isArray(valor)) throw new Error();
    return valor as Record<string, unknown>;
  } catch {
    throw new ErroDeRequisicao(400, "JSON inválido.");
  }
}

function responder(res: ServerResponse, status: number, texto?: string): void {
  if (res.headersSent) return;
  res.writeHead(status, texto ? { "Content-Type": "text/plain; charset=utf-8" } : {});
  res.end(texto);
}
