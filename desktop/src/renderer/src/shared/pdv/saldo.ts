interface LinhaComSaldo {
  chave: string;
  referencia: string;
  tamanho: string;
  saldo: number;
  quantidade: number;
}

/**
 * Os avisos de saldo para o toast: uma frase por linha cuja quantidade acabou de passar do que há em estoque (as que já estavam assim,
 * sem mudar, não avisam de novo). `permitirSaldoNegativo` é a configuração da empresa: muda só o que a frase diz que vai acontecer.
 */
export function avisosDeSaldo(antes: LinhaComSaldo[], depois: LinhaComSaldo[], permitirSaldoNegativo: boolean): string[] {
  const quantidadeAntes = new Map(antes.map((l) => [l.chave, l.quantidade]));
  return depois
    .filter((l) => l.quantidade > l.saldo && quantidadeAntes.get(l.chave) !== l.quantidade)
    .map((l) => {
      const peca = `${l.referencia}, tamanho ${l.tamanho}`;
      const negativo = l.saldo - l.quantidade;
      if (l.saldo <= 0) return permitirSaldoNegativo ? `${peca} está sem estoque. A venda sai mesmo assim, e o estoque fica negativo.` : `${peca} está sem estoque, então não dá para vender.`;
      return permitirSaldoNegativo
        ? `${peca}: restam ${l.saldo} em estoque e você pediu ${l.quantidade}. A venda sai, mas o estoque fica em ${negativo}.`
        : `${peca}: restam só ${l.saldo} em estoque e você pediu ${l.quantidade}. Reduza para ${l.saldo} ou menos para poder registrar.`;
    });
}
