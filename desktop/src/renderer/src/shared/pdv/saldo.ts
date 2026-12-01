import type { components } from "@comum/api/schema";

/** Como o aviso chama o produto (parâmetro de vendas da empresa). */
export type IdentificacaoNoAviso = NonNullable<components["schemas"]["IdentificacaoNoAviso"]>;

interface LinhaComSaldo {
  chave: string;
  referencia: string;
  nome: string;
  tamanho: string;
  saldo: number;
  quantidade: number;
}

/**
 * Os avisos de saldo para o toast: uma frase por linha cuja quantidade acabou de passar do que há em estoque (as que já estavam assim,
 * sem mudar, não avisam de novo). `permitirSaldoNegativo` é a configuração da empresa: muda só o que a frase diz que vai acontecer.
 */
export function avisosDeSaldo(antes: LinhaComSaldo[], depois: LinhaComSaldo[], permitirSaldoNegativo: boolean, identificacao: IdentificacaoNoAviso = "Referencia"): string[] {
  const quantidadeAntes = new Map(antes.map((l) => [l.chave, l.quantidade]));
  return depois
    .filter((l) => l.quantidade > l.saldo && quantidadeAntes.get(l.chave) !== l.quantidade)
    .map((l) => {
      const produto = identificacao === "Referencia" ? l.referencia : identificacao === "Descricao" ? l.nome : "Produto";
      const falta = l.saldo <= 0 ? `${produto} sem estoque no tamanho ${l.tamanho}.` : `${produto} com só ${l.saldo} em estoque no tamanho ${l.tamanho}.`;
      if (permitirSaldoNegativo) return `${falta} O estoque ficará em ${l.saldo - l.quantidade}.`;
      return l.saldo <= 0 ? `${falta} Não é possível registrar.` : `${falta} Reduza para ${l.saldo} ou menos para registrar.`;
    });
}
