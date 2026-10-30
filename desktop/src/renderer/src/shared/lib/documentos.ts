/**
 * Documentos brasileiros: validação e máscaras. Espelha o backend (ClezarERP.Domain.Documentos) e usa os mesmos
 * casos de teste (docs/testes/documentos.json). Documento, telefone e CEP trafegam e são guardados só com dígitos.
 */

export const soDigitos = (texto: string | null | undefined): string => (texto ?? "").replace(/\D/g, "");

function digitoCpf(base: string): string {
  let soma = 0;
  for (let i = 0; i < base.length; i++) soma += Number(base[i]) * (base.length + 1 - i);
  const resto = (soma * 10) % 11;
  return String(resto === 10 ? 0 : resto);
}

function digitoCnpj(base: string): string {
  const pesos = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const deslocamento = pesos.length - base.length;
  let soma = 0;
  for (let i = 0; i < base.length; i++) soma += Number(base[i]) * pesos[i + deslocamento]!;
  const resto = soma % 11;
  return String(resto < 2 ? 0 : 11 - resto);
}

export function cpfValido(texto: string): boolean {
  const d = soDigitos(texto);
  if (d.length !== 11 || new Set(d).size === 1) return false;
  return d[9] === digitoCpf(d.slice(0, 9)) && d[10] === digitoCpf(d.slice(0, 10));
}

export function cnpjValido(texto: string): boolean {
  const d = soDigitos(texto);
  if (d.length !== 14 || new Set(d).size === 1) return false;
  return d[12] === digitoCnpj(d.slice(0, 12)) && d[13] === digitoCnpj(d.slice(0, 13));
}

export const cpfOuCnpjValido = (texto: string): boolean => cpfValido(texto) || cnpjValido(texto);

export function cepValido(texto: string): boolean {
  return soDigitos(texto).length === 8 && /^[\d-]*$/.test(texto);
}

/** Telefone com DDD: 10 dígitos (fixo) ou 11 (celular, começa com 9 depois do DDD). */
export function telefoneValido(texto: string): boolean {
  const d = soDigitos(texto);
  if (d.length !== 10 && d.length !== 11) return false;
  if (d[0] === "0" || d[1] === "0") return false;
  return d.length === 11 ? d[2] === "9" : d[2]! >= "2" && d[2]! <= "9";
}

export function formatarCpf(digitos: string): string {
  return digitos.length === 11 ? `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9)}` : digitos;
}

export function formatarCnpj(digitos: string): string {
  return digitos.length === 14 ? `${digitos.slice(0, 2)}.${digitos.slice(2, 5)}.${digitos.slice(5, 8)}/${digitos.slice(8, 12)}-${digitos.slice(12)}` : digitos;
}

export function formatarCep(digitos: string): string {
  return digitos.length === 8 ? `${digitos.slice(0, 5)}-${digitos.slice(5)}` : digitos;
}

export function formatarTelefone(digitos: string): string {
  if (digitos.length === 10) return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`;
  if (digitos.length === 11) return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
  return digitos;
}

export function formatarDocumento(digitos: string | null | undefined): string {
  const d = digitos ?? "";
  return d.length === 11 ? formatarCpf(d) : d.length === 14 ? formatarCnpj(d) : d;
}

// ---- máscaras de digitação: formatam aos poucos, enquanto a pessoa digita ----

export function mascararDocumento(texto: string): string {
  const d = soDigitos(texto).slice(0, 14);
  if (d.length <= 11) {
    return d.replace(/^(\d{3})(\d)/, "$1.$2").replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d)/, ".$1-$2");
  }
  return d.replace(/^(\d{2})(\d)/, "$1.$2").replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d)/, ".$1/$2").replace(/(\d{4})(\d)/, "$1-$2");
}

export function mascararTelefone(texto: string): string {
  const d = soDigitos(texto).slice(0, 11);
  if (d.length === 0) return "";
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function mascararCep(texto: string): string {
  const d = soDigitos(texto).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

export const UFS = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"] as const;
