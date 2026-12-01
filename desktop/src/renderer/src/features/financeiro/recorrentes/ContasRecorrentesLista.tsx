import type { ColunaGrid } from "@/shared/grid/logica";
import { ListaDeCadastro } from "@/app/ListaDeCadastro";
import { formatarData } from "@/shared/lib/formatos";
import { reais } from "@/features/financeiro/titulos/valores";
import { alterarSituacaoDeContaRecorrente, carregarContasRecorrentes, type ContaRecorrenteResumo } from "./api";
import { CADASTRO_DE_CONTAS_RECORRENTES } from "./cadastro";

const SIM_NAO = [{ valor: "true", rotulo: "Sim" }, { valor: "false", rotulo: "Não" }];

/** "novembro de 2026" a partir de uma data: só o mês importa nessas colunas. */
const mes = (data: string) => formatarData(data).slice(3);

// Os `id` são os nomes que o servidor publica para ordenar e filtrar (ver ContaRecorrenteService).
const COLUNAS: ColunaGrid<ContaRecorrenteResumo>[] = [
  { id: "nome", titulo: "Conta", celula: (c) => c.nome, larguraPadrao: 240, ordenavel: true, filtro: { tipo: "texto" } },
  { id: "valor", titulo: "Valor", celula: (c) => reais(c.valor), larguraPadrao: 130, ordenavel: true, alinharDireita: true },
  { id: "dia", titulo: "Vence no dia", celula: (c) => c.diaDoVencimento, larguraPadrao: 120, ordenavel: true, alinharDireita: true },
  { id: "categoria", titulo: "Categoria", celula: (c) => c.categoria, larguraPadrao: 220, ordenavel: true },
  { id: "fornecedor", titulo: "Fornecedor", celula: (c) => c.fornecedor ?? "", larguraPadrao: 200 },
  { id: "inicio", titulo: "Começa em", celula: (c) => mes(c.inicio), larguraPadrao: 120 },
  { id: "fim", titulo: "Termina em", celula: (c) => (c.fim ? mes(c.fim) : ""), larguraPadrao: 120 },
  { id: "ultima", titulo: "Gerada até", celula: (c) => (c.ultimaCompetencia ? mes(c.ultimaCompetencia) : ""), larguraPadrao: 120 },
  { id: "ativo", titulo: "Ativo", celula: (c) => (c.ativo ? "Sim" : "Não"), ordenavel: true, agrupavel: true, filtro: { tipo: "selecao", opcoes: SIM_NAO, emPilulas: true } },
];

export function ContasRecorrentesLista() {
  return (
    <ListaDeCadastro
      textos={CADASTRO_DE_CONTAS_RECORRENTES}
      raiz={CADASTRO_DE_CONTAS_RECORRENTES.raiz}
      colunas={COLUNAS}
      carregar={carregarContasRecorrentes}
      alterarSituacao={alterarSituacaoDeContaRecorrente}
    />
  );
}
