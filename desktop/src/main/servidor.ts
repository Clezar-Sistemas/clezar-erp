export type ResultadoServidor = { ok: true; url: string } | { ok: false; erro: string };

const LOCAIS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Produção (ADR 0027). O app instalado já abre apontado para cá; o build pode trocar com MAIN_VITE_SERVIDOR_PADRAO. */
const SERVIDOR_DE_PRODUCAO = "https://clezarerp.clezarhub.com.br";

/** Servidor usado enquanto o usuário não escolhe outro. Em desenvolvimento nunca cai na produção. */
export function servidorPadrao(instalado: boolean, doBuild?: string, doDesenvolvimento?: string): string | null {
  return instalado ? doBuild || SERVIDOR_DE_PRODUCAO : (doDesenvolvimento ?? null);
}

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
