import { useEffect, useId, useState, type ReactNode } from "react";
import { cn } from "@/shared/lib/utils";

/** Os controles compactos do painel do editor. */

export const CAMPO = "h-8 w-full min-w-0 rounded-xl border border-borda-campo bg-campo px-2.5 text-xs text-texto focus-visible:border-foco focus-visible:outline-none";

export function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 border-b border-borda px-3 py-3 last:border-b-0">
      <h2 className="text-[0.6875rem] font-semibold uppercase tracking-wider text-suave">{titulo}</h2>
      {children}
    </section>
  );
}

export function Linha({ rotulo, children }: { rotulo: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="w-20 shrink-0 text-xs text-suave">
        {rotulo}
      </label>
      <div className="min-w-0 flex-1">{children(id)}</div>
    </div>
  );
}

/** Número com o nome dentro do campo. Deixa digitar à vontade (apagar, "1.") e só aplica o que for um número válido. */
export function Numero({ rotulo, curto, valor, aoMudar, minimo, maximo, passo = 1 }: { rotulo: string; curto?: string; valor: number; aoMudar: (v: number) => void; minimo?: number; maximo?: number; passo?: number }) {
  const [texto, setTexto] = useState(String(valor));
  useEffect(() => setTexto((t) => (Number(t) === valor && t !== "" ? t : String(valor))), [valor]);

  return (
    <label className={cn(CAMPO, "flex items-center gap-1.5 focus-within:border-foco")}>
      <span aria-hidden="true" className="shrink-0 text-suave">
        {curto ?? rotulo}
      </span>
      <input
        type="number"
        aria-label={rotulo}
        step={passo}
        min={minimo}
        max={maximo}
        value={texto}
        onBlur={() => setTexto(String(valor))}
        onChange={(e) => {
          setTexto(e.target.value);
          const n = e.target.valueAsNumber;
          if (Number.isFinite(n) && (minimo === undefined || n >= minimo) && (maximo === undefined || n <= maximo)) aoMudar(n);
        }}
        className="w-full min-w-0 bg-transparent text-right outline-none"
      />
    </label>
  );
}

const ESPECIAIS = [
  { valor: "", rotulo: "Sem cor", estilo: "linear-gradient(135deg, white 45%, #dc2626 45%, #dc2626 55%, white 55%)" },
  { valor: "destaque", rotulo: "Da categoria", estilo: "#2f5fd0" },
  { valor: "destaque-suave", rotulo: "Da categoria, clara", estilo: "#dfe6f8" },
  { valor: "empresa", rotulo: "Da empresa", estilo: "conic-gradient(#2f5fd0, #e07b24, #7a55c0, #2f5fd0)" },
];

const PRONTAS = ["#232733", "#ffffff", "#6b7080"];

/** Uma cor: nenhuma, uma das que mudam sozinhas, ou uma escolhida. */
export function Cor({ rotulo, valor = "", aoMudar, semVazio }: { rotulo: string; valor?: string; aoMudar: (v: string) => void; semVazio?: boolean }) {
  const propria = valor.startsWith("#") && !PRONTAS.includes(valor.toLowerCase());
  const bolinha = (v: string, nome: string, estilo: string) => (
    <button
      key={v || "sem"}
      type="button"
      aria-label={`${rotulo}: ${nome}`}
      aria-pressed={valor.toLowerCase() === v}
      title={nome}
      onClick={() => aoMudar(v)}
      className="size-5 shrink-0 cursor-pointer rounded-full border border-borda-forte aria-pressed:ring-2 aria-pressed:ring-foco aria-pressed:ring-offset-2 aria-pressed:ring-offset-cartao"
      style={{ background: estilo }}
    />
  );
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs text-suave">{rotulo}</span>
      <div className="flex flex-wrap items-center gap-2 py-0.5">
        {ESPECIAIS.filter((o) => !semVazio || o.valor).map((o) => bolinha(o.valor, o.rotulo, o.estilo))}
        {PRONTAS.map((c) => bolinha(c, c, c))}
        <label className="relative size-5 shrink-0 cursor-pointer rounded-full border border-borda-forte" title="Escolher outra cor" style={{ background: propria ? valor : "conic-gradient(red, yellow, lime, aqua, blue, magenta, red)", boxShadow: propria ? "0 0 0 2px var(--cartao), 0 0 0 4px var(--foco)" : undefined }}>
          <input type="color" aria-label={`${rotulo}: escolher`} className="absolute inset-0 size-full cursor-pointer opacity-0" value={valor.startsWith("#") ? valor : "#232733"} onChange={(e) => aoMudar(e.target.value)} />
        </label>
      </div>
    </div>
  );
}

export function Marca({ rotulo, marcado, aoMudar }: { rotulo: string; marcado: boolean; aoMudar: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-xs">
      <input type="checkbox" checked={marcado} onChange={(e) => aoMudar(e.target.checked)} />
      {rotulo}
    </label>
  );
}

export function Deslizante({ rotulo, valor, aoMudar }: { rotulo: string; valor: number; aoMudar: (v: number) => void }) {
  return (
    <Linha rotulo={rotulo}>
      {(id) => (
        <div className="flex items-center gap-2">
          <input id={id} type="range" min={0} max={100} value={valor} onChange={(e) => aoMudar(Number(e.target.value))} className="min-w-0 flex-1" />
          <span className="w-9 text-right text-xs tabular-nums text-suave">{valor}%</span>
        </div>
      )}
    </Linha>
  );
}
