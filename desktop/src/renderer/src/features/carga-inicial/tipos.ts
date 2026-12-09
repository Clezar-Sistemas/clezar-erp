import type { components } from "@comum/api/schema";

export type TipoDeCarga = components["schemas"]["TipoDeCarga"];

export interface DescricaoDaCarga {
  tipo: TipoDeCarga;
  rotulo: string;
  obrigatorias: string[];
  opcionais: string[];
  exemplo: string[];
  aviso: string;
}

/** Na ordem de importar: quem é citado vem antes de quem cita (os produtos, em "Importar produtos", antes de tudo). */
export const CARGAS: DescricaoDaCarga[] = [
  {
    tipo: "Clientes",
    rotulo: "Clientes",
    obrigatorias: ["nome"],
    opcionais: ["documento", "telefone", "email", "cep", "logradouro", "numero", "complemento", "bairro", "cidade", "uf", "observacao"],
    exemplo: ["Maria da Silva", "", "47999990000"],
    aviso: "Nome que já está cadastrado é recusado: cadastre homônimos pela tela.",
  },
  {
    tipo: "Revendedores",
    rotulo: "Revendedores",
    obrigatorias: ["nome"],
    opcionais: ["documento", "telefone", "email", "cep", "logradouro", "numero", "complemento", "bairro", "cidade", "uf", "observacao", "comissao"],
    exemplo: ["Rosa Souza", "", "47988880000"],
    aviso: "A comissão é o percentual padrão do revendedor.",
  },
  {
    tipo: "ContasAReceber",
    rotulo: "Contas a receber em aberto",
    obrigatorias: ["descricao", "valor", "vencimento"],
    opcionais: ["cliente", "revendedor", "emissao", "observacao"],
    exemplo: ["Saldo do pedido antigo", "150,00", "10/01/2027", "Maria da Silva"],
    aviso: "Uma linha por parcela que falta receber, com o cliente ou o revendedor já cadastrado.",
  },
  {
    tipo: "ContasAPagar",
    rotulo: "Contas a pagar em aberto",
    obrigatorias: ["descricao", "valor", "vencimento", "categoria"],
    opcionais: ["fornecedor", "emissao", "observacao"],
    exemplo: ["Tecido de novembro", "980,00", "15/01/2027", "Matéria-prima"],
    aviso: "Uma linha por parcela que falta pagar. A categoria financeira e o fornecedor precisam estar cadastrados.",
  },
  {
    tipo: "Fichas",
    rotulo: "Fichas abertas",
    obrigatorias: ["revendedor", "data_envio", "referencia", "tamanho", "quantidade"],
    opcionais: ["prazo_acerto", "comissao", "observacao"],
    exemplo: ["Rosa Souza", "01/11/2026", "PJ-001", "M", "4"],
    aviso: "Uma linha por tamanho. Não conte no estoque as peças que estão com o revendedor: o saldo não muda. O preço é o de atacado atual.",
  },
  {
    tipo: "Encomendas",
    rotulo: "Encomendas não entregues",
    obrigatorias: ["cliente", "data_pedido", "previsao", "referencia", "tamanho", "quantidade"],
    opcionais: ["preco", "sinal", "meio_do_sinal", "observacao"],
    exemplo: ["Maria da Silva", "01/11/2026", "20/01/2027", "PJ-001", "M", "2", "89,90", "50,00", "PIX"],
    aviso: "Uma linha por tamanho; sinal, previsão e observação vão na primeira linha. O sinal entra como recebido na data do pedido: informe o saldo inicial da conta sem ele.",
  },
];

/** O cabeçalho (obrigatórias e depois opcionais) e uma linha de exemplo. */
export function linhasDoModelo(carga: DescricaoDaCarga): string[][] {
  const colunas = [...carga.obrigatorias, ...carga.opcionais];
  return [colunas, colunas.map((_, i) => carga.exemplo[i] ?? "")];
}
