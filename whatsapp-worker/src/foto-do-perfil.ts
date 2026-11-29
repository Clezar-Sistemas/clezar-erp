import type { BaixadorDeFotos } from "./tipos.js";

const VALIDADE_MS = 24 * 60 * 60 * 1000;
const PRAZO_MS = 10_000;
const LIMITE_DE_BYTES = 1024 * 1024;

export interface OpcoesDaFotoDoPerfil {
  /** O endereço temporário da foto, ou nada quando o contato não tem ou não deixa ver. */
  obterUrl: (contatoId: string) => Promise<string | undefined>;
  baixar: BaixadorDeFotos;
  agora?: () => number;
  prazoMs?: number;
}

/** A foto de perfil em base64, ou nada: sem foto, não é hora de perguntar de novo ou deu errado. */
export type BuscadorDeFotoDoPerfil = (contatoId: string) => Promise<string | undefined>;

/**
 * Busca a foto de perfil de um contato no máximo uma vez por dia (perguntar a cada mensagem chamaria o WhatsApp demais). Nunca rejeita
 * nem demora mais que o prazo: a foto é um enfeite e não pode atrasar nem derrubar a mensagem.
 */
export function criarBuscadorDeFotoDoPerfil({ obterUrl, baixar, agora = Date.now, prazoMs = PRAZO_MS }: OpcoesDaFotoDoPerfil): BuscadorDeFotoDoPerfil {
  const perguntados = new Map<string, number>();

  async function ler(contatoId: string): Promise<string | undefined> {
    const url = await obterUrl(contatoId);
    if (!url) return undefined;
    const { dados } = await baixar(url);
    return dados.length <= LIMITE_DE_BYTES ? dados.toString("base64") : undefined;
  }

  return async (contatoId) => {
    const ultima = perguntados.get(contatoId);
    if (ultima !== undefined && agora() - ultima < VALIDADE_MS) return undefined;
    perguntados.set(contatoId, agora());

    let relogio: NodeJS.Timeout | undefined;
    const prazo = new Promise<undefined>((resolver) => (relogio = setTimeout(() => resolver(undefined), prazoMs)));
    try {
      return await Promise.race([ler(contatoId), prazo]);
    } catch {
      return undefined;
    } finally {
      clearTimeout(relogio);
    }
  };
}
