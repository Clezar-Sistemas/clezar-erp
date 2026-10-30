/** O cadastro de fornecedor tem uma rota só, no módulo Compras. */
export const RAIZ_DE_FORNECEDORES = "compras/fornecedores";

export function ehRotaDeFornecedores(rota: string): boolean {
  return rota === RAIZ_DE_FORNECEDORES || rota.startsWith(`${RAIZ_DE_FORNECEDORES}/`);
}
