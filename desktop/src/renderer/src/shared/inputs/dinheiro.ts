/** Maior valor aceito: R$ 999.999.999,99 (11 dígitos de centavos). */
export const MAXIMO_EM_CENTAVOS = 99_999_999_999;

/** 1234 → "R$ 12,34"; 123456789 → "R$ 1.234.567,89". */
export function formatarCentavos(centavos: number): string {
  const inteiro = Math.trunc(Math.max(0, centavos));
  const reais = Math.floor(inteiro / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `R$ ${reais},${(inteiro % 100).toString().padStart(2, "0")}`;
}

/**
 * Interpreta o que foi digitado como centavos: só os dígitos contam e entram pela direita
 * ("1", "12", "123" → R$ 0,01, R$ 0,12, R$ 1,23). Apagar tira o último dígito.
 */
export function centavosDoTexto(texto: string): number {
  const digitos = texto.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  if (!digitos) return 0;
  return Math.min(Number(digitos.slice(0, 12)), MAXIMO_EM_CENTAVOS);
}

/** Decimal como o servidor espera (ex.: 12.34), sem passar por ponto flutuante. */
export function centavosParaDecimal(centavos: number): string {
  return `${Math.floor(centavos / 100)}.${(centavos % 100).toString().padStart(2, "0")}`;
}
