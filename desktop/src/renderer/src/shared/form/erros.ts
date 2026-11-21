/** Todas as mensagens de um erro de formulário (as do campo, as de cada item de uma lista), sem repetir, sem depender do formato exato. */
export function mensagensDeErro(erro: unknown, achadas = new Set<string>()): Set<string> {
  if (typeof erro !== "object" || erro === null) return achadas;
  const { message } = erro as { message?: unknown };
  if (typeof message === "string" && message) achadas.add(message);
  for (const [chave, valor] of Object.entries(erro)) if (chave !== "ref" && chave !== "types") mensagensDeErro(valor, achadas);
  return achadas;
}
