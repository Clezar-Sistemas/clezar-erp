import { TelaDeListagem } from "@/components/TelaDeListagem";
import type { ColunaGrid } from "@/grid/logica";
import { formatarDocumento, formatarTelefone } from "@/lib/documentos";
import { carregarClientes, type ClienteResumo } from "./api";

const SIM_NAO = [{ valor: "true", rotulo: "Sim" }, { valor: "false", rotulo: "Não" }];

// Os `id` são os nomes que o servidor publica para ordenar e filtrar (ver ClienteService).
const COLUNAS: ColunaGrid<ClienteResumo>[] = [
  { id: "nome", titulo: "Nome", celula: (c) => c.nome, ordenavel: true, filtro: { tipo: "texto" } },
  { id: "documento", titulo: "CPF/CNPJ", celula: (c) => formatarDocumento(c.documento) || "—", ordenavel: true },
  { id: "telefone", titulo: "Telefone", celula: (c) => (c.telefone ? formatarTelefone(c.telefone) : "—"), ordenavel: true },
  { id: "cidade", titulo: "Cidade", celula: (c) => (c.cidade ? `${c.cidade}${c.uf ? `/${c.uf}` : ""}` : "—"), ordenavel: true, filtro: { tipo: "texto" } },
  {
    id: "tipoDePreco",
    titulo: "Preço",
    celula: (c) => (c.tipoDePreco === "Atacado" ? "Atacado" : "Varejo"),
    ordenavel: true,
    filtro: { tipo: "selecao", opcoes: [{ valor: "Varejo", rotulo: "Varejo" }, { valor: "Atacado", rotulo: "Atacado" }] },
  },
  { id: "ehRevendedora", titulo: "Revendedora", celula: (c) => (c.ehRevendedora ? "Sim" : "Não"), ordenavel: true, filtro: { tipo: "selecao", opcoes: SIM_NAO } },
  { id: "ativo", titulo: "Ativo", celula: (c) => (c.ativo ? "Sim" : "Não"), ordenavel: true, filtro: { tipo: "selecao", opcoes: SIM_NAO } },
];

export function ClientesLista() {
  return (
    <TelaDeListagem
      nome="Clientes"
      colunas={COLUNAS}
      carregar={carregarClientes}
      idDaLinha={(c) => c.id}
      rotaDaLinha={(c) => `cadastros/clientes/${c.id}`}
      novo={{ rotulo: "Novo cliente", rota: "cadastros/clientes/novo" }}
      filtrosIniciais={{ ativo: "true" }}
    />
  );
}
