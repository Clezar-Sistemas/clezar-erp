import { ListaDeCadastro } from "@/app/ListaDeCadastro";
import { RotasDeCadastro } from "@/app/RotasDeCadastro";
import type { ColunaGrid } from "@/shared/grid/logica";
import { alterarSituacaoDoModelo, carregarModelos, type ModeloResumo } from "./api";
import { CADASTRO_DE_MODELOS } from "./cadastro";
import { EditorDeModelo } from "./editor/EditorDeModelo";

const SIM_NAO = [{ valor: "true", rotulo: "Sim" }, { valor: "false", rotulo: "Não" }];

// Os `id` são os nomes que o servidor publica para ordenar e filtrar (ver CadastroComNomeService).
const COLUNAS: ColunaGrid<ModeloResumo>[] = [
  { id: "nome", titulo: "Nome", celula: (m) => m.nome, larguraPadrao: 320, ordenavel: true, filtro: { tipo: "texto" } },
  { id: "ativo", titulo: "Ativo", celula: (m) => (m.ativo ? "Sim" : "Não"), ordenavel: true, agrupavel: true, filtro: { tipo: "selecao", opcoes: SIM_NAO, emPilulas: true } },
];

export function ModelosRotas() {
  const raiz = CADASTRO_DE_MODELOS.raiz;
  return (
    <RotasDeCadastro
      raiz={raiz}
      lista={<ListaDeCadastro textos={CADASTRO_DE_MODELOS} raiz={raiz} colunas={COLUNAS} carregar={carregarModelos} alterarSituacao={alterarSituacaoDoModelo} />}
      // A key recomeça o editor quando a rota passa a ser de outro modelo.
      formulario={({ id, duplicar }) => <EditorDeModelo key={`${id}-${duplicar}`} id={id} duplicar={duplicar} />}
    />
  );
}
