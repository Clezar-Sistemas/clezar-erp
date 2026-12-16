import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { cn } from "@/shared/lib/utils";
import { alternar, entre, normalizar } from "./selecaoMultipla";

interface Props {
  rotulo: string;
  opcoes: { valor: string; rotulo: string }[];
  /** Os escolhidos. Vazio é "sem filtro": todas as pílulas aparecem acesas. */
  valores: string[];
  aoMudar: (valores: string[]) => void;
}

/**
 * Escolha de uma ou várias opções em pílulas: clique escolhe só aquela; Cmd/Ctrl com clique (ou Enter) liga e desliga;
 * arrastar de uma pílula a outra escolhe o trecho. No teclado, o Tab entra no grupo uma vez e as setas andam entre as pílulas; com
 * Cmd/Ctrl, escolhem o trecho desde onde começaram, como o arrasto.
 */
export function SegmentadoMultiplo({ rotulo, opcoes, valores, aoMudar }: Props) {
  const todos = opcoes.map((o) => o.valor);
  const aceso = (valor: string) => valores.length === 0 || valores.includes(valor);
  /** A pílula que o Tab alcança: a última focada ou, antes disso, a primeira acesa. */
  const [focada, setFocada] = useState<string | null>(null);
  const alcancavel = focada && todos.includes(focada) ? focada : todos.find(aceso);
  /** Onde começou o trecho que Cmd/Ctrl + setas está esticando. */
  const ancora = useRef<string | null>(null);
  /** O arrasto em curso: de onde saiu, o que já estava (com Cmd/Ctrl, o trecho soma) e se passou para outra pílula. */
  const arrasto = useRef<{ ancora: string; base: string[]; andou: boolean } | null>(null);
  /** O clique que o navegador dispara ao fim de um arrasto não vale como escolha. */
  const arrastou = useRef(false);

  useEffect(() => {
    const soltar = () => {
      arrastou.current = arrasto.current?.andou ?? false;
      arrasto.current = null;
    };
    window.addEventListener("pointerup", soltar);
    window.addEventListener("pointercancel", soltar);
    return () => {
      window.removeEventListener("pointerup", soltar);
      window.removeEventListener("pointercancel", soltar);
    };
  }, []);

  function escolher(valor: string, somar: boolean) {
    aoMudar(normalizar(todos, somar ? alternar(todos, valores, valor) : [valor]));
  }

  function aoApertar(valor: string, e: PointerEvent<HTMLButtonElement>) {
    if (e.button !== 0) return;
    // No toque, o navegador prende o ponteiro na primeira pílula; soltando, as outras percebem o dedo passar.
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    arrastou.current = false;
    ancora.current = null;
    arrasto.current = { ancora: valor, base: e.metaKey || e.ctrlKey ? valores : [], andou: false };
  }

  function aoPassar(valor: string) {
    const atual = arrasto.current;
    if (!atual || (!atual.andou && valor === atual.ancora)) return;
    atual.andou = true;
    const trecho = entre(todos, atual.ancora, valor);
    aoMudar(normalizar(todos, [...atual.base, ...trecho]));
  }

  function aoClicar(valor: string, e: MouseEvent) {
    if (arrastou.current && e.detail > 0) {
      arrastou.current = false;
      return;
    }
    escolher(valor, e.metaKey || e.ctrlKey);
  }

  function aoTeclar(valor: string, e: KeyboardEvent<HTMLButtonElement>) {
    const i = todos.indexOf(valor);
    const destino = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: todos.length - 1 }[e.key];
    if (destino !== undefined && !e.altKey) {
      // A lista embaixo também usa as setas: aqui elas só andam no filtro.
      e.preventDefault();
      e.stopPropagation();
      const esticando = e.metaKey || e.ctrlKey;
      // Andando, as pontas dão a volta; esticando um trecho, ele para nelas.
      const chegada = esticando ? Math.max(0, Math.min(todos.length - 1, destino)) : (destino + todos.length) % todos.length;
      if (esticando) {
        ancora.current ??= valor;
        aoMudar(normalizar(todos, entre(todos, ancora.current, todos[chegada]!)));
      } else ancora.current = null;
      (e.currentTarget.parentElement?.children[chegada] as HTMLElement | undefined)?.focus();
      return;
    }
    // Soltando as setas para fazer outra coisa, o próximo trecho começa de onde estiver.
    if (e.key !== "Meta" && e.key !== "Control") ancora.current = null;
    if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey)) return;
    e.preventDefault();
    e.stopPropagation();
    escolher(valor, true);
  }

  return (
    <div role="group" aria-label={rotulo} title="Cmd/Ctrl + clique (ou Enter) marca mais de um; arrastar, ou Cmd/Ctrl + setas, marca vários de uma vez." className="flex select-none rounded-full bg-campo p-1 text-xs">
      {opcoes.map((o) => (
        <button
          key={o.valor}
          type="button"
          aria-pressed={aceso(o.valor)}
          tabIndex={o.valor === alcancavel ? 0 : -1}
          onFocus={() => setFocada(o.valor)}
          onKeyUp={(e) => {
            if (e.key === "Meta" || e.key === "Control") ancora.current = null;
          }}
          className={cn("h-8 cursor-pointer whitespace-nowrap rounded-full px-3.5 font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-borda-forte", aceso(o.valor) ? "bg-cartao text-texto shadow-sm" : "text-suave hover:bg-realce hover:text-texto focus-visible:bg-realce")}
          onPointerDown={(e) => aoApertar(o.valor, e)}
          onPointerEnter={() => aoPassar(o.valor)}
          onClick={(e) => aoClicar(o.valor, e)}
          onKeyDown={(e) => aoTeclar(o.valor, e)}
        >
          {o.rotulo}
        </button>
      ))}
    </div>
  );
}
