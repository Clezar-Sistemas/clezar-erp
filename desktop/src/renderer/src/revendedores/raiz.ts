/** O cadastro de revendedor tem uma rota só, no módulo Fichas. */
export const RAIZ_DE_REVENDEDORES = "fichas/revendedores";

export function ehRotaDeRevendedores(rota: string): boolean {
  return rota === RAIZ_DE_REVENDEDORES || rota.startsWith(`${RAIZ_DE_REVENDEDORES}/`);
}
