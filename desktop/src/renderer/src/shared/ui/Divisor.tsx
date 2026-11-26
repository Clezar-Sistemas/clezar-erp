import { useState, type PointerEvent as EventoDePonteiro } from "react";

const PASSO_DO_TECLADO = 16;

interface Limites {
  padrao: number;
  minima: number;
  maxima: number;
}

/** A largura de uma coluna que a pessoa ajusta, lembrada neste computador (preferência de quem usa, não da empresa). */
export function useLarguraAjustavel(chave: string, { padrao, minima, maxima }: Limites) {
  const dentroDosLimites = (valor: number) => Math.min(maxima, Math.max(minima, Math.round(valor)));
  const [largura, setLargura] = useState(() => {
    try {
      const guardada = Number(localStorage.getItem(chave));
      return guardada ? dentroDosLimites(guardada) : padrao;
    } catch {
      return padrao;
    }
  });

  function definir(valor: number) {
    const nova = dentroDosLimites(valor);
    setLargura(nova);
    try {
      localStorage.setItem(chave, String(nova));
    } catch {
      // sem armazenamento, vale só até fechar
    }
  }

  return { largura, minima, maxima, definir, restaurar: () => definir(padrao) };
}

interface Props {
  rotulo: string;
  coluna: ReturnType<typeof useLarguraAjustavel>;
  /** De que lado do divisor está a coluna que ele redimensiona. */
  lado: "esquerda" | "direita";
  className?: string;
}

/** A linha entre duas colunas: arraste, use as setas ou clique duas vezes para voltar ao padrão. */
export function Divisor({ rotulo, coluna, lado, className = "" }: Props) {
  const sentido = lado === "esquerda" ? 1 : -1;

  function comecar(e: EventoDePonteiro<HTMLDivElement>) {
    e.preventDefault();
    const alvo = (lado === "esquerda" ? e.currentTarget.previousElementSibling : e.currentTarget.nextElementSibling) as HTMLElement | null;
    // Com pouco espaço a coluna pode estar menor que a largura guardada: o arrasto parte do que está na tela.
    const inicial = alvo?.offsetWidth || coluna.largura;
    const inicio = e.clientX;
    const mover = (m: PointerEvent) => coluna.definir(inicial + (m.clientX - inicio) * sentido);
    const soltar = () => {
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
    };
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
  }

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={rotulo}
      aria-valuenow={coluna.largura}
      aria-valuemin={coluna.minima}
      aria-valuemax={coluna.maxima}
      tabIndex={0}
      title="Arraste para mudar a largura. Duplo clique volta ao padrão."
      className={`relative z-10 w-px shrink-0 cursor-col-resize touch-none bg-borda transition-colors before:absolute before:inset-y-0 before:-inset-x-1.5 hover:bg-primaria focus-visible:bg-primaria focus-visible:outline-none ${className}`}
      onPointerDown={comecar}
      onDoubleClick={coluna.restaurar}
      onKeyDown={(e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        coluna.definir(coluna.largura + (e.key === "ArrowRight" ? PASSO_DO_TECLADO : -PASSO_DO_TECLADO) * sentido);
      }}
    />
  );
}
