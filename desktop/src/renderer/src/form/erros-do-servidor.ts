/** "Nome" → "nome"; "EmpresaIds" → "empresaIds"; "Itens[0].Quantidade" → "itens.0.quantidade" (formato do react-hook-form). */
export function nomeDoCampo(chaveDoServidor: string): string {
  return chaveDoServidor
    .replace(/\[(\d+)\]/g, ".$1")
    .split(".")
    .filter(Boolean)
    .map((parte) => (/^\d+$/.test(parte) ? parte : parte.charAt(0).toLowerCase() + parte.slice(1)))
    .join(".");
}

/** Converte o ValidationProblemDetails do servidor (400) em { campo: mensagem }. */
export function errosPorCampo(corpo: { errors?: Record<string, string[]> } | undefined): Record<string, string> {
  const resultado: Record<string, string> = {};
  for (const [chave, mensagens] of Object.entries(corpo?.errors ?? {})) {
    if (mensagens[0]) resultado[nomeDoCampo(chave)] = mensagens[0];
  }
  return resultado;
}
