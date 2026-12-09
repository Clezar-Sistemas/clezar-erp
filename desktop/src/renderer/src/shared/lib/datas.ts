/** "aaaa-mm-dd" de hoje, no relógio do computador (o formato do campo de data). */
export function hojeEmTexto(agora: Date = new Date()): string {
  const dois = (n: number) => String(n).padStart(2, "0");
  return `${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}`;
}
