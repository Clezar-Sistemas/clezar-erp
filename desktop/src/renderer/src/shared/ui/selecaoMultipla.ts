/** Põe os escolhidos na ordem das opções, sem repetir. Todos escolhidos é o mesmo que nenhum: sem filtro. */
export function normalizar(todos: string[], escolhidos: string[]): string[] {
  const emOrdem = todos.filter((v) => escolhidos.includes(v));
  return emOrdem.length === todos.length ? [] : emOrdem;
}

/** Liga ou desliga um. Sem filtro, todos contam como ligados: desligar um deixa os outros. */
export function alternar(todos: string[], escolhidos: string[], valor: string): string[] {
  const atuais = escolhidos.length === 0 ? todos : escolhidos;
  return atuais.includes(valor) ? atuais.filter((v) => v !== valor) : [...atuais, valor];
}

/** O trecho entre duas opções, contando as duas, em qualquer sentido. */
export function entre(todos: string[], a: string, b: string): string[] {
  const i = todos.indexOf(a);
  const j = todos.indexOf(b);
  return todos.slice(Math.min(i, j), Math.max(i, j) + 1);
}
