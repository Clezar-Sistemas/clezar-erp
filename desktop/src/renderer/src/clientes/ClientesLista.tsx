import { Button } from "@/components/ui/button";
import { DataGrid } from "@/grid/DataGrid";
import type { ColunaGrid } from "@/grid/logica";
import { useAtalho } from "@/lib/atalhos";
import { formatarDocumento, formatarTelefone } from "@/lib/documentos";
import { useNavegacao } from "@/lib/navegacao";
import { carregarClientes, type ClienteResumo } from "./api";

const SIM_NAO = [{ valor: "true", rotulo: "Sim" }, { valor: "false", rotulo: "Não" }];

// Os `id` são os nomes que o servidor publica para ordenar e filtrar (ver ClienteService).
const COLUNAS: ColunaGrid<ClienteResumo>[] = [
  { id: "nome", titulo: "Nome", celula: (c) => c.nome, ordenavel: true, filtro: { tipo: "texto" } },
  { id: "documento", titulo: "CPF/CNPJ", celula: (c) => formatarDocumento(c.documento) || "—" },
  { id: "telefone", titulo: "Telefone", celula: (c) => (c.telefone ? formatarTelefone(c.telefone) : "—") },
  { id: "cidade", titulo: "Cidade", celula: (c) => (c.cidade ? `${c.cidade}${c.uf ? `/${c.uf}` : ""}` : "—"), ordenavel: true, filtro: { tipo: "texto" } },
  {
    id: "tipoDePreco",
    titulo: "Preço",
    celula: (c) => (c.tipoDePreco === "Atacado" ? "Atacado" : "Varejo"),
    filtro: { tipo: "selecao", opcoes: [{ valor: "Varejo", rotulo: "Varejo" }, { valor: "Atacado", rotulo: "Atacado" }] },
  },
  { id: "ehRevendedora", titulo: "Revendedora", celula: (c) => (c.ehRevendedora ? "Sim" : "Não"), filtro: { tipo: "selecao", opcoes: SIM_NAO } },
  { id: "ativo", titulo: "Ativo", celula: (c) => (c.ativo ? "Sim" : "Não"), filtro: { tipo: "selecao", opcoes: SIM_NAO } },
];

export function ClientesLista() {
  const { abrir } = useNavegacao();
  useAtalho({ teclas: "mod+n", descricao: "Novo cliente", acao: () => void abrir("cadastros/clientes/novo") });

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold">Clientes</h1>
          <p className="text-sm text-suave">Inclui as revendedoras. Clique duas vezes, ou use Enter, para abrir um cadastro em outra aba.</p>
        </div>
        <Button onClick={() => void abrir("cadastros/clientes/novo")}>Novo cliente</Button>
      </header>
      <DataGrid
        chave="clientes"
        titulo="Clientes"
        colunas={COLUNAS}
        carregar={carregarClientes}
        idDaLinha={(c) => c.id}
        aoAbrir={(c) => void abrir(`cadastros/clientes/${c.id}`)}
        filtrosIniciais={{ ativo: "true" }}
        mensagemVazia="Nenhum cliente cadastrado ainda. Use “Novo cliente” para começar."
      />
    </div>
  );
}
