import { IconeSeta, IconeSubnivel } from "@/shared/ui/icones";
import type { RamoDaArvore } from "@/shared/grid/logica";
import { cn } from "@/shared/lib/utils";
import type { CategoriaResumo } from "./api";

/** Quanto cada nível da árvore recua, em px. */
const RECUO_POR_NIVEL = 24;

/**
 * A categoria no lugar dela na árvore: recuada pelo nível, com uma seta em L (filha da linha de cima) antes das subcategorias
 * e as principais em destaque. O caminho inteiro ("Feminino › Adulto › Curto") fica na dica, para quando um filtro tira as
 * categorias de cima da lista (e, numa busca, as de contexto saem esmaecidas). Serve para a lista de categorias e para o seletor de categoria.
 */
export function CategoriaNaArvore({ categoria, ramo }: { categoria: CategoriaResumo; ramo?: RamoDaArvore }) {
  // O contrato tipa os inteiros como número ou texto.
  const nivel = Number(categoria.nivel);
  const principal = nivel === 1;
  return (
    <span data-nivel={nivel} title={categoria.caminho} className="inline-flex items-center gap-1.5" style={{ paddingLeft: (nivel - 1) * RECUO_POR_NIVEL }}>
      {/* Fora da árvore recolhível (seletor, lista ordenada) a seta em L é a pista de que é subcategoria; na árvore o recuo já diz isso. */}
      {!principal && !ramo && <IconeSubnivel className="size-4 shrink-0 text-suave" />}
      {/* Na lista, a categoria com subcategorias recolhe e expande; as demais guardam o espaço da seta para os nomes ficarem alinhados. */}
      {ramo &&
        (ramo.temFilhas ? (
          <button
            type="button"
            aria-expanded={!ramo.recolhida}
            aria-label={`${ramo.recolhida ? "Expandir" : "Recolher"} ${categoria.nome}`}
            className="inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full text-suave hover:bg-realce"
            onClick={(e) => {
              e.stopPropagation();
              ramo.alternar();
            }}
            onDoubleClick={(e) => e.stopPropagation()}
          >
            <IconeSeta className={cn("transition-transform", ramo.recolhida && "-rotate-90")} />
          </button>
        ) : (
          <span aria-hidden="true" className="size-5 shrink-0" />
        ))}
      {/* Numa busca, as que só dão contexto (as de cima e as de baixo da achada) ficam esmaecidas. */}
      <span data-encontrada={categoria.encontrada} className={cn(principal && "font-semibold", !categoria.encontrada && "text-suave")}>
        {categoria.nome}
      </span>
    </span>
  );
}
