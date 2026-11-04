import { useCallback, useEffect, useMemo, useState } from "react";
import { useAoMudar } from "@/shared/lib/mudancas";
import { useNotificar } from "@/shared/ui/Toasts";
import type { OpcaoDaLista } from "@/shared/ui/combobox";
import type { PaginaGrid, ParamsGrid } from "@/shared/grid/logica";

/** Quantos registros o seletor traz de uma vez (o máximo que o servidor entrega por página). */
const TAMANHO_DA_PAGINA = 100;

interface Registro {
  id: string;
  nome: string;
  ativo: boolean;
}

/**
 * As opções de um seletor de cadastro de apoio (marca, coleção, grade): os ativos por nome, mais o que já está escolhido
 * mesmo que tenha sido desativado depois (um produto antigo continua apontando para ele). `nomeAtual` é o nome do escolhido,
 * para mostrá-lo antes de a lista chegar. `raiz` é a do cadastro de onde vêm as opções ("estoque/grades"): quando ele muda em outra
 * tela, a lista é recarregada. `descricao` diz o que é a lista ("as marcas"), para o aviso se não carregar.
 */
export function useOpcoesDoCadastro<T extends Registro>(carregar: (params: ParamsGrid, sinal: AbortSignal) => Promise<PaginaGrid<T>>, atual: string, nomeAtual: string | null | undefined, raiz: string, descricao: string) {
  const notificar = useNotificar();
  const [registros, setRegistros] = useState<T[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  // Sobe a cada aviso de que o cadastro mudou em outra tela (uma grade nova, por exemplo): a lista é buscada de novo.
  const [rodada, setRodada] = useState(0);
  useAoMudar(raiz, useCallback(() => setRodada((r) => r + 1), []));

  useEffect(() => {
    const controlador = new AbortController();
    carregar({ busca: "", filtros: { ativo: "true" }, ordenar: [{ coluna: "nome", direcao: "asc" }], pagina: 1, tamanho: TAMANHO_DA_PAGINA }, controlador.signal)
      .then((p) => setRegistros(p.itens))
      .catch(() => !controlador.signal.aborted && setFalhou(true));
    return () => controlador.abort();
  }, [carregar, rodada]);

  // Falhou ao buscar: avisa por toast (não ocupa o formulário), uma vez por falha.
  useEffect(() => {
    if (falhou) notificar({ tipo: "erro", texto: `Não foi possível carregar ${descricao}. Feche e abra a tela para tentar de novo.` });
  }, [falhou, descricao, notificar]);

  const opcoes = useMemo<OpcaoDaLista[]>(() => {
    const lista = (registros ?? []).map((r) => ({ valor: r.id, rotulo: r.nome }));
    // O escolhido some da lista dos ativos se foi desativado (ou antes de ela chegar): entra com o nome que já se conhece.
    if (atual && !lista.some((o) => o.valor === atual)) lista.unshift({ valor: atual, rotulo: nomeAtual ?? "Carregando..." });
    return lista;
  }, [registros, atual, nomeAtual]);

  return { opcoes, registros, carregando: registros === null && !falhou, falhou };
}
