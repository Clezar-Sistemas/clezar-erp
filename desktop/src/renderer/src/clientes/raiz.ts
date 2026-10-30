/**
 * O cadastro de cliente é uma tela só, aberta por mais de um módulo (Vendas e Encomendas). Cada módulo tem a sua rota,
 * e é a rota que decide a cor da aba (cada módulo tem a sua) e a aba em que a tela abre.
 */
export const RAIZES_DE_CLIENTES = ["cadastros/clientes", "encomendas/clientes"] as const;

export function ehRotaDeClientes(rota: string): boolean {
  return RAIZES_DE_CLIENTES.some((r) => rota === r || rota.startsWith(`${r}/`));
}

/** A raiz de clientes da rota em que a tela está ("encomendas/clientes/novo" → "encomendas/clientes"). */
export function raizDosClientes(rota: string): string {
  return RAIZES_DE_CLIENTES.find((r) => rota === r || rota.startsWith(`${r}/`)) ?? RAIZES_DE_CLIENTES[0];
}
