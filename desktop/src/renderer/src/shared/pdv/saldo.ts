import type { components } from "@comum/api/schema";

/**
 * O PDV mostra o que está livre: o saldo menos o separado em encomendas.
 */
export function comSaldoLivre<P extends { tamanhos: { skuId: string; saldo: number | string; reservado?: number | string }[] }>(produtos: P[]): P[] {
  return produtos.map((p) => ({
    ...p,
    tamanhos: p.tamanhos.map((t) => ({ ...t, saldo: Number(t.saldo) - Number(t.reservado ?? 0), reservado: 0 })),
  }));
}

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
 * Os avisos de saldo para o toast: uma mensagem por linha cuja quantidade acabou de passar do que há em estoque (as que já estavam assim,
 * sem mudar, não avisam de novo). O que vai acontecer fica numa segunda linha (quebra após o ponto). `permitirSaldoNegativo` é a configuração da empresa: muda só o que a frase diz que vai acontecer.
 */
export function avisosDeSaldoPorLinha(antes: LinhaComSaldo[], depois: LinhaComSaldo[], permitirSaldoNegativo: boolean, identificacao: IdentificacaoNoAviso = "Referencia"): { chave: string; texto: string }[] {
  const quantidadeAntes = new Map(antes.map((l) => [l.chave, l.quantidade]));
  return depois
    .filter((l) => l.quantidade > l.saldo && quantidadeAntes.get(l.chave) !== l.quantidade)
    .map((l) => ({ chave: `saldo:${l.chave}`, texto: textoDoAviso(l, permitirSaldoNegativo, identificacao) }));
}

function textoDoAviso(l: LinhaComSaldo, permitirSaldoNegativo: boolean, identificacao: IdentificacaoNoAviso): string {
  const produto = identificacao === "Referencia" ? l.referencia : identificacao === "Descricao" ? l.nome : "Produto";
  const falta = l.saldo <= 0 ? `${produto} sem estoque no tamanho ${l.tamanho}.` : `${produto} com só ${l.saldo} em estoque no tamanho ${l.tamanho}.`;
  if (permitirSaldoNegativo) return `${falta}\nO estoque ficará em ${l.saldo - l.quantidade}.`;
  return l.saldo <= 0 ? `${falta}\nNão é possível registrar.` : `${falta}\nReduza para ${l.saldo} ou menos para registrar.`;
}

/** Só os textos (um por linha do carrinho que passou do saldo). */
export function avisosDeSaldo(antes: LinhaComSaldo[], depois: LinhaComSaldo[], permitirSaldoNegativo: boolean, identificacao: IdentificacaoNoAviso = "Referencia"): string[] {
  return avisosDeSaldoPorLinha(antes, depois, permitirSaldoNegativo, identificacao).map((a) => a.texto);
}

/**
 * O que impede de registrar por falta de saldo: só quando a empresa não permite vender sem estoque. É o mesmo que o servidor recusaria
 * no fim; dizer já evita a pessoa preencher tudo para só então descobrir. Nada quando a configuração ainda não chegou.
 */
export function motivoDeSaldoInsuficiente(linhas: LinhaComSaldo[], permitirSaldoNegativo: boolean | undefined, identificacao: IdentificacaoNoAviso = "Referencia"): string | undefined {
  if (permitirSaldoNegativo !== false) return undefined;
  const l = linhas.find((x) => x.quantidade > x.saldo);
  if (!l) return undefined;
  const produto = identificacao === "Referencia" ? l.referencia : identificacao === "Descricao" ? l.nome : "Produto";
  return l.saldo <= 0 ? `${produto} sem estoque no tamanho ${l.tamanho}. Remova o item.` : `${produto} com só ${l.saldo} em estoque no tamanho ${l.tamanho}. Reduza a quantidade.`;
}
