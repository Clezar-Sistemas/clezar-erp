/** Maior valor aceito: R$ 999.999.999,99 (11 dígitos de centavos). */
export const MAXIMO_EM_CENTAVOS = 99_999_999_999;

/** 1234 → "R$ 12,34"; 123456789 → "R$ 1.234.567,89". */
export function formatarCentavos(centavos: number): string {
  const inteiro = Math.trunc(Math.max(0, centavos));
  const reais = Math.floor(inteiro / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `R$ ${reais},${(inteiro % 100).toString().padStart(2, "0")}`;
}

/** Quantos dígitos cabem na parte dos reais (999.999.999 é o maior). */
const DIGITOS_DOS_REAIS = 9;

/**
 * Deixa no texto digitado só o que vale num valor: dígitos e, no máximo, uma vírgula (o ponto também vale como separador e vira
 * vírgula), com até 2 casas depois dela. "100,5" fica "100,5"; "1,2,3" vira "1,23"; "12,345" vira "12,34"; letras somem.
 */
export function limparTextoDeValor(texto: string): string {
  let reais = "";
  let centavos = "";
  let virgula = false;
  for (const c of texto) {
    if (/\d/.test(c)) {
      if (virgula) centavos += c;
      else reais += c;
    } else if ((c === "," || c === ".") && !virgula) {
      virgula = true;
    }
  }
  reais = reais.replace(/^0+(?=\d)/, "").slice(0, DIGITOS_DOS_REAIS);
  return virgula ? `${reais},${centavos.slice(0, 2)}` : reais;
}

/**
 * Interpreta o que foi digitado como centavos, como se escreve um valor: "100" são R$ 100,00 e a vírgula separa os centavos
 * ("100,5" são R$ 100,50; "100,05", R$ 100,05). Vazio, ou só a vírgula, é zero.
 */
export function centavosDoTexto(texto: string): number {
  const limpo = limparTextoDeValor(texto);
  const [reais = "", centavos = ""] = limpo.split(",");
  return Math.min(Number(reais || "0") * 100 + Number(centavos.padEnd(2, "0") || "0"), MAXIMO_EM_CENTAVOS);
}

/**
 * O valor como se digita, para editar: 10000 → "100"; 8990 → "89,9"; 8905 → "89,05"; zero → "" (campo vazio, para a pessoa
 * já digitar por cima).
 */
export function textoDoValor(centavos: number): string {
  const inteiro = Math.trunc(Math.max(0, centavos));
  if (inteiro === 0) return "";
  const reais = Math.floor(inteiro / 100).toString();
  const resto = inteiro % 100;
  if (resto === 0) return reais;
  // Sem zero sobrando no fim: 8990 é "89,9", e 8905 é "89,05".
  return `${reais},${resto % 10 === 0 ? resto / 10 : resto.toString().padStart(2, "0")}`;
}

/** Decimal como o servidor espera (ex.: 12.34), sem passar por ponto flutuante. */
export function centavosParaDecimal(centavos: number): string {
  return `${Math.floor(centavos / 100)}.${(centavos % 100).toString().padStart(2, "0")}`;
}
