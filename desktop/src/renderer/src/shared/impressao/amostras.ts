import type { DocumentoImpresso } from "./documento";
import type { TipoDeDocumento } from "./espelho";

const ITENS = {
  colunas: [{ titulo: "Produto" }, { titulo: "Tamanho" }, { titulo: "Qtd.", numero: true }, { titulo: "Preço", numero: true }, { titulo: "Total", numero: true }],
  linhas: [
    ["REF-00001 · Pijama longo", "M", "2", "R$ 89,90", "R$ 179,80"],
    ["REF-00002 · Pijama curto", "G", "1", "R$ 69,90", "R$ 69,90"],
  ],
  totais: [["Total", "R$ 249,70"]] as [string, string][],
};

/** Documentos de exemplo, para desenhar um espelho sem ter uma venda na mão. */
export const AMOSTRAS: Record<TipoDeDocumento, DocumentoImpresso> = {
  venda: { tipo: "venda", titulo: "Recibo VEN-00001", campos: [["Cliente", "Maria da Silva"], ["Data", "09/12/2026"], ["Pagamento", "Pix R$ 249,70 (recebido)"]], ...ITENS, observacao: "Entregar embrulhado.", rodape: "Este recibo não é documento fiscal." },
  encomenda: { tipo: "encomenda", titulo: "Pedido ENC-00001", campos: [["Cliente", "Maria da Silva"], ["Data", "09/12/2026"], ["Previsão", "20/12/2026"]], ...ITENS, observacao: "Retirada na loja.", assinatura: "Maria da Silva" },
  ficha: { tipo: "ficha", titulo: "Romaneio FIC-00001", campos: [["Revendedor", "João Souza"], ["Data", "09/12/2026"], ["Acerto previsto", "09/01/2027"]], ...ITENS, assinatura: "João Souza" },
  relatorio: {
    tipo: "relatorio",
    titulo: "Clientes",
    campos: [],
    colunas: [{ titulo: "Nome" }, { titulo: "Cidade" }, { titulo: "Compras", numero: true }],
    linhas: [["Maria da Silva", "Blumenau", "R$ 1.250,00"], ["João Souza", "Gaspar", "R$ 430,00"]],
    totais: [["Registros", "2"]],
  },
};
