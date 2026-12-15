import { classificarResposta } from "@/shared/lib/erros";
import { ErroDeCarregamento } from "./DataGrid";
import type { PaginaGrid, ParamsGrid } from "./logica";

/** Parâmetros de query do contrato comum de listagem (ver ParametrosDeListagem no backend). */
export interface ConsultaDeListagem {
  busca?: string;
  pagina: number;
  tamanho: number;
  /** "coluna" ou "coluna:asc|desc". */
  ordenar?: string;
  /** Cada item é "coluna:valor". */
  filtro?: string[];
}

/** O que o servidor devolve em toda listagem. O total vem como número ou texto, conforme o contrato gerado. */
interface PaginaDaApi<T> {
  itens: T[];
  total: number | string;
}

/** O pedaço do retorno do cliente openapi-fetch que usamos. */
interface RespostaDoCliente<T> {
  data?: PaginaDaApi<T>;
  error?: unknown;
  response: { status: number };
}

export function paraConsulta(params: ParamsGrid): ConsultaDeListagem {
  const busca = params.busca.trim();
  const filtros = Object.entries(params.filtros).map(([coluna, valor]) => `${coluna}:${valor}`);
  return {
    ...(busca ? { busca } : {}),
    pagina: params.pagina,
    tamanho: params.tamanho,
    // Várias colunas vão separadas por vírgula, da mais para a menos importante: "cidade:asc,nome:desc".
    ...(params.ordenar.length > 0 ? { ordenar: params.ordenar.map((o) => `${o.coluna}:${o.direcao}`).join(",") } : {}),
    ...(filtros.length > 0 ? { filtro: filtros } : {}),
  };
}

/**
 * Liga o DataGrid a um endpoint de listagem. Basta dizer qual chamada tipada fazer:
 *
 *   carregarDoServidor((query) => clienteApi().GET("/api/administracao/empresas", { params: { query } }))
 *
 * Respostas de erro viram o estado de erro padrão da grid (sessão, permissão, rede, servidor...).
 */
export function carregarDoServidor<T>(chamar: (consulta: ConsultaDeListagem) => Promise<RespostaDoCliente<T>>) {
  return async (params: ParamsGrid): Promise<PaginaGrid<T>> => {
    const { data, error, response } = await chamar(paraConsulta(params));
    if (data) return { itens: data.itens, total: Number(data.total) };
    const corpo = (error ?? undefined) as { title?: string; traceId?: string; errors?: Record<string, string[]> } | undefined;
    if (response.status === 400) {
      // O servidor diz qual parte do pedido da lista não vale (ex.: "Não é possível ordenar por 'x'. Colunas disponíveis: ...").
      // Mostrar essa frase ajuda mais do que "há dados inválidos", que fala de formulário.
      const motivo = Object.values(corpo?.errors ?? {}).flat()[0];
      throw new ErroDeCarregamento({
        tipo: "validacao",
        titulo: "Não foi possível montar a lista",
        detalhe: motivo ?? "O servidor recusou o pedido desta lista. Tente limpar a ordenação e os filtros.",
        repetivel: false,
      });
    }
    throw new ErroDeCarregamento(classificarResposta(response.status, corpo));
  };
}
