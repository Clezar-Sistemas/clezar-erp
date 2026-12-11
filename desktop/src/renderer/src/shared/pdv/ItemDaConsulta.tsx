import type { ReactNode } from "react";
import { FotoDoItem } from "./FotoDoItem";

interface Props {
  imagemUrl: string | null;
  produtoId?: string;
  nome: string;
  referencia: string;
  tamanho: string;
  /** O que mais marca a peça, ao lado dos chips ("do estoque"). */
  selos?: ReactNode;
  /** Os números da peça (ValorDoItem) e, quando houver, o campo de uma operação. */
  children: ReactNode;
  /** Uma linha própria embaixo (a observação). */
  rodape?: ReactNode;
}

/** Um item de um lançamento consultado (venda, ficha, encomenda), no mesmo cartão em que se lança. */
export function ItemDaConsulta({ imagemUrl, produtoId, nome, referencia, tamanho, selos, children, rodape }: Props) {
  return (
    <li aria-label={`${referencia} ${tamanho}`} className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border border-borda bg-cartao p-3">
      <FotoDoItem imagemUrl={imagemUrl} produtoId={produtoId} referencia={referencia} />
      <div className="flex min-w-40 flex-1 flex-col gap-1 self-center">
        <span className="truncate text-lg font-medium">{nome}</span>
        <span className="flex flex-wrap items-center gap-2 text-sm">
          <span className="rounded-full bg-fundo-suave px-2.5 py-1">{referencia}</span>
          <span className="rounded-full bg-[color-mix(in_oklab,var(--primaria)_14%,transparent)] px-2.5 py-1 font-medium text-tinta">{tamanho}</span>
          {selos}
        </span>
      </div>
      {children}
      {rodape && <div className="basis-full text-xs text-suave">{rodape}</div>}
    </li>
  );
}

export function ValorDoItem({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="flex min-w-14 flex-col items-end gap-1 text-[0.6875rem] text-suave">
      {rotulo}
      <span className="flex h-9 items-center text-sm font-medium tabular-nums text-texto">{children}</span>
    </div>
  );
}
