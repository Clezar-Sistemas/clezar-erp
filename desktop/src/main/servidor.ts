export type ResultadoServidor = { ok: true; url: string } | { ok: false; erro: string };

const LOCAIS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Valida o endereço do servidor digitado pelo usuário. Exige HTTPS (o tráfego leva senha e tokens),
 * exceto em localhost. Guarda só a origem, sem caminho, credenciais ou query.
 */
export function normalizarServidor(entrada: string): ResultadoServidor {
  const texto = entrada.trim();
  if (!texto) {
    return { ok: false, erro: "Informe o endereço do servidor." };
  }

  let url: URL;
  try {
    url = new URL(texto.includes("://") ? texto : `https://${texto}`);
  } catch {
    return { ok: false, erro: "Endereço inválido." };
  }

  if (url.username || url.password) {
    return { ok: false, erro: "O endereço não pode conter usuário ou senha." };
  }
  if (url.protocol !== "https:" && !(url.protocol === "http:" && LOCAIS.has(url.hostname))) {
    return { ok: false, erro: "Use um endereço https:// (http só é aceito em localhost)." };
  }
  return { ok: true, url: url.origin };
}
