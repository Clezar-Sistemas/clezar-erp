import { ListaDeCadastro } from "@/app/ListaDeCadastro";
import { RotasDeCadastro } from "@/app/RotasDeCadastro";
import type { AcaoDaGrid } from "@/shared/grid/DataGrid";
import type { ColunaGrid } from "@/shared/grid/logica";
import { IconeDocumento, IconeEnviar } from "@/shared/ui/icones";
import { useNotificar } from "@/shared/ui/Toasts";
import { BotoesDeArquivo } from "./arquivo/BotoesDeArquivo";
import { exportarModelo, exportarParaIa } from "./arquivo/transferencia";
import { alterarSituacaoDoModelo, carregarModelos, type ModeloResumo } from "./api";
import { CADASTRO_DE_MODELOS } from "./cadastro";
import { EditorDeModelo } from "./editor/EditorDeModelo";

const SIM_NAO = [{ valor: "true", rotulo: "Sim" }, { valor: "false", rotulo: "Não" }];

// Os `id` são os nomes que o servidor publica para ordenar e filtrar (ver CadastroComNomeService).
const COLUNAS: ColunaGrid<ModeloResumo>[] = [
  { id: "nome", titulo: "Nome", celula: (m) => m.nome, larguraPadrao: 320, ordenavel: true, filtro: { tipo: "texto" } },
  { id: "ativo", titulo: "Ativo", celula: (m) => (m.ativo ? "Sim" : "Não"), ordenavel: true, agrupavel: true, filtro: { tipo: "selecao", opcoes: SIM_NAO, emPilulas: true } },
];

function Lista() {
  const raiz = CADASTRO_DE_MODELOS.raiz;
  const notificar = useNotificar();
  const exportar = async (baixado: Promise<boolean>) => {
    if (!(await baixado)) notificar({ tipo: "erro", texto: "Não foi possível exportar o modelo." });
  };
  const acoes = (m: ModeloResumo): AcaoDaGrid[] => [
    { id: "exportar", rotulo: `Exportar ${m.nome}`, rotuloDoMenu: "Exportar", icone: <IconeEnviar />, aoClicar: () => void exportar(exportarModelo(m.id)) },
    { id: "exportar-ia", rotulo: `Exportar ${m.nome} para IA`, rotuloDoMenu: "Exportar para IA", icone: <IconeDocumento />, aoClicar: () => void exportar(exportarParaIa(m.id)) },
  ];
  return <ListaDeCadastro textos={CADASTRO_DE_MODELOS} raiz={raiz} colunas={COLUNAS} carregar={carregarModelos} alterarSituacao={alterarSituacaoDoModelo} acoesExtras={acoes} extrasDaBarra={<BotoesDeArquivo />} />;
}

export function ModelosRotas() {
  return (
    <RotasDeCadastro
      raiz={CADASTRO_DE_MODELOS.raiz}
      lista={<Lista />}
      // A key recomeça o editor quando a rota passa a ser de outro modelo.
      formulario={({ id, duplicar }) => <EditorDeModelo key={`${id}-${duplicar}`} id={id} duplicar={duplicar} />}
    />
  );
}
