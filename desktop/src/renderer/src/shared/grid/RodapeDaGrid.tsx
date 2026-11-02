import { Button } from "@/shared/ui/button";
import { IconeDireita, IconeEsquerda } from "@/shared/ui/icones";
import { TAMANHOS_DE_PAGINA, irParaPagina, mudarTamanho, type PaginaGrid, type ParamsGrid } from "./logica";

/** Itens por página, quantos itens a página mostra e os botões Voltar/Avançar. */
export function RodapeDaGrid<T>({
  params,
  pagina,
  total,
  paginas,
  mudarParams,
}: {
  params: ParamsGrid;
  pagina: PaginaGrid<T> | null;
  total: number;
  paginas: number;
  mudarParams: (novo: (p: ParamsGrid) => ParamsGrid) => void;
}) {
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-borda px-3 py-1.5 text-xs text-suave">
      <div className="flex items-center gap-3">
        <label className="flex items-center gap-2">
          Itens por página
          <select
            className="h-8 rounded-padrao border border-borda-forte bg-fundo px-2 text-texto"
            value={params.tamanho}
            onChange={(e) => mudarParams((p) => mudarTamanho(p, Number(e.target.value)))}
          >
            {TAMANHOS_DE_PAGINA.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <span aria-live="polite">{pagina ? (total === 0 ? "0 itens" : `${(params.pagina - 1) * params.tamanho + 1}-${Math.min(params.pagina * params.tamanho, total)} de ${total} ${total === 1 ? "item" : "itens"}`) : ""}</span>
      </div>
      <div className="flex items-center gap-2">
        <span className="font-medium text-texto">{pagina ? `Página ${Math.min(params.pagina, paginas)} de ${paginas}` : ""}</span>
        <Button
          variante="contorno"
          tamanho="pequeno"
          dica="fim"
          lado="acima"
          className="gap-1"
          motivoDesabilitado={params.pagina <= 1 ? "Você já está na primeira página." : undefined}
          onClick={() => mudarParams((p) => irParaPagina(p, p.pagina - 1, total))}
        >
          <IconeEsquerda />
          Voltar
        </Button>
        <Button
          variante="contorno"
          tamanho="pequeno"
          dica="fim"
          lado="acima"
          className="gap-1"
          motivoDesabilitado={params.pagina >= paginas ? "Você já está na última página." : undefined}
          onClick={() => mudarParams((p) => irParaPagina(p, p.pagina + 1, total))}
        >
          Avançar
          <IconeDireita />
        </Button>
      </div>
    </div>
  );
}
