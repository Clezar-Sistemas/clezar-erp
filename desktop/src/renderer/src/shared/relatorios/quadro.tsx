import type { ReactNode } from "react";
import { formatarCentavos } from "@/shared/inputs/dinheiro";

export const emReais = (valor: number | string) => formatarCentavos(Math.round(Number(valor) * 100));

export const diaPorExtenso = (dia: string) => dia.split("-").reverse().join("/");

export function Indicadores({ itens }: { itens: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3">
      {itens.map(([rotulo, valor]) => (
        <div key={rotulo} className="flex flex-col gap-0.5 vidro rounded-padrao border px-4 py-3">
          <dt className="text-xs text-suave">{rotulo}</dt>
          <dd className="text-lg font-semibold tabular-nums">{valor}</dd>
        </div>
      ))}
    </dl>
  );
}

export interface ColunaDoQuadro<T> {
  titulo: string;
  numero?: boolean;
  valor: (linha: T) => ReactNode;
}

/** Tabela só de leitura dos relatórios. A primeira coluna é o cabeçalho de cada linha. */
export function Quadro<T>({ nome, colunas, linhas, chave, vazio }: { nome: string; colunas: ColunaDoQuadro<T>[]; linhas: readonly T[]; chave: (linha: T) => string; vazio: string }) {
  if (linhas.length === 0) return <p className="text-sm text-suave">{vazio}</p>;
  return (
    <div className="overflow-x-auto rounded-xl border border-borda">
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">{nome}</caption>
        <thead className="text-left text-xs text-suave">
          <tr>
            {colunas.map((c) => (
              <th key={c.titulo} scope="col" className={`px-3 py-2 font-normal ${c.numero ? "text-right" : ""}`}>
                {c.titulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((linha) => (
            <tr key={chave(linha)} className="border-t border-borda">
              {colunas.map((c, i) =>
                i === 0 ? (
                  <th key={c.titulo} scope="row" className="px-3 py-1.5 text-left font-normal">
                    {c.valor(linha)}
                  </th>
                ) : (
                  <td key={c.titulo} className={`px-3 py-1.5 ${c.numero ? "text-right tabular-nums" : ""}`}>
                    {c.valor(linha)}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
