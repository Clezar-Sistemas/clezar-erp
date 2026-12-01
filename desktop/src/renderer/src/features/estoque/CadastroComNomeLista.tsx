import type { ColunaGrid } from "@/shared/grid/logica";
import type { CadastroComNome, RegistroResumo } from "./cadastro";
import { ListaDeCadastro } from "@/app/ListaDeCadastro";

const SIM_NAO = [{ valor: "true", rotulo: "Sim" }, { valor: "false", rotulo: "Não" }];

// Os `id` são os nomes que o servidor publica para ordenar e filtrar (ver CadastroComNomeService).
const COLUNAS: ColunaGrid<RegistroResumo>[] = [
  { id: "nome", titulo: "Nome", celula: (r) => r.nome, larguraPadrao: 320, ordenavel: true, filtro: { tipo: "texto" } },
  { id: "ativo", titulo: "Ativo", celula: (r) => (r.ativo ? "Sim" : "Não"), ordenavel: true, agrupavel: true, filtro: { tipo: "selecao", opcoes: SIM_NAO, emPilulas: true } },
];

export function CadastroComNomeLista({ cadastro }: { cadastro: CadastroComNome }) {
  return <ListaDeCadastro textos={cadastro} raiz={cadastro.raiz} colunas={COLUNAS} carregar={cadastro.carregar} alterarSituacao={cadastro.alterarSituacao} />;
}
