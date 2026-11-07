import { useCallback, useEffect, useMemo, useState } from "react";
import { useAoMudar } from "@/shared/lib/mudancas";
import { useNotificar } from "@/shared/ui/Toasts";
import type { OpcaoDeFiltro } from "@/shared/grid/logica";
import { obterArvoreDeCategorias } from "./api";
import { CADASTRO_DE_CATEGORIAS } from "./cadastro";

/**
 * As categorias ativas, na ordem da árvore e com o caminho completo ("Feminino › Adulto"), como opções de um filtro de lista.
 * Filtrar por uma categoria traz também os produtos das de baixo. Recarrega quando o cadastro de categorias muda em outra tela.
 */
export function useOpcoesDeCategoria(): OpcaoDeFiltro[] {
  const notificar = useNotificar();
  const [arvore, setArvore] = useState<Awaited<ReturnType<typeof obterArvoreDeCategorias>> | null>(null);
  const [rodada, setRodada] = useState(0);
  useAoMudar(CADASTRO_DE_CATEGORIAS.raiz, useCallback(() => setRodada((r) => r + 1), []));

  useEffect(() => {
    let atual = true;
    obterArvoreDeCategorias()
      .then((a) => atual && setArvore(a))
      .catch(() => atual && notificar({ tipo: "erro", texto: "Não foi possível carregar as categorias. Feche e abra a tela para tentar de novo." }));
    return () => {
      atual = false;
    };
  }, [rodada, notificar]);

  return useMemo(() => (arvore ?? []).filter((c) => c.ativo).map((c) => ({ valor: c.id, rotulo: c.caminho })), [arvore]);
}
