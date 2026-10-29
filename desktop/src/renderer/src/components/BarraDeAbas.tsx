import { useLayoutEffect, useRef, useState } from "react";
import { IconeDoModulo } from "@/components/iconesDeModulo";
import { IconeDireita, IconeFechar } from "@/components/icones";
import { moduloDaRota } from "@/lib/modulos";
import { tituloDaAba, type Aba } from "@/lib/navegacao";
import { cn } from "@/lib/utils";

interface Fantasma {
  aba: Aba;
  indice: number;
  largura: number;
}

interface Props {
  abas: Aba[];
  ativaId: string;
  ativar(id: string): void;
  fechar(id: string): Promise<boolean>;
}

const DURACAO_ABRIR_MS = 260;
const DURACAO_FECHAR_MS = 200;

/**
 * Faixa de abas. A primeira é a do módulo atual (fixa). Aba nova se expande da largura zero até o tamanho dela
 * e aba fechada encolhe até sumir, deixando um "fantasma" no lugar durante a saída, como no sono-leve.
 */
export function BarraDeAbas({ abas, ativaId, ativar, fechar }: Props) {
  const faixa = useRef<HTMLDivElement>(null);
  const anteriores = useRef<Aba[]>(abas);
  const larguras = useRef(new Map<string, number>());
  const [abrindo, setAbrindo] = useState<Set<string>>(() => new Set());
  const [fantasmas, setFantasmas] = useState<Fantasma[]>([]);

  // Compara com a renderização anterior: aba nova entra animando, aba que sumiu vira fantasma. Roda antes de pintar.
  useLayoutEffect(() => {
    const antes = anteriores.current;
    anteriores.current = abas;
    const idsAgora = new Set(abas.map((a) => a.id));
    const idsAntes = new Set(antes.map((a) => a.id));

    const novas = abas.filter((a) => !idsAntes.has(a.id)).map((a) => a.id);
    const saiu = antes.map((aba, indice) => ({ aba, indice, largura: larguras.current.get(aba.id) ?? 0 })).filter((x) => !idsAgora.has(x.aba.id));
    const temporizadores: number[] = [];

    if (novas.length) {
      setAbrindo((s) => new Set([...s, ...novas]));
      temporizadores.push(
        window.setTimeout(() => setAbrindo((s) => new Set([...s].filter((id) => !novas.includes(id)))), DURACAO_ABRIR_MS),
      );
    }
    if (saiu.length) {
      setFantasmas((f) => [...f, ...saiu]);
      temporizadores.push(window.setTimeout(() => setFantasmas((f) => f.filter((x) => !saiu.includes(x))), DURACAO_FECHAR_MS));
    }
    // Os temporizadores não são cancelados ao trocar de abas (cada animação tem o seu); só ao desmontar a barra.
    return undefined;
  }, [abas]);

  // Guarda a largura de cada aba para o fantasma sair do mesmo tamanho.
  useLayoutEffect(() => {
    faixa.current?.querySelectorAll<HTMLElement>("[data-aba-id]").forEach((el) => {
      if (!el.classList.contains("aba-abrindo")) larguras.current.set(el.dataset["abaId"]!, el.getBoundingClientRect().width);
    });
  });

  const itens: Array<{ aba: Aba; fantasma?: Fantasma }> = abas.map((aba) => ({ aba }));
  for (const f of [...fantasmas].sort((a, b) => a.indice - b.indice)) {
    itens.splice(Math.min(f.indice, itens.length), 0, { aba: f.aba, fantasma: f });
  }

  return (
    <div
      ref={faixa}
      role="tablist"
      aria-label="Abas abertas"
      className="flex h-11 shrink-0 items-end gap-0 overflow-x-auto overflow-y-hidden bg-cartao px-4 shadow-[inset_0_-1px_0_var(--borda)]"
    >
      {itens.map(({ aba, fantasma }) => {
        const modulo = moduloDaRota(aba.rota);
        const titulo = tituloDaAba(aba);
        const fixa = aba.id === abas[0]?.id;
        const ativa = !fantasma && aba.id === ativaId;
        const entrando = !fantasma && abrindo.has(aba.id);

        return (
          <div
            key={fantasma ? `saindo-${aba.id}` : aba.id}
            data-aba-id={fantasma ? undefined : aba.id}
            data-modulo={modulo?.id}
            data-ativa={ativa}
            aria-hidden={fantasma ? true : undefined}
            ref={(el) => {
              // Mede a largura final uma vez, para a animação de entrada ir de zero até ela.
              if (el && entrando && !el.dataset["medida"]) {
                el.dataset["medida"] = "1";
                el.style.setProperty("--aba-largura", `${el.scrollWidth}px`);
              }
            }}
            style={fantasma ? ({ "--aba-largura": `${fantasma.largura}px` } as React.CSSProperties) : undefined}
            className={cn(
              "aba group flex max-w-56 shrink-0 items-center self-end rounded-t-lg",
              // O módulo é o "caminho" (Vendas ›): título neutro, com a cor só no ícone e no risco da aba ativa.
              fixa ? "mr-0.5 text-texto hover:bg-realce" : ativa ? "text-primaria" : "text-suave hover:bg-realce hover:text-texto",
              entrando && "aba-abrindo",
              fantasma && "aba-fechando",
            )}
            // Botão do meio fecha a aba, como em navegadores.
            onAuxClick={(e) => e.button === 1 && !fixa && !fantasma && void fechar(aba.id)}
          >
            <button
              type="button"
              role="tab"
              aria-selected={ativa}
              tabIndex={fantasma ? -1 : undefined}
              className={cn("relative z-10 flex h-9 min-w-0 items-center rounded-t-padrao text-sm font-medium", fixa ? "gap-2 pl-2 pr-2" : "gap-1.5 pl-2.5 pr-0.5")}
              title={titulo}
              onClick={() => ativar(aba.id)}
            >
              {fixa && (
                <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-lg bg-primaria text-primaria-texto [&_svg]:size-4">
                  <IconeDoModulo id={modulo?.id ?? "inicio"} />
                </span>
              )}
              <span className={cn("truncate", fixa && "font-semibold")}>{titulo}</span>
              {fixa && <IconeDireita className="shrink-0 text-suave" />}
            </button>
            {!fixa && (
              <button
                type="button"
                tabIndex={fantasma ? -1 : undefined}
                className="relative z-10 mr-1 inline-flex size-5 items-center justify-center rounded-padrao text-suave hover:bg-realce hover:text-texto"
                aria-label={`Fechar ${titulo}`}
                onClick={() => void fechar(aba.id)}
              >
                <IconeFechar />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
