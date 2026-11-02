import { cn } from "@/shared/lib/utils";

function iniciais(nome: string): string {
  const partes = nome.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (partes.length === 0) return "?";
  return ((partes[0]![0] ?? "") + (partes.length > 1 ? (partes[partes.length - 1]![0] ?? "") : "")).toUpperCase();
}

export function Avatar({ nome, className }: { nome: string; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-fundo-suave text-xs font-semibold text-texto", className)}>
      {iniciais(nome)}
    </span>
  );
}
