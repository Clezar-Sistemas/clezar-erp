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
  /** Recebido na hora = não aguarda conciliação; então precisa de uma conta em que o dinheiro cai. */
  aguardaConciliacao?: boolean;
  /** Nome da conta em que o dinheiro cai (vazio: nenhuma configurada). */
  contaBancaria?: string | null;
  /** A operadora do cartão: quando há, é ela quem paga (o cliente continua sendo quem comprou). */
  operadora?: string | null;
}

/**
 * Por que este meio não pode ser usado agora (o mesmo que o servidor recusaria só no fim), ou nada se pode. Conferir já na escolha
 * evita a pessoa preencher tudo para só então descobrir. `repassaTaxa`: o documento sabe cobrar do cliente a taxa do cartão.
 */
export function motivoDoMeioIndisponivel(meio: MeioParaPdv | undefined, repassaTaxa = true): string | undefined {
  if (!meio) return undefined;
  if (!meio.ativo) return "Meio desativado.";
  if (meio.aguardaConciliacao === false && !meio.contaBancaria) return "Sem conta de destino: configure no cadastro do meio.";
  if (!repassaTaxa && meio.quemPagaATaxa === "Cliente" && (meio.tipo === "CartaoDeCredito" || meio.tipo === "CartaoDeDebito")) return "A taxa deste cartão é do cliente, e o sinal ainda não trata isso.";
  return undefined;
}

/** Um pagamento em edição. `valor` em centavos; `parcelas` como texto até conferir. */
export interface PagamentoEmEdicao {
  chave: string;
  meioId: string;
  valor: number;
  parcelas: string;
  bandeira: BandeiraDeCartao;
  /** Troco devolvido neste pagamento em dinheiro (centavos). O `valor` já é o líquido. */
  troco?: number;
}

export const pagamentoEmBranco = (valor: number): PagamentoEmEdicao => ({ chave: crypto.randomUUID(), meioId: "", valor, parcelas: "1", bandeira: "Qualquer" });

export const trocoDosPagamentos = (pagamentos: PagamentoEmEdicao[]) => pagamentos.reduce((soma, p) => soma + (p.troco ?? 0), 0);

/** Quanto falta pagar (positivo) ou sobra (negativo). */
export const restanteDosPagamentos = (total: number, pagamentos: PagamentoEmEdicao[]) => total - pagamentos.reduce((soma, p) => soma + p.valor, 0);

/** O primeiro pagamento cujo meio não pode ser usado, como frase pronta ("Aaaa: Sem conta de destino..."), ou nada. */
export function motivoDosMeios(pagamentos: PagamentoEmEdicao[], meios: MeioParaPdv[], repassaTaxa = true): string | undefined {
  for (const p of pagamentos) {
    const meio = meios.find((m) => m.id === p.meioId);
    const motivo = motivoDoMeioIndisponivel(meio, repassaTaxa);
    if (meio && motivo) return `${meio.nome}: ${motivo}`;
  }
  return undefined;
}

/** O servidor aceita de 1 a 24 parcelas e no máximo 10 pagamentos por documento. */
export const MAXIMO_DE_PARCELAS = 24;
export const MAXIMO_DE_PAGAMENTOS = 10;
/** Só dígitos, até 24. */
export function limitarParcelas(texto: string): string {
  const n = texto.replace(/\D/g, "").slice(0, 2);
  return n === "" ? "" : String(Math.min(Number(n), MAXIMO_DE_PARCELAS));
}

export const BANDEIRAS: { valor: BandeiraDeCartao; rotulo: string }[] = [
  { valor: "Qualquer", rotulo: "Qualquer / não informada" },
  { valor: "Visa", rotulo: "Visa" },
  { valor: "Mastercard", rotulo: "Mastercard" },
  { valor: "Elo", rotulo: "Elo" },
  { valor: "Hipercard", rotulo: "Hipercard" },
  { valor: "Amex", rotulo: "American Express" },
  { valor: "Outras", rotulo: "Outras" },
];
