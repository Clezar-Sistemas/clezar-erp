import type { EstadoSessao } from "@comum/tipos";

/** A sessão já mostra o sistema (com o topo), e não uma das telas de entrada. */
const noSistema = (e: EstadoSessao) => e.autenticado && !e.deveTrocarSenha && (e.administrador || Boolean(e.empresaAtivaId));

/**
 * Se a nova sessão leva de uma tela de entrada para o sistema, o que pede a animação de abertura. Sessão retomada ao abrir o
 * app (sem anterior), troca de empresa, saída e movimento reduzido não pedem.
 */
export function deveAbrirComAnimacao(anterior: EstadoSessao | null, nova: EstadoSessao): boolean {
  if (anterior === null || noSistema(anterior) || !noSistema(nova)) return false;
  return !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}
