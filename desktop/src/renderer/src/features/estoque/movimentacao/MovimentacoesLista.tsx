import { TelaDeListagem } from "@/app/TelaDeListagem";
import { TextoComVinculos } from "@/app/TextoComVinculos";
import type { ColunaGrid } from "@/shared/grid/logica";
import { carregarMovimentacoes, type MovimentacaoResumo, type TipoDeMovimentacao } from "./api";

const ROTULOS: Record<TipoDeMovimentacao, string> = { EstoqueInicial: "Estoque inicial", Entrada: "Entrada", Saida: "Saída", Devolucao: "Devolução", Ajuste: "Ajuste" };
const TIPOS = (Object.keys(ROTULOS) as TipoDeMovimentacao[]).map((valor) => ({ valor, rotulo: ROTULOS[valor] }));

const quando = (data: string) => new Date(data).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

const COLUNAS: ColunaGrid<MovimentacaoResumo>[] = [
  { id: "data", titulo: "Data", celula: (m) => quando(m.data), larguraPadrao: 150, ordenavel: true },
  { id: "referencia", titulo: "Referência", celula: (m) => m.referencia, larguraPadrao: 130, ordenavel: true, filtro: { tipo: "texto" } },
  { id: "produto", titulo: "Produto", celula: (m) => m.produto, larguraPadrao: 240, filtro: { tipo: "texto" } },
  { id: "tamanho", titulo: "Tamanho", celula: (m) => m.tamanho, larguraPadrao: 90 },
  { id: "tipo", titulo: "Tipo", celula: (m) => ROTULOS[m.tipo], larguraPadrao: 130, ordenavel: true, filtro: { tipo: "selecao", opcoes: TIPOS } },
  { id: "quantidade", titulo: "Quantidade", celula: (m) => (Number(m.quantidade) > 0 ? `+${m.quantidade}` : String(m.quantidade)), larguraPadrao: 110, ordenavel: true, alinharDireita: true },
  // O servidor guarda o saldo depois e a variação (com sinal): o de antes é a diferença.
  { id: "saldoAntes", titulo: "Saldo antes", celula: (m) => Number(m.saldoApos) - Number(m.quantidade), larguraPadrao: 110, alinharDireita: true },
  { id: "saldoApos", titulo: "Saldo depois", celula: (m) => m.saldoApos, larguraPadrao: 120, alinharDireita: true },
  { id: "observacao", titulo: "Justificativa", celula: (m) => <TextoComVinculos texto={m.observacao ?? ""} />, larguraPadrao: 260 },
];

/** O histórico do estoque, do lançamento mais novo para o mais antigo. Só consulta: o que foi lançado não se edita. */
export function MovimentacoesLista() {
  return <TelaDeListagem nome="Movimentações de estoque" colunas={COLUNAS} carregar={carregarMovimentacoes} idDaLinha={(m) => m.id} mensagemVazia="Nenhuma movimentação ainda." />;
}
