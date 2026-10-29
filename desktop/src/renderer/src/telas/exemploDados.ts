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

export type SituacaoDoPedido = "novo" | "producao" | "pronto" | "entregue";

export interface PedidoExemplo {
  id: string;
  numero: string;
  cliente: string;
  cadastro: string;
  /** AAAA-MM-DD */
  entrega: string;
  situacao: SituacaoDoPedido;
  pecas: number;
  totalEmCentavos: number;
}

const diaIso = (deslocamento: number) => {
  const d = new Date();
  d.setDate(d.getDate() + deslocamento);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const SITUACOES: SituacaoDoPedido[] = ["novo", "producao", "pronto", "entregue"];

export const PEDIDOS: PedidoExemplo[] = Array.from({ length: 64 }, (_, i) => ({
  id: `p${i + 1}`,
  numero: `ENC-${String(i + 81).padStart(6, "0")}`,
  cliente: `${NOMES[i % NOMES.length]} ${SOBRENOMES[(i * 3) % SOBRENOMES.length]}`,
  cadastro: diaIso(-20 + (i % 15)),
  entrega: diaIso(-8 + ((i * 5) % 30)),
  situacao: SITUACOES[(i * 7) % SITUACOES.length]!,
  pecas: (i % 6) + 1,
  totalEmCentavos: 45_000 + ((i * 7331) % 90_000),
}));

/** "Atrasada": prazo vencido e ainda não entregue. "Próxima": vence nos próximos 3 dias. */
export function prazoDoPedido(p: PedidoExemplo): "atrasada" | "proxima" | "ok" {
  if (p.situacao === "entregue") return "ok";
  const hoje = diaIso(0);
  if (p.entrega < hoje) return "atrasada";
  return p.entrega <= diaIso(3) ? "proxima" : "ok";
}

/** Simula uma consulta no servidor: busca, filtros (seleção, período e alternância), ordenação e paginação. */
export function listarPedidos(params: ParamsGrid, sinal: AbortSignal): Promise<PaginaGrid<PedidoExemplo>> {
  return new Promise((resolve, reject) => {
    const espera = setTimeout(() => {
      let itens = PEDIDOS;
      const busca = semAcento(params.busca.trim());
      if (busca) itens = itens.filter((p) => semAcento(`${p.cliente} ${p.numero}`).includes(busca));
      for (const [coluna, valor] of Object.entries(params.filtros)) {
        if (coluna === "situacao") itens = itens.filter((p) => p.situacao === valor);
        if (coluna === "prazo") itens = itens.filter((p) => prazoDoPedido(p) === valor);
        if (coluna === "entrega") {
          const [de = "", ate = ""] = valor.split("..");
          itens = itens.filter((p) => (!de || p.entrega >= de) && (!ate || p.entrega <= ate));
        }
      }
      if (params.ordenar) {
        const { coluna, direcao } = params.ordenar;
        const fator = direcao === "asc" ? 1 : -1;
        const chave = (p: PedidoExemplo) => (coluna === "total" ? p.totalEmCentavos : coluna === "entrega" ? p.entrega : coluna === "cliente" ? p.cliente : p.numero);
        itens = [...itens].sort((a, b) => {
          const va = chave(a);
          const vb = chave(b);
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
