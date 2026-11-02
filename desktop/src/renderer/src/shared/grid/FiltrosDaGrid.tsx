import { useEffect, useId, useState } from "react";
import { Input } from "@/shared/ui/campos";
import { cn } from "@/shared/lib/utils";
import { LARGURA_MAXIMA, LARGURA_MINIMA, periodoDe, valorDePeriodo, type ColunaGrid } from "./logica";

/** Largura da coluna em px: digitar vale ao sair do campo ou com Enter (digitando "1" a caminho de "120" não pode virar 60 no meio). */
export function CampoLargura({ titulo, valor, aoMudar }: { titulo: string; valor: number; aoMudar: (px: number) => void }) {
  const [texto, setTexto] = useState(String(valor));
  useEffect(() => setTexto(String(valor)), [valor]);
  const confirmar = () => {
    const px = Number(texto);
    if (Number.isFinite(px) && texto.trim() !== "") aoMudar(px);
    else setTexto(String(valor));
  };
  return (
    <span className="flex shrink-0 items-center gap-1 text-xs text-suave">
      <input
        type="number"
        inputMode="numeric"
        min={LARGURA_MINIMA}
        max={LARGURA_MAXIMA}
        aria-label={`Largura de ${titulo} em pixels`}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        onBlur={confirmar}
        onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), confirmar())}
        className="h-8 w-16 rounded-full border border-borda bg-fundo-suave px-2 text-center text-sm tabular-nums text-suave focus-visible:border-foco focus-visible:text-texto focus-visible:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
      px
    </span>
  );
}

export function FiltroDaColuna<T>({ coluna, valor, aoMudar }: { coluna: ColunaGrid<T>; valor: string; aoMudar: (valor: string) => void }) {
  const id = useId();
  const [digitado, setDigitado] = useState(valor);

  // Filtro de texto também espera uma pausa; quando o valor muda por fora (ex.: "Limpar filtros"), acompanha.
  useEffect(() => setDigitado(valor), [valor]);
  useEffect(() => {
    if (digitado === valor) return;
    const espera = setTimeout(() => aoMudar(digitado), 300);
    return () => clearTimeout(espera);
  }, [digitado, valor, aoMudar]);

  if (!coluna.filtro) return null;
  const pilula = "h-8 rounded-full border-transparent bg-fundo-suave px-3 text-xs shadow-none";

  if (coluna.filtro.tipo === "alternancia") {
    return (
      <div role="group" aria-label={coluna.titulo} className="flex items-center gap-1.5 text-xs">
        <span className="shrink-0 text-suave">{coluna.titulo}</span>
        {coluna.filtro.opcoes.map((o) => {
          const ligado = valor === o.valor;
          return (
            <button
              key={o.valor}
              type="button"
              aria-pressed={ligado}
              className={cn(
                "h-8 rounded-full px-3 text-xs font-medium",
                ligado
                  ? o.tom === "perigo"
                    ? "bg-perigo-suave text-perigo ring-1 ring-perigo"
                    : o.tom === "alerta"
                      ? "bg-alerta-suave text-alerta ring-1 ring-alerta"
                      : "bg-fundo-suave text-texto ring-1 ring-borda-forte"
                  : "bg-fundo-suave text-suave hover:text-texto",
              )}
              onClick={() => aoMudar(ligado ? "" : o.valor)}
            >
              {o.rotulo}
            </button>
          );
        })}
      </div>
    );
  }

  if (coluna.filtro.tipo === "periodo") {
    const { de, ate } = periodoDe(valor);
    return (
      <div role="group" aria-label={coluna.titulo} className="flex items-center gap-1.5 text-xs">
        <span className="shrink-0 text-suave">{coluna.titulo}</span>
        <Input type="date" aria-label={`${coluna.titulo}: de`} value={de} max={ate || undefined} onChange={(e) => aoMudar(valorDePeriodo(e.target.value, ate))} className={cn(pilula, "w-36")} />
        <span className="text-suave">até</span>
        <Input type="date" aria-label={`${coluna.titulo}: até`} value={ate} min={de || undefined} onChange={(e) => aoMudar(valorDePeriodo(de, e.target.value))} className={cn(pilula, "w-36")} />
      </div>
    );
  }

  return (
    <label className="flex items-center gap-1.5 text-xs" htmlFor={id}>
      <span className="shrink-0 text-suave">{coluna.titulo}</span>
      {coluna.filtro.tipo === "selecao" ? (
        <select id={id} className={cn("rounded-full border px-3 text-xs text-texto", pilula, "h-8 w-auto")} value={valor} onChange={(e) => aoMudar(e.target.value)}>
          <option value="">Todos</option>
          {coluna.filtro.opcoes.map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </select>
      ) : (
        <Input id={id} value={digitado} onChange={(e) => setDigitado(e.target.value)} className={cn(pilula, "w-36")} />
      )}
    </label>
  );
}
