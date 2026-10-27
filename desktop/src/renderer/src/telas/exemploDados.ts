import { ErroDeCarregamento } from "@/grid/DataGrid";
import { classificarResposta } from "@/lib/erros";
import type { PaginaGrid, ParamsGrid } from "@/grid/logica";

export interface ClienteExemplo {
  id: string;
  nome: string;
  cidade: string;
  tipo: "varejo" | "atacado";
  saldoEmCentavos: number;
}

const NOMES = ["Ana", "Bruno", "Carla", "Diego", "Elisa", "Fábio", "Gisele", "Hugo", "Inês", "João", "Karina", "Lucas"];
const SOBRENOMES = ["Silva", "Souza", "Oliveira", "Santos", "Lima", "Pereira", "Costa", "Ribeiro", "Almeida", "Nunes"];
const CIDADES = ["Curitiba", "Londrina", "Maringá", "Ponta Grossa", "Cascavel", "Joinville"];

export const CLIENTES: ClienteExemplo[] = Array.from({ length: 87 }, (_, i) => ({
  id: `c${i + 1}`,
  nome: `${NOMES[i % NOMES.length]} ${SOBRENOMES[(i * 7) % SOBRENOMES.length]}`,
  cidade: CIDADES[(i * 5) % CIDADES.length]!,
  tipo: i % 3 === 0 ? "atacado" : "varejo",
  saldoEmCentavos: ((i * 7919) % 250_000) + 1_000,
}));

const semAcento = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Simula o servidor: busca, filtros, ordenação e paginação no "lado de lá", com latência e cancelamento. */
export function listarClientes(params: ParamsGrid, sinal: AbortSignal, falhar = false): Promise<PaginaGrid<ClienteExemplo>> {
  return new Promise((resolve, reject) => {
    const espera = setTimeout(() => {
      if (falhar) {
        reject(new ErroDeCarregamento(classificarResposta(503, { title: "Não foi possível conectar ao servidor." })));
        return;
      }
      let itens = CLIENTES;
      const busca = semAcento(params.busca.trim());
      if (busca) itens = itens.filter((c) => semAcento(`${c.nome} ${c.cidade}`).includes(busca));
      for (const [coluna, valor] of Object.entries(params.filtros)) {
        if (coluna === "nome") itens = itens.filter((c) => semAcento(c.nome).includes(semAcento(valor)));
        if (coluna === "tipo") itens = itens.filter((c) => c.tipo === valor);
      }
      if (params.ordenar) {
        const { coluna, direcao } = params.ordenar;
        const fator = direcao === "asc" ? 1 : -1;
        itens = [...itens].sort((a, b) => {
          const va = coluna === "saldo" ? a.saldoEmCentavos : coluna === "cidade" ? a.cidade : a.nome;
          const vb = coluna === "saldo" ? b.saldoEmCentavos : coluna === "cidade" ? b.cidade : b.nome;
          return (typeof va === "number" ? va - (vb as number) : String(va).localeCompare(String(vb), "pt-BR")) * fator;
        });
      }
      const inicio = (params.pagina - 1) * params.tamanho;
      resolve({ itens: itens.slice(inicio, inicio + params.tamanho), total: itens.length });
    }, 250);
    sinal.addEventListener("abort", () => {
      clearTimeout(espera);
      reject(new DOMException("Cancelado", "AbortError"));
    });
  });
}
