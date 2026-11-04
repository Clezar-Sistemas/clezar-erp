/** Maior lado da foto depois de reduzida (ADR 0008): bom para tela e catálogo, e leve para enviar e guardar. */
export const LADO_MAXIMO_DA_FOTO = 1600;

const QUALIDADE_DO_JPEG = 0.85;

/** As medidas finais: o maior lado fica em `maximo` (sem ampliar foto pequena) e a proporção se mantém. */
export function medidasReduzidas(largura: number, altura: number, maximo = LADO_MAXIMO_DA_FOTO): { largura: number; altura: number } {
  const maior = Math.max(largura, altura);
  if (maior <= maximo) return { largura, altura };
  const fator = maximo / maior;
  return { largura: Math.max(1, Math.round(largura * fator)), altura: Math.max(1, Math.round(altura * fator)) };
}

/**
 * Reduz a foto e a converte em JPEG antes de enviar. PNG com transparência ganha fundo branco (JPEG não tem transparência).
 * Falha com `Error` se o arquivo não for uma imagem que o navegador consiga abrir.
 */
export async function reduzirFoto(arquivo: Blob, maximo = LADO_MAXIMO_DA_FOTO): Promise<Blob> {
  const bitmap = await createImageBitmap(arquivo);
  try {
    const { largura, altura } = medidasReduzidas(bitmap.width, bitmap.height, maximo);
    const tela = document.createElement("canvas");
    tela.width = largura;
    tela.height = altura;
    const contexto = tela.getContext("2d");
    if (!contexto) throw new Error("Não foi possível preparar a foto.");
    contexto.fillStyle = "white";
    contexto.fillRect(0, 0, largura, altura);
    contexto.drawImage(bitmap, 0, 0, largura, altura);
    return await new Promise<Blob>((resolver, rejeitar) => tela.toBlob((b) => (b ? resolver(b) : rejeitar(new Error("Não foi possível preparar a foto."))), "image/jpeg", QUALIDADE_DO_JPEG));
  } finally {
    bitmap.close();
  }
}

/** Os bytes do arquivo em base64 (sem o prefixo "data:"), como a API os recebe. */
export async function paraBase64(arquivo: Blob): Promise<string> {
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  let texto = "";
  // Em pedaços, porque String.fromCharCode(...bytes) estoura a pilha com arquivos grandes.
  for (let i = 0; i < bytes.length; i += 0x8000) texto += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(texto);
}
