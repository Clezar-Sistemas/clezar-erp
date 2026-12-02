import { useState } from "react";
import { IconeFoto } from "@/shared/ui/icones";
import { cn } from "@/shared/lib/utils";

/** A foto do produto num quadradinho arredondado; sem foto (ou se ela não abrir), um ícone no lugar, do mesmo tamanho. */
export function MiniaturaDoProduto({ url, className }: { url: string | null; className?: string }) {
  const [falhou, setFalhou] = useState(false);
  const caixa = "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-borda";
  if (!url || falhou) {
    return (
      <span aria-hidden="true" className={cn(caixa, "bg-fundo-suave text-suave [&_svg]:size-1/2", className)}>
        <IconeFoto />
      </span>
    );
  }
  return <img src={url} alt="" loading="lazy" onError={() => setFalhou(true)} className={cn(caixa, "object-cover", className)} />;
}
