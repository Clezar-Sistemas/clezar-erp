import { useId, useMemo } from "react";
import svg from "@/assets/mascote/coruja-erp.svg?raw";
import { cn } from "@/shared/lib/utils";

/**
 * Coruja mascote do ClezarERP (animações em styles/mascote.css).
 * "dormindo" (padrão): olhos fechados, "Zzz" subindo e respiração; acorda ao passar o mouse.
 * "acordada": olhos abertos e piscando. "manutencao": de capacete e chave na asa. O tamanho vem do className (ex.: h-32 w-32).
 */
export function Mascote({ estado = "dormindo", className }: { estado?: "dormindo" | "acordada" | "manutencao"; className?: string }) {
  // Ids únicos por instância: com ids repetidos, uma cópia dentro de um pai oculto quebra as demais.
  const uid = useId().replace(/:/g, "");
  const html = useMemo(() => svg.replaceAll("mc-", `mc${uid}-`), [uid]);
  return (
    <span
      role="img"
      aria-label="Mascote coruja"
      data-estado={estado}
      className={cn("mascote-host inline-block [&>svg]:block [&>svg]:h-full [&>svg]:w-full", className)}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export function Marca({ className }: { className?: string }) {
  return (
    <span className={cn("font-semibold tracking-tight", className)}>
      Clezar<span className="text-marca">ERP</span>
    </span>
  );
}
