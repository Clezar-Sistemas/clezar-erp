const FOLGA = 6;

/**
 * O `top` do calendário em relação ao campo, ou nada quando ele cabe logo abaixo. Sem caber embaixo, vai para cima do campo;
 * sem caber em nenhum dos dois, sobe só o bastante para terminar antes do limite, sem sair pelo alto da janela.
 */
export function posicaoDoCalendario(campo: { top: number; bottom: number }, altura: number, limite: number): number | undefined {
  if (campo.bottom + FOLGA + altura <= limite) return undefined;
  if (campo.top - FOLGA - altura >= 0) return -(altura + FOLGA);
  return Math.max(limite - altura - campo.top, FOLGA - campo.top);
}
