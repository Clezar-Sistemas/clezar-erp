import { useEffect, useMemo, useState } from "react";
import { useNotificar } from "@/shared/ui/Toasts";
import type { OpcaoDaLista } from "@/shared/ui/combobox";
import { obterArvoreDeCategoriasFinanceiras } from "@/features/financeiro/categorias/api";
import type { LadoDoTitulo } from "./api";

/** As categorias ativas da natureza do título (receita para o que se recebe, despesa para o que se paga), com o caminho na árvore. */
export function useCategoriasDaNatureza(lado: LadoDoTitulo, ativo = true): { opcoes: OpcaoDaLista[]; filtro: { valor: string; rotulo: string }[] } {
  const notificar = useNotificar();
  const [arvore, setArvore] = useState<Awaited<ReturnType<typeof obterArvoreDeCategoriasFinanceiras>> | null>(null);

  useEffect(() => {
    if (!ativo) return;
    let atual = true;
    obterArvoreDeCategoriasFinanceiras()
      .then((a) => atual && setArvore(a))
      .catch(() => atual && notificar({ tipo: "erro", texto: "Não foi possível carregar as categorias. Feche e abra a tela para tentar de novo." }));
    return () => {
      atual = false;
    };
  }, [ativo, notificar]);

  return useMemo(() => {
    const natureza = lado === "receber" ? "Receita" : "Despesa";
    const filtro = (arvore ?? []).filter((c) => c.natureza === natureza && c.ativo).map((c) => ({ valor: c.id, rotulo: c.caminho }));
    return { opcoes: filtro, filtro };
  }, [arvore, lado]);
}
