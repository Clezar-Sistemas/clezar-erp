/** O que foi digitado para um tamanho, e o saldo que a tela mostrava naquela hora. Vazio é "não contei". */
export interface Contado {
  texto: string;
  visto: number;
}

export type Contagem = Record<string, Contado>;

export function anotar(contagem: Contagem, skuId: string, texto: string, saldo: number): Contagem {
  const novo = { ...contagem };
  const digitos = texto.replace(/\D/g, "").slice(0, 6);
  if (digitos === "") delete novo[skuId];
  else novo[skuId] = { texto: digitos, visto: saldo };
  return novo;
}

export function itensContados(contagem: Contagem) {
  return Object.entries(contagem).map(([skuId, c]) => ({ skuId, contado: Number(c.texto), saldoVisto: c.visto }));
}

export function resumoDaContagem(contagem: Contagem) {
  const itens = itensContados(contagem);
  return {
    contados: itens.length,
    diferentes: itens.filter((i) => i.contado !== i.saldoVisto).length,
    aMais: itens.reduce((soma, i) => soma + Math.max(i.contado - i.saldoVisto, 0), 0),
    aMenos: itens.reduce((soma, i) => soma + Math.max(i.saldoVisto - i.contado, 0), 0),
  };
}
