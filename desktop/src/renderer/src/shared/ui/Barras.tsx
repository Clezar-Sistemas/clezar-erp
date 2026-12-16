import { cn } from "@/shared/lib/utils";

export interface Coluna {
  chave: string;
  /** Embaixo da coluna (só algumas aparecem, quando são muitas). */
  rotulo: string;
  /** O que se lê ao passar o mouse. */
  dica: string;
  valores: number[];
}

/** Gráfico de colunas pequeno, uma ou mais séries lado a lado, todas na mesma escala. */
export function Barras({ titulo, colunas, cores }: { titulo: string; colunas: Coluna[]; cores: string[] }) {
  const maior = Math.max(...colunas.flatMap((c) => c.valores), 0) || 1;
  const passo = Math.ceil(colunas.length / 10);
  return (
    <div role="img" aria-label={titulo} className="flex h-40 items-stretch gap-1">
      {colunas.map((c, i) => (
        <div key={c.chave} title={c.dica} className="group flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-1 items-end justify-center gap-0.5 rounded-md border-b border-borda group-hover:bg-realce">
            {c.valores.map((v, serie) => (
              <span key={serie} className={cn("w-full max-w-6 rounded-t", cores[serie])} style={{ height: v > 0 ? `max(2px, ${(v / maior) * 100}%)` : 0 }} />
            ))}
          </div>
          <span className="h-4 whitespace-nowrap text-center text-[0.65rem] text-suave">{i % passo === 0 ? c.rotulo : ""}</span>
        </div>
      ))}
    </div>
  );
}
