import type { Relatorio } from "@/app/relatorios";
import type { PaginaGrid, ParamsGrid } from "@/shared/grid/logica";

export const nomeDoTipo = (tipo: Relatorio["tipo"]) => (tipo === "padrao" ? "Padrão" : "Personalizado");

const semAcento = (texto: string) => texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Busca, filtros, ordenação e paginação feitos aqui mesmo: o catálogo é do próprio app, não há o que pedir ao servidor. */
export function listarRelatorios(todos: Relatorio[], params: ParamsGrid, nomeDoModulo: (id: string) => string): PaginaGrid<Relatorio> {
  const valor: Record<string, (r: Relatorio) => string> = {
    nome: (r) => r.nome,
    modulo: (r) => nomeDoModulo(r.moduloId),
    tipo: (r) => nomeDoTipo(r.tipo),
  };
  const palavras = semAcento(params.busca).split(/\s+/).filter(Boolean);
  const achados = todos
    .filter((r) => palavras.every((p) => semAcento(`${r.nome} ${nomeDoModulo(r.moduloId)}`).includes(p)))
    .filter((r) => (!params.filtros.modulo || r.moduloId === params.filtros.modulo) && (!params.filtros.tipo || r.tipo === params.filtros.tipo))
    .sort((a, b) => {
      for (const { coluna, direcao } of params.ordenar) {
        const diferenca = valor[coluna]?.(a).localeCompare(valor[coluna]!(b), "pt-BR") ?? 0;
        if (diferenca !== 0) return direcao === "asc" ? diferenca : -diferenca;
      }
      return a.nome.localeCompare(b.nome, "pt-BR");
    });
  const inicio = (params.pagina - 1) * params.tamanho;
  return { itens: achados.slice(inicio, inicio + params.tamanho), total: achados.length };
}
