import { useState } from "react";
import { cn } from "@/shared/lib/utils";

function iniciais(nome: string): string {
  const partes = nome.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (partes.length === 0) return "?";
  return ((partes[0]![0] ?? "") + (partes.length > 1 ? (partes[partes.length - 1]![0] ?? "") : "")).toUpperCase();
}

const cor = (nome: string) => [...nome].reduce((soma, letra) => soma + letra.codePointAt(0)!, 0) % 5;

/** A foto, quando houver, ou as iniciais do nome. Foto que não carrega volta para as iniciais. */
export function Avatar({ nome, foto, className }: { nome: string; foto?: string | null; className?: string }) {
  const [quebrada, setQuebrada] = useState<string | null>(null);
  return (
    <span aria-hidden="true" className={cn(`avatar-${cor(nome)}`, "inline-flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-semibold", className)}>
      {foto && foto !== quebrada ? <img src={foto} alt="" className="size-full object-cover" onError={() => setQuebrada(foto)} /> : iniciais(nome)}
    </span>
  );
}
