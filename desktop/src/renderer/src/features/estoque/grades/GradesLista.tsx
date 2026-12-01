import type { ColunaGrid } from "@/shared/grid/logica";
import { ListaDeCadastro } from "@/app/ListaDeCadastro";
import { alterarSituacaoDaGrade, carregarGrades, type GradeResumo } from "./api";
import { CADASTRO_DE_GRADES } from "./cadastro";

const SIM_NAO = [{ valor: "true", rotulo: "Sim" }, { valor: "false", rotulo: "Não" }];

// Os `id` de nome e ativo são os nomes que o servidor publica para ordenar e filtrar (ver GradeService).
const COLUNAS: ColunaGrid<GradeResumo>[] = [
  { id: "nome", titulo: "Grade", celula: (g) => g.nome, larguraPadrao: 240, ordenavel: true, filtro: { tipo: "texto" } },
  { id: "tamanhos", titulo: "Tamanhos", celula: (g) => g.tamanhos.join(" · "), larguraPadrao: 360 },
  { id: "ativo", titulo: "Ativo", celula: (g) => (g.ativo ? "Sim" : "Não"), ordenavel: true, agrupavel: true, filtro: { tipo: "selecao", opcoes: SIM_NAO, emPilulas: true } },
];

export function GradesLista() {
  return <ListaDeCadastro textos={CADASTRO_DE_GRADES} raiz={CADASTRO_DE_GRADES.raiz} colunas={COLUNAS} carregar={carregarGrades} alterarSituacao={alterarSituacaoDaGrade} />;
}
