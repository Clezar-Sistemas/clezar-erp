/** Leitura e escrita dos números digitados à brasileira em campos de texto (prazos, parcelas, percentuais). */

/** Inteiro digitado (só dígitos). Vazio ou lixo vira NaN, que o esquema recusa. */
export function inteiroDoTexto(texto: string): number {
  return /^\d+$/.test(texto.trim()) ? Number(texto.trim()) : Number.NaN;
}

/** Decimal digitado à brasileira ("2,5" ou "2.5"). Vazio ou lixo vira NaN. */
export function decimalDoTexto(texto: string): number {
  const limpo = texto.trim().replace(",", ".");
  return /^\d+(\.\d+)?$/.test(limpo) ? Number(limpo) : Number.NaN;
}

/** Decimal para o campo: 2.5 → "2,5". */
export function decimalParaTexto(valor: number | string): string {
  return String(Number(valor)).replace(".", ",");
}

/** Número com vírgula ou ponto e no máximo duas casas ("2,5", "0,99"), para o campo de percentual: o que não cabe é descartado ao digitar. */
export function decimalComDuasCasas(texto: string): string {
  const limpo = texto.replace(/[^\d,.]/g, "").replace(".", ",");
  const [inteiro = "", ...resto] = limpo.split(",");
  return resto.length === 0 ? inteiro.slice(0, 3) : `${inteiro.slice(0, 3)},${resto.join("").slice(0, 2)}`;
}
