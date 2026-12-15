import { useState, type HTMLAttributes, type SyntheticEvent } from "react";
import { Mascote } from "@/shared/ui/Mascote";
import { NuvensDeSonho } from "@/shared/ui/NuvensDeSonho";
import { Engrenagens } from "@/shared/ui/Engrenagens";
import { cn } from "@/shared/lib/utils";

/**
 * O cartão das telas de entrada (login, servidor, escolha de empresa): de vidro, dividido, com o conteúdo à esquerda e a
 * coruja da marca num quadro à direita. Ela acorda quando a pessoa clica ou digita num campo (o foco automático do primeiro
 * campo não conta) e volta a dormir se sair dos campos sem ter escrito nada. Em janela estreita o quadro some.
 * Com `manutencao`, o quadro mostra a coruja trabalhando (telas em que não dá para entrar).
 */
export function CartaoDeEntrada({ className, children, manutencao = false, ...props }: HTMLAttributes<HTMLDivElement> & { manutencao?: boolean }) {
  const [acordada, setAcordada] = useState(false);
  const acordar = (e: SyntheticEvent) => e.target instanceof HTMLInputElement && setAcordada(true);

  return (
    <div data-modulo="inicio" className="cartao-de-entrada janela-abrir grid max-h-full w-full max-w-md grid-cols-1 gap-3 overflow-auto rounded-[2rem] p-3 md:max-w-4xl md:grid-cols-2" {...props}>
      <div
        onClickCapture={acordar}
        onInputCapture={acordar}
        onBlur={(e) => {
          if (e.relatedTarget instanceof HTMLInputElement) return;
          const escreveu = [...e.currentTarget.querySelectorAll("input")].some((campo) => campo.value !== "");
          if (!escreveu) setAcordada(false);
        }}
        className={cn("cascata flex min-w-0 flex-col justify-center px-6 py-8 md:min-h-[34rem] md:px-10", className)}>{children}</div>
      <div className="quadro-da-coruja relative hidden items-center justify-center overflow-hidden rounded-3xl p-6 md:flex">
        <NuvensDeSonho />
        {manutencao && <Engrenagens />}
        <Mascote estado={manutencao ? "manutencao" : acordada ? "acordada" : "dormindo"} className="relative top-6 aspect-square w-4/5" />
      </div>
    </div>
  );
}
