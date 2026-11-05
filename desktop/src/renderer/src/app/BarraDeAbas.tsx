import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { IconeDoModulo } from "@/app/iconesDeModulo";
import { IconeDireita, IconeFechar } from "@/shared/ui/icones";
import { moduloDaRota } from "@/app/modulos";
import { tituloDaAba, type Aba } from "@/app/navegacao";
import { cn } from "@/shared/lib/utils";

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
// Um pouco mais que a animação de fechar (140 ms, em global.css): o fantasma só sai depois de chegar a zero.
const DURACAO_FECHAR_MS = 160;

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
  const [rolada, setRolada] = useState(false);
  const [ocultasNoFim, setOcultasNoFim] = useState(0);

  // Compara com a renderização anterior: aba nova entra animando, aba que sumiu vira fantasma. Roda antes de pintar.
  useLayoutEffect(() => {
    const antes = anteriores.current;
    anteriores.current = abas;
    const idsAgora = new Set(abas.map((a) => a.id));
    const idsAntes = new Set(antes.map((a) => a.id));

    const novas = abas.filter((a) => !idsAntes.has(a.id)).map((a) => a.id);
    const saiu = antes
      .map((aba, indice) => ({
        aba,
        indice,
        largura: larguras.current.get(aba.id) ?? 0,
      }))
      .filter((x) => !idsAgora.has(x.aba.id));
    const temporizadores: number[] = [];

    if (novas.length) {
      setAbrindo((s) => new Set([...s, ...novas]));
      temporizadores.push(
        window.setTimeout(
          () =>
            setAbrindo(
              (s) => new Set([...s].filter((id) => !novas.includes(id))),
            ),
          DURACAO_ABRIR_MS,
        ),
      );
    }
    if (saiu.length) {
      setFantasmas((f) => [...f, ...saiu]);
      temporizadores.push(
        window.setTimeout(
          () => setFantasmas((f) => f.filter((x) => !saiu.includes(x))),
          DURACAO_FECHAR_MS,
        ),
      );
    }
    // Os temporizadores não são cancelados ao trocar de abas (cada animação tem o seu); só ao desmontar a barra.
    return undefined;
  }, [abas]);

  // Guarda a largura de cada aba para o fantasma sair do mesmo tamanho.
  useLayoutEffect(() => {
    faixa.current
      ?.querySelectorAll<HTMLElement>("[data-aba-id]")
      .forEach((el) => {
        if (!el.classList.contains("aba-abrindo"))
          larguras.current.set(
            el.dataset["abaId"]!,
            el.getBoundingClientRect().width,
          );
      });
  });

  // Sem barra de rolagem: a roda do mouse (vertical ou horizontal) rola as abas de lado. Listener nativo e não passivo,
  // porque o onWheel do React é passivo e não deixaria impedir a rolagem da página.
  useEffect(() => {
    const el = faixa.current;
    if (!el) return;
    const aoRolar = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth) return;
      e.preventDefault();
      el.scrollLeft +=
        Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    };
    el.addEventListener("wheel", aoRolar, { passive: false });
    return () => el.removeEventListener("wheel", aoRolar);
  }, []);

  // Aba ativada (ou recém-aberta) sempre fica visível, sem mexer na rolagem da página. A primeira aba é fixa e cobre o
  // começo da faixa, então a vista útil começa depois dela.
  useEffect(() => {
    const el = faixa.current;
    const aba = el?.querySelector<HTMLElement>(`[data-aba-id="${ativaId}"]`);
    if (!el || !aba) return;
    if (aba.dataset["fixa"]) {
      el.scrollLeft = 0;
      return;
    }
    const fixa = el.firstElementChild as HTMLElement | null;
    const inicio = el.scrollLeft + (fixa?.offsetWidth ?? 0);
    const fim = el.scrollLeft + el.clientWidth;
    if (aba.offsetLeft < inicio) el.scrollLeft -= inicio - aba.offsetLeft;
    else if (aba.offsetLeft + aba.offsetWidth > fim)
      el.scrollLeft += aba.offsetLeft + aba.offsetWidth - fim + 16;
  }, [ativaId, abas.length]);

  // Avisa que há abas escondidas: sombra na borda da aba fixa (escondidas no começo) e contador no fim da faixa.
  useEffect(() => {
    const el = faixa.current;
    if (!el) return;
    const atualizar = () => {
      setRolada(el.scrollLeft > 0);
      const fim = el.scrollLeft + el.clientWidth;
      const escondidas = [
        ...el.querySelectorAll<HTMLElement>("[data-aba-id]"),
      ].filter((a) => a.offsetLeft + a.offsetWidth > fim + 1).length;
      setOcultasNoFim(escondidas);
    };
    atualizar();
    el.addEventListener("scroll", atualizar, { passive: true });
    const observador =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(atualizar);
    observador?.observe(el);
    return () => {
      el.removeEventListener("scroll", atualizar);
      observador?.disconnect();
    };
  }, [abas.length]);

  const itens: Array<{ aba: Aba; fantasma?: Fantasma }> = abas.map((aba) => ({
    aba,
  }));
  for (const f of [...fantasmas].sort((a, b) => a.indice - b.indice)) {
    itens.splice(Math.min(f.indice, itens.length), 0, {
      aba: f.aba,
      fantasma: f,
    });
  }

  return (
    <div className="relative h-11 shrink-0">
      <div
        ref={faixa}
        role="tablist"
        aria-label="Abas abertas"
        className="relative flex h-full items-end gap-0 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden bg-cartao pr-4 shadow-[inset_0_-1px_0_var(--borda)]"
      >
        {itens.map(({ aba, fantasma }) => {
          const modulo = moduloDaRota(aba.rota);
          const titulo = tituloDaAba(aba);
          const fixa = aba.id === abas[0]?.id;
          const ativa = !fantasma && aba.id === ativaId;
          const entrando = !fantasma && abrindo.has(aba.id);

          const elemento = (
            <div
              key={fantasma ? `saindo-${aba.id}` : aba.id}
              data-fixa={fixa ? "1" : undefined}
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
              style={
                fantasma
                  ? ({
                      "--aba-largura": `${fantasma.largura}px`,
                    } as React.CSSProperties)
                  : undefined
              }
              className={cn(
                "aba group flex max-w-56 shrink-0 items-center self-end rounded-t-lg",
                // O módulo é o "caminho" (Vendas ›): título neutro, com a cor só no ícone e no risco da aba ativa.
                fixa
                  ? "text-texto hover:bg-realce"
                  : ativa
                    ? "text-tinta"
                    : "text-suave hover:bg-realce hover:text-texto",
                entrando && "aba-abrindo",
                fantasma && "aba-fechando",
              )}
              // Botão do meio fecha a aba, como em navegadores.
              onAuxClick={(e) =>
                e.button === 1 && !fixa && !fantasma && void fechar(aba.id)
              }
            >
              <button
                type="button"
                role="tab"
                aria-selected={ativa}
                tabIndex={fantasma ? -1 : undefined}
                className={cn(
                  "relative z-10 flex h-9 min-w-0 items-center rounded-t-padrao text-sm font-medium",
                  fixa ? "gap-2 pl-2 pr-2" : "gap-1.5 pl-2.5 pr-0.5",
                )}
                title={titulo}
                onClick={() => ativar(aba.id)}
              >
                {fixa && (
                  <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-lg bg-primaria text-primaria-texto [&_svg]:size-4">
                    <IconeDoModulo id={modulo?.id ?? "inicio"} />
                  </span>
                )}
                <span className={cn("truncate", fixa && "font-semibold")}>
                  {titulo}
                </span>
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

          // A aba do módulo é fixa: gruda no começo da faixa e cobre o que rola por baixo dela.
          return fixa ? (
            <div
              key={aba.id}
              className={cn(
                "sticky left-0 z-20 flex shrink-0 items-end self-end bg-cartao pl-4 pr-0.5 shadow-[inset_0_-1px_0_var(--borda)] transition-shadow",
                rolada &&
                  "shadow-[inset_0_-1px_0_var(--borda),6px_0_6px_-6px_rgb(0_0_0/0.3)]",
              )}
            >
              {elemento}
            </div>
          ) : (
            elemento
          );
        })}
      </div>
      {ocultasNoFim > 0 && (
        <button
          type="button"
          tabIndex={-1}
          aria-label={`${ocultasNoFim} ${ocultasNoFim === 1 ? "aba escondida" : "abas escondidas"} no fim. Clique para ver`}
          title={`${ocultasNoFim} ${ocultasNoFim === 1 ? "aba escondida" : "abas escondidas"}`}
          className="absolute inset-y-0 right-0 z-30 flex w-16 items-center justify-end gap-0.5 bg-gradient-to-r from-transparent via-cartao/90 to-cartao pr-2 text-xs font-medium text-suave hover:text-texto"
          onClick={() =>
            faixa.current?.scrollTo({
              left: faixa.current.scrollWidth,
              behavior: "smooth",
            })
          }
        >
          +{ocultasNoFim}
          <IconeDireita />
        </button>
      )}
    </div>
  );
}
