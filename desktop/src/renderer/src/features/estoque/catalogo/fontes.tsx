import { FONTES, novoId, type Documento, type FontePropria } from "./modelo";

/** Fontes enviadas pela empresa: o nome da família no CSS, o `@font-face` e a leitura do arquivo escolhido. */

export const TAMANHO_MAXIMO_DA_FONTE = 700 * 1024;
export const MAXIMO_DE_FONTES = 3;

const ID = /^[a-z0-9-]{1,40}$/i;
const BASE64 = /^[a-z0-9+/]+={0,2}$/i;

export const familiaDaFonte = (id: string) => `'propria-${id}', sans-serif`;
export const FAMILIA_PROPRIA = /^'propria-[a-z0-9-]{1,40}', sans-serif$/i;
export const fonteValida = (fonte: FontePropria) => ID.test(fonte.id) && BASE64.test(fonte.dados);

export function opcoesDeFonte(documento: Pick<Documento, "fontes">) {
  return [...FONTES, ...(documento.fontes ?? []).map((f) => ({ valor: familiaDaFonte(f.id), rotulo: f.nome }))];
}

/** Os dados vêm do modelo: só entra no CSS o que é id e base64 de verdade. */
export function FontesDoModelo({ fontes = [] }: { fontes?: FontePropria[] }) {
  const css = fontes
    .filter(fonteValida)
    .map((f) => `@font-face { font-family: 'propria-${f.id}'; src: url(data:font/ttf;base64,${f.dados}); }`)
    .join("\n");
  return css ? <style>{css}</style> : null;
}

/** TrueType, OpenType, WOFF ou WOFF2, pelos primeiros bytes. */
function ehFonte(bytes: Uint8Array): boolean {
  const inicio = String.fromCharCode(...bytes.subarray(0, 4));
  return ["\0\u0001\0\0", "OTTO", "true", "wOFF", "wOF2"].includes(inicio);
}

export async function lerFonte(arquivo: File): Promise<{ ok: true; fonte: FontePropria } | { ok: false; erro: string }> {
  if (arquivo.size > TAMANHO_MAXIMO_DA_FONTE) return { ok: false, erro: "A fonte passa de 700 KB. Use a versão WOFF2 dela, que é bem menor." };
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  if (!ehFonte(bytes)) return { ok: false, erro: "Esse arquivo não é uma fonte TTF, OTF, WOFF ou WOFF2." };
  let binario = "";
  for (const byte of bytes) binario += String.fromCharCode(byte);
  const nome = arquivo.name.replace(/\.[^.]+$/, "").slice(0, 40) || "Minha fonte";
  return { ok: true, fonte: { id: novoId(), nome, dados: btoa(binario) } };
}
