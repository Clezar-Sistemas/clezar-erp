import { useMemo } from "react";
import { TelaDeListagem } from "@/app/TelaDeListagem";
import { TextoComVinculos } from "@/app/TextoComVinculos";
import type { ColunaGrid } from "@/shared/grid/logica";
import { formatarData } from "@/shared/lib/formatos";
import { useOpcoesDoCadastro } from "@/shared/form/useOpcoesDoCadastro";
import { cn } from "@/shared/lib/utils";
import { carregarContasBancarias } from "@/features/financeiro/contas/api";
import { reais } from "@/features/financeiro/titulos/valores";
import { carregarExtrato, type Lancamento, type TipoDeLancamento } from "./api";

const ROTULOS: Record<TipoDeLancamento, string> = { Baixa: "Baixa de título", Estorno: "Estorno de baixa", Transferencia: "Transferência", Ajuste: "Ajuste", Devolucao: "Devolução de venda" };
const TIPOS = (Object.keys(ROTULOS) as TipoDeLancamento[]).map((valor) => ({ valor, rotulo: ROTULOS[valor] }));

function colunas(contas: { valor: string; rotulo: string }[]): ColunaGrid<Lancamento>[] {
  return [
    { id: "data", titulo: "Data", celula: (l) => formatarData(l.data), larguraPadrao: 120, ordenavel: true, filtro: { tipo: "periodo" } },
    { id: "conta", titulo: "Conta", celula: (l) => l.conta, larguraPadrao: 200, ordenavel: true, filtro: { tipo: "selecao", opcoes: contas } },
    { id: "tipo", titulo: "Tipo", celula: (l) => ROTULOS[l.tipo], larguraPadrao: 150, filtro: { tipo: "selecao", opcoes: TIPOS } },
    { id: "descricao", titulo: "Descrição", celula: (l) => <TextoComVinculos texto={l.descricao} />, larguraPadrao: 340 },
    {
      id: "valor",
      titulo: "Valor",
      // Entrada em verde e saída em vermelho, com o sinal: a cor sozinha não basta.
      celula: (l) => <span className={cn("tabular-nums", Number(l.valor) < 0 ? "text-perigo" : "text-sucesso")}>{Number(l.valor) > 0 ? `+${reais(l.valor)}` : reais(l.valor)}</span>,
      larguraPadrao: 150,
      ordenavel: true,
      alinharDireita: true,
    },
  ];
}

/** O extrato das contas, do lançamento mais novo para o mais antigo. Só consulta: o que foi lançado não se edita (corrige-se com um ajuste). */
export function ExtratoLista() {
  const contas = useOpcoesDoCadastro(carregarContasBancarias, "", null, "financeiro/contas", "as contas");
  const colunasComContas = useMemo(() => colunas(contas.opcoes.map((o) => ({ valor: o.valor, rotulo: o.rotulo }))), [contas.opcoes]);
  return <TelaDeListagem nome="Extrato das contas" colunas={colunasComContas} carregar={carregarExtrato} idDaLinha={(l) => l.id} mensagemVazia="Nenhum lançamento ainda." />;
}
