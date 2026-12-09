import type { components } from "@comum/api/schema";

/** O tamanho de um produto como o PDV mostra: o SKU e o saldo. */
export interface TamanhoParaPdv {
  skuId: string;
  tamanho: string;
  saldo: number | string;
  /** O preço deste tamanho, quando difere do produto (preço por tamanho); sem ele vale o do produto. */
  precoVarejo?: number | string;
  precoAtacado?: number | string;
}

/** O produto como a busca do PDV (vendas, fichas, encomendas) precisa: preços, foto e o saldo de cada tamanho. */
export interface ProdutoParaPdv {
  produtoId: string;
  referencia: string;
  nome: string;
  imagemUrl: string | null;
  precoVarejo: number | string;
  precoAtacado: number | string;
  tamanhos: TamanhoParaPdv[];
}

// O gerador do contrato às vezes marca o enum como anulável, conforme a ordem em que encontra os tipos: aqui a bandeira é sempre uma das listadas.
export type BandeiraDeCartao = NonNullable<components["schemas"]["BandeiraDeCartao"]>;

/** O meio de pagamento como o PDV precisa: o nome, o tipo (para saber se é cartão) e se aceita parcelas. */
export interface MeioParaPdv {
  id: string;
  nome: string;
  tipo: string;
  aceitaParcelas: boolean;
  ativo: boolean;
  /** "Cliente" = a taxa do cartão é somada ao que o cliente paga (só onde o documento repassa a taxa). */
  quemPagaATaxa?: string;
}

/** Um pagamento em edição. `valor` em centavos; `parcelas` como texto até conferir. */
export interface PagamentoEmEdicao {
  chave: string;
  meioId: string;
  valor: number;
  parcelas: string;
  bandeira: BandeiraDeCartao;
}

export const pagamentoEmBranco = (valor: number): PagamentoEmEdicao => ({ chave: crypto.randomUUID(), meioId: "", valor, parcelas: "1", bandeira: "Qualquer" });

/** Quanto falta pagar (positivo) ou sobra (negativo). */
export const restanteDosPagamentos = (total: number, pagamentos: PagamentoEmEdicao[]) => total - pagamentos.reduce((soma, p) => soma + p.valor, 0);
