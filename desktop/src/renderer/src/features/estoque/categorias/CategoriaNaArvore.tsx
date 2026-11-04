import { IconeSubnivel } from "@/shared/ui/icones";
import { cn } from "@/shared/lib/utils";
import type { CategoriaResumo } from "./api";

/** Quanto cada nível da árvore recua, em px. */
const RECUO_POR_NIVEL = 24;

/**
 * A categoria no lugar dela na árvore: recuada pelo nível, com uma seta em L (filha da linha de cima) antes das subcategorias
 * e as principais em destaque. O caminho inteiro ("Feminino › Adulto › Curto") fica na dica, para quando um filtro tira as
 * categorias de cima da lista (e, numa busca, as de contexto saem esmaecidas). Serve para a lista de categorias e para o seletor de categoria.
 */
export function CategoriaNaArvore({ categoria }: { categoria: CategoriaResumo }) {
  // O contrato tipa os inteiros como número ou texto.
  const nivel = Number(categoria.nivel);
  const principal = nivel === 1;
  return (
    <span data-nivel={nivel} title={categoria.caminho} className="inline-flex items-center gap-1.5" style={{ paddingLeft: (nivel - 1) * RECUO_POR_NIVEL }}>
      {!principal && <IconeSubnivel className="size-4 shrink-0 text-suave" />}
      {/* Numa busca, as que só dão contexto (as de cima e as de baixo da achada) ficam esmaecidas. */}
      <span data-encontrada={categoria.encontrada} className={cn(principal && "font-semibold", !categoria.encontrada && "text-suave")}>
        {categoria.nome}
      </span>
    </span>
  );
}
