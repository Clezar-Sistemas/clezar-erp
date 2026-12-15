import { cn } from "@/shared/lib/utils";

interface ColunaDoEsqueleto {
  id: string;
  titulo: string;
  largura: number;
  alinharDireita?: boolean;
}

interface Props {
  rotulo: string;
  colunas: ColunaDoEsqueleto[];
  larguraDaSelecao: number;
  larguraDasAcoes: number;
  larguraTotal: number;
  linhas?: number;
}

/** Larguras das barras, em %, que se repetem pelas linhas: parece texto de verdade, sem todas as barras iguais. */
const BARRAS = [72, 55, 84, 46, 64, 78, 52, 68];

/**
 * Enquanto a primeira página não chega, mostra a mesma tabela da grid (colunas, títulos e altura das linhas já nos lugares)
 * com barras no lugar do texto: quando os dados chegam, nada muda de formato, só o conteúdo aparece.
 */
export function EsqueletoDaGrid({ rotulo, colunas, larguraDaSelecao, larguraDasAcoes, larguraTotal, linhas = 8 }: Props) {
  return (
    <table role="status" aria-busy="true" aria-label={rotulo} className="tabela-de-consulta border-separate border-spacing-0 text-sm" style={{ tableLayout: "fixed", width: "100%", minWidth: larguraTotal }}>
      <thead className="bg-cartao text-left text-xs text-suave">
        <tr>
          {larguraDaSelecao > 0 && <th aria-hidden="true" style={{ width: larguraDaSelecao }} className="h-11" />}
          {larguraDasAcoes > 0 && (
            <th aria-hidden="true" style={{ width: larguraDasAcoes }} className="h-11 px-3 text-center font-semibold">
              Ação
            </th>
          )}
          {colunas.map((c) => (
            <th key={c.id} aria-hidden="true" style={{ width: c.largura }} className={cn("h-11 overflow-hidden whitespace-nowrap px-3 font-semibold", c.alinharDireita && "text-right")}>
              {c.titulo}
            </th>
          ))}
          <th aria-hidden="true" className="p-0" />
        </tr>
      </thead>
      <tbody aria-hidden="true">
        {Array.from({ length: linhas }, (_, i) => (
          <tr key={i}>
            {larguraDaSelecao > 0 && (
              <td className="px-3">
                <div className="size-4 animate-pulse rounded bg-fundo-suave" />
              </td>
            )}
            {larguraDasAcoes > 0 && (
              <td className="px-3">
                <div className="mx-auto size-6 animate-pulse rounded-full bg-fundo-suave" />
              </td>
            )}
            {colunas.map((c, j) => (
              <td key={c.id} className="px-3">
                <div className={cn("h-3.5 animate-pulse rounded-full bg-fundo-suave", c.alinharDireita && "ml-auto")} style={{ width: `${BARRAS[(i + j * 3) % BARRAS.length]}%` }} />
              </td>
            ))}
            <td className="p-0" />
          </tr>
        ))}
      </tbody>
    </table>
  );
}
