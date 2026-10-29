import { useLayoutEffect, useRef, useState } from "react";
import { IconeDoModulo } from "@/components/iconesDeModulo";
import { IconeFechar } from "@/components/icones";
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

/** Contorno e preenchimento da aba ativa (estilos em `.aba-forma`, em styles.css). O canto direito é o esquerdo espelhado. */
function FormaDaAba() {
  const canto = (lado: "esquerdo" | "direito") => (
    <svg className={`canto-${lado}`} viewBox="0 0 24 36" aria-hidden="true" focusable="false">
      <defs>
        {/* O esmaecimento vale só para o contorno (o preenchimento fica opaco, igual ao fundo da tela). */}
        <linearGradient id="degrade-da-aba" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="36">
          <stop offset="0.25" stopColor="currentColor" stopOpacity="1" />
          <stop offset="0.65" stopColor="currentColor" stopOpacity="0.55" />
        </linearGradient>
      </defs>
      <path className="preenchimento" d="M0 36A12 12 0 0 0 12 24V13A12 12 0 0 1 24 1V36Z" />
      <path className="contorno" stroke="url(#degrade-da-aba)" d="M0 36A12 12 0 0 0 12 24V13A12 12 0 0 1 24 1" />
    </svg>
  );
  // O trecho do meio vem por último: sua borda de cima cobre a emenda com os cantos.
  return (
    <span aria-hidden="true" className="aba-forma">
      {canto("esquerdo")}
      {canto("direito")}
      <i />
    </span>
  );
}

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
      className="flex shrink-0 items-end gap-1 overflow-x-auto overflow-y-hidden bg-cartao px-4 pt-2 shadow-[inset_0_-1px_0_var(--borda)]"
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
            data-hub={modulo?.id === aba.rota && !!modulo?.frentes}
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
              "aba group flex max-w-56 shrink-0 items-center",
              ativa ? "text-primaria" : "rounded-t-xl text-suave hover:bg-realce hover:text-texto",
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
              className={cn("relative z-10 flex h-9 min-w-0 items-center gap-2 rounded-t-padrao pl-3 text-sm font-medium", fixa ? "pr-3" : "pr-1")}
              title={titulo}
              onClick={() => ativar(aba.id)}
            >
              {fixa && <IconeDoModulo id={modulo?.id ?? "inicio"} />}
              <span className="truncate">{titulo}</span>
            </button>
            {ativa && <FormaDaAba />}
            {!fixa && (
              <button
                type="button"
                tabIndex={fantasma ? -1 : undefined}
                className="relative z-10 mr-1 inline-flex size-6 items-center justify-center rounded-padrao text-suave hover:bg-realce hover:text-texto"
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
