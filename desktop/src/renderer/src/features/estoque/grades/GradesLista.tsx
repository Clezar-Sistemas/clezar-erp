import { filtroDeSituacao, type ColunaGrid } from "@/shared/grid/logica";
import { ListaDeCadastro } from "@/app/ListaDeCadastro";
import { alterarSituacaoDaGrade, carregarGrades, type GradeResumo } from "./api";
import { CADASTRO_DE_GRADES } from "./cadastro";


// Os `id` de nome e ativo são os nomes que o servidor publica para ordenar e filtrar (ver GradeService).
const COLUNAS: ColunaGrid<GradeResumo>[] = [
  { id: "nome", titulo: "Grade", celula: (g) => g.nome, larguraPadrao: 240, ordenavel: true },
  { id: "tamanhos", titulo: "Tamanhos", celula: (g) => g.tamanhos.join(" · "), larguraPadrao: 360 },
  { id: "ativo", titulo: "Ativo", celula: (g) => (g.ativo ? "Sim" : "Não"), ordenavel: true, agrupavel: true, filtro: filtroDeSituacao("feminino") },
];

export function GradesLista() {
  return <ListaDeCadastro textos={CADASTRO_DE_GRADES} raiz={CADASTRO_DE_GRADES.raiz} colunas={COLUNAS} carregar={carregarGrades} alterarSituacao={alterarSituacaoDaGrade} />;
}
