import { useEffect, useRef } from "react";
import { cn } from "@/shared/lib/utils";

const MAXIMO = 99_999;

interface Props {
  rotulo: string;
  tamanhos: string[];
  valores: Record<string, number>;
  aoMudar: (tamanho: string, quantidade: number) => void;
  /** Tamanhos fora da grade deste produto: aparecem, mas não recebem foco nem valor. */
  desabilitados?: string[];
  /** Chamado quando se aperta Enter no último tamanho habilitado. */
  aoConcluir?: () => void;
  autoFoco?: boolean;
  somenteLeitura?: boolean;
  /** Visual de campo de formulário: título como os rótulos dos outros campos e o nome do tamanho embaixo do campo, que fica da altura dos demais. */
  compacto?: boolean;
}

/**
 * Quantidades por tamanho para venda, ficha e encomenda. Enter avança para o próximo tamanho habilitado e,
 * no último, conclui; sem setas de incremento (só dígitos). O foco inicial vai ao primeiro habilitado.
 */
export function CampoQuantidadePorTamanho({ rotulo, tamanhos, valores, aoMudar, desabilitados = [], aoConcluir, autoFoco, somenteLeitura, compacto }: Props) {
  const campos = useRef(new Map<string, HTMLInputElement>());
  const habilitados = tamanhos.filter((t) => !desabilitados.includes(t));

  useEffect(() => {
    if (autoFoco) campos.current.get(habilitados[0] ?? "")?.focus();
    // só no primeiro momento
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function avancar(tamanho: string) {
    const proximo = habilitados[habilitados.indexOf(tamanho) + 1];
    if (proximo) campos.current.get(proximo)?.focus();
    else aoConcluir?.();
  }

  return (
    <fieldset className="min-w-0">
      <legend className={cn(compacto ? "mb-1.5 text-[0.8rem] text-suave" : "mb-1 text-sm font-medium")}>{rotulo}</legend>
      <div className="flex flex-wrap gap-2">
        {tamanhos.map((tamanho) => {
          const fora = desabilitados.includes(tamanho);
          const id = `qtd-${rotulo}-${tamanho}`;
          return (
            <div key={tamanho} className={cn("flex w-16 items-center gap-1", compacto ? "flex-col-reverse gap-1.5" : "flex-col")}>
              <label htmlFor={id} title={tamanho} className={cn("w-full truncate text-center text-xs font-medium", fora ? "text-suave line-through" : "text-texto")}>
                {tamanho}
              </label>
              <input
                id={id}
                ref={(el) => {
                  if (el) campos.current.set(tamanho, el);
                  else campos.current.delete(tamanho);
                }}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                disabled={fora}
                readOnly={somenteLeitura}
                aria-label={`${rotulo}, tamanho ${tamanho}`}
                value={valores[tamanho] ? String(valores[tamanho]) : ""}
                placeholder="0"
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => aoMudar(tamanho, Math.min(Number(e.target.value.replace(/\D/g, "") || 0), MAXIMO))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    avancar(tamanho);
                  }
                }}
                className="h-10 w-full rounded-padrao border border-borda-forte bg-fundo px-1 text-center text-sm tabular-nums text-texto placeholder:text-suave disabled:bg-fundo-suave disabled:opacity-60"
              />
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}
