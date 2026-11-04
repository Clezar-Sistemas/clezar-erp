import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { MovimentarEstoque } from "@/features/estoque/movimentacao/MovimentarEstoque";
import type { SkuDoProduto } from "./api";

/**
 * Os SKUs do produto, um por tamanho da grade, com o saldo de cada um. Aparece na consulta e na edição. Os tamanhos vêm da grade e
 * não se inativam um a um; o saldo se muda pelo botão "Movimentar estoque", que grava na hora (não depende de "Salvar"). As células
 * têm todas o mesmo tamanho (o nome longo é cortado, com o nome inteiro na dica), para a grade ficar uniforme com qualquer tamanho.
 */
export function SkusDoProduto({ produtoId, skus }: { produtoId: string; skus: SkuDoProduto[] }) {
  const [lista, setLista] = useState(skus);
  const [movimentando, setMovimentando] = useState(false);

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[0.8rem] text-suave">Tamanhos e saldo</span>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2" aria-label="SKUs do produto">
        {lista.map((s) => (
          <li key={s.id} className="flex flex-col items-center rounded-padrao border border-borda bg-cartao px-2 py-1.5 text-center">
            <span className="w-full truncate text-sm font-medium text-tinta" title={s.tamanho}>
              {s.tamanho}
            </span>
            <span className="text-xs tabular-nums text-suave" aria-label={`Saldo do tamanho ${s.tamanho}`}>
              {s.saldo} un
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-1.5">
        <Button type="button" variante="fantasma" onClick={() => setMovimentando(true)}>
          Movimentar estoque
        </Button>
      </div>
      <MovimentarEstoque produtoId={movimentando ? produtoId : null} aoFechar={() => setMovimentando(false)} aoMovimentar={(p) => setLista(p.skus)} />
    </div>
  );
}
