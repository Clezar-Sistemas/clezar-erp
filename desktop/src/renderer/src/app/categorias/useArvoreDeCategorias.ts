import { useCallback, useEffect, useState } from "react";
import { useAoMudar } from "@/shared/lib/mudancas";
import { useNotificar } from "@/shared/ui/Toasts";
import type { ResumoDeCategoria } from "./arvore";

/**
 * Todas as categorias da empresa, na ordem da árvore, para seletores e filtros. Busca de novo quando o cadastro muda em outra tela
 * (`raiz` é a rota do cadastro) e avisa por toast, uma vez por falha, se não conseguir. Nulo enquanto não chegou.
 */
export function useArvoreDeCategorias<T extends ResumoDeCategoria>(obter: () => Promise<T[]>, raiz: string): T[] | null {
  const [arvore, setArvore] = useState<T[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const notificar = useNotificar();
  // Categoria criada, editada ou inativada em outra tela: a árvore é buscada de novo.
  const [rodada, setRodada] = useState(0);
  useAoMudar(raiz, useCallback(() => setRodada((r) => r + 1), []));

  useEffect(() => {
    let atual = true;
    obter()
      .then((a) => atual && setArvore(a))
      .catch(() => atual && setFalhou(true));
    return () => {
      atual = false;
    };
  }, [obter, rodada]);

  // Falhou ao buscar a árvore: avisa por toast (não ocupa o formulário).
  useEffect(() => {
    if (falhou) notificar({ tipo: "erro", texto: "Não foi possível carregar as categorias. Feche e abra a tela para tentar de novo." });
  }, [falhou, notificar]);

  return arvore;
}
