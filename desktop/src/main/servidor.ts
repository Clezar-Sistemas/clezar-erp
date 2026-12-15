/** Produção (ADR 0027). O app instalado usa este endereço; o build pode trocar com MAIN_VITE_SERVIDOR_PADRAO. */
const SERVIDOR_DE_PRODUCAO = "https://clezarerp.clezarhub.com.br";
/** A API que o ambiente de desenvolvimento sobe (ver README.dev.md). */
const SERVIDOR_LOCAL = "http://localhost:8080";

/** O servidor deste app. O usuário não escolhe nem vê; em desenvolvimento nunca cai na produção. */
export function servidorDoApp(instalado: boolean, doBuild?: string, doDesenvolvimento?: string): string {
  return instalado ? doBuild || SERVIDOR_DE_PRODUCAO : doDesenvolvimento || SERVIDOR_LOCAL;
}
