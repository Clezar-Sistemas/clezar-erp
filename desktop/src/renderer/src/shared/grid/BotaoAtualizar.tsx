import { useEffect, useState } from "react";
import { IconeAtualizar } from "@/shared/ui/icones";
import { cn } from "@/shared/lib/utils";

/** Consulta a lista de novo; fica logo à direita da pesquisa. O ícone termina a volta antes de parar, mesmo que a consulta seja rápida. */
export function BotaoAtualizar({ carregando, aoAtualizar }: { carregando: boolean; aoAtualizar: () => void }) {
  const [girando, setGirando] = useState(false);
  useEffect(() => {
    if (carregando) setGirando(true);
  }, [carregando]);

  return (
    <button
      type="button"
      className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-suave hover:bg-realce hover:text-texto disabled:cursor-default"
      aria-label="Atualizar"
      title="Consultar de novo com os filtros atuais"
      disabled={carregando}
      onClick={aoAtualizar}
    >
      <IconeAtualizar
        width={18}
        height={18}
        className={cn(girando && "animate-spin motion-reduce:animate-none")}
        onAnimationIteration={() => {
          if (!carregando) setGirando(false);
        }}
      />
    </button>
  );
}
