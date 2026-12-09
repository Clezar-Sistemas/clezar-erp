/** Os bytes do arquivo em base64, sem estourar a pilha com arquivos grandes. */
export function paraBase64(bytes: Uint8Array): string {
  let texto = "";
  const passo = 0x8000;
  for (let i = 0; i < bytes.length; i += passo) texto += String.fromCharCode(...bytes.subarray(i, i + passo));
  return btoa(texto);
}
