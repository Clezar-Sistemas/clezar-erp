import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Marca, Mascote } from "@/shared/ui/Mascote";

/** Quanto a coruja fica no centro antes de voar, quando abre os olhos e quanto dura o voo. */
const NO_CENTRO_MS = 600;
const ACORDA_MS = 260;
const VOO_MS = 550;

/**
 * Abertura de quem acabou de entrar, por cima do sistema já montado: a coruja salta no centro e acorda, o nome sobe, e ela voa
 * até o lugar dela no topo enquanto a tela aparece. `data-abertura` na raiz segura as animações de entrada do conteúdo
 * (global.css) até o voo começar.
 */
export function AberturaDoSistema({ aoTerminar }: { aoTerminar: () => void }) {
  const coruja = useRef<HTMLDivElement>(null);
  const fundo = useRef<HTMLDivElement>(null);
  const nome = useRef<HTMLDivElement>(null);
  const [acordada, setAcordada] = useState(false);
  const terminar = useRef(aoTerminar);
  terminar.current = aoTerminar;

  // Antes de pintar: o topo não pode mostrar a coruja dele enquanto esta ainda está a caminho.
  useLayoutEffect(() => {
    const raiz = document.documentElement;
    raiz.dataset["abertura"] = "centro";
    return () => {
      delete raiz.dataset["abertura"];
    };
  }, []);

  useEffect(() => {
    const acordar = setTimeout(() => setAcordada(true), ACORDA_MS);
    const voar = setTimeout(() => {
      document.documentElement.dataset["abertura"] = "voo";
      const de = coruja.current?.getBoundingClientRect();
      const para = document.querySelector(".logo-pulo .mascote-host")?.getBoundingClientRect();
      if (!de?.width || !para?.width || !coruja.current?.animate) {
        terminar.current();
        return;
      }
      const x = para.x + para.width / 2 - (de.x + de.width / 2);
      const y = para.y + para.height / 2 - (de.y + de.height / 2);
      const some = { duration: VOO_MS * 0.6, fill: "forwards" } as const;
      fundo.current?.animate({ opacity: 0 }, some);
      nome.current?.animate({ opacity: 0, transform: "translateY(8px)" }, { duration: 140, fill: "forwards" });
      const voo = coruja.current.animate(
        { transform: `translate(${x}px, ${y}px) scale(${para.width / de.width})` },
        { duration: VOO_MS, easing: "cubic-bezier(0.65, 0, 0.25, 1)", fill: "forwards" },
      );
      void voo.finished.then(() => terminar.current());
    }, NO_CENTRO_MS);
    return () => {
      clearTimeout(acordar);
      clearTimeout(voar);
    };
  }, []);

  return (
    <div aria-hidden="true" data-testid="abertura" className="pointer-events-none fixed inset-0 z-[100] grid place-items-center">
      <div ref={fundo} className="abertura-fundo absolute inset-0" />
      <div className="relative grid justify-items-center gap-4">
        <div ref={coruja} className="size-40">
          <Mascote estado={acordada ? "acordada" : "dormindo"} className="abertura-coruja size-full" />
        </div>
        <div ref={nome}>
          <Marca className="abertura-nome block text-3xl" />
        </div>
      </div>
    </div>
  );
}
