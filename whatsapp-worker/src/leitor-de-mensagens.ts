import type { BuscadorDeFotoDoPerfil } from "./foto-do-perfil.js";
import type { MensagemDaConversa } from "./tipos.js";

/** O pedaço de uma mensagem do whatsapp-web.js que o leitor usa. */
export interface MensagemBruta {
  id: { _serialized: string };
  from: string;
  to: string;
  fromMe: boolean;
  type: string;
  body?: string;
  timestamp: number;
  getContact(): Promise<{ pushname?: string; name?: string }>;
  downloadMedia(): Promise<{ data: string } | undefined | null>;
}

/** Descobre o telefone por trás de um id anônimo (`@lid`). */
export type ResolvedorDeTelefone = (lid: string) => Promise<string | undefined>;

const LIMITE_DA_FOTO_EM_BASE64 = Math.ceil((5 * 1024 * 1024 * 4) / 3);
const TAMANHO_MAXIMO_DO_TEXTO = 8000;

/** Os outros tipos viram só um aviso. O que não está aqui nem é "chat"/"image" são recados do próprio WhatsApp e é ignorado. */
const AVISOS: Record<string, string> = {
  audio: "Áudio",
  ptt: "Áudio",
  video: "Vídeo",
  document: "Documento",
  sticker: "Figurinha",
  location: "Localização",
  vcard: "Contato",
  multi_vcard: "Contatos",
};

/** O id do contato vira telefone. Grupos, status e canais não entram. */
async function telefoneDe(id: string, resolver: ResolvedorDeTelefone): Promise<string | null> {
  const telefone = id.endsWith("@lid") ? await resolver(id) : id;
  const achado = /^(\d{8,20})@c\.us$/.exec(telefone ?? "");
  return achado ? achado[1]! : null;
}

/** Traduz a mensagem do WhatsApp para o que a API grava. Null: não é uma conversa individual que interesse. */
export async function lerMensagem(
  bruta: MensagemBruta,
  resolver: ResolvedorDeTelefone,
  fotoDoPerfil?: BuscadorDeFotoDoPerfil,
): Promise<MensagemDaConversa | null> {
  const aviso = AVISOS[bruta.type];
  if (bruta.type !== "chat" && bruta.type !== "image" && !aviso) return null;

  const contatoId = bruta.fromMe ? bruta.to : bruta.from;
  const telefone = await telefoneDe(contatoId, resolver);
  if (!telefone) return null;

  const base = { idNoWhatsapp: bruta.id._serialized, telefone, deMim: bruta.fromMe, em: new Date(bruta.timestamp * 1000).toISOString() };
  const contato = bruta.fromMe ? undefined : await bruta.getContact().catch(() => undefined);
  const nome = contato?.pushname || contato?.name;
  const foto = await fotoDoPerfil?.(contatoId);
  const comNome = { ...base, ...(nome ? { nome } : {}), ...(foto ? { fotoDoPerfilBase64: foto } : {}) };

  if (aviso) return { ...comNome, tipo: "outro", texto: aviso };

  const texto = (bruta.body ?? "").slice(0, TAMANHO_MAXIMO_DO_TEXTO);
  if (bruta.type === "chat") return { ...comNome, tipo: "texto", texto };

  // Foto que não baixa (ou grande demais) vai sem o arquivo: a tela avisa para ver no celular.
  const dados = (await bruta.downloadMedia().catch(() => undefined))?.data;
  return { ...comNome, tipo: "foto", texto, ...(dados && dados.length <= LIMITE_DA_FOTO_EM_BASE64 ? { fotoBase64: dados } : {}) };
}
