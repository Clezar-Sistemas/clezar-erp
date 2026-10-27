import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const variantes = cva(
  "inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primaria disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variante: {
        primaria: "bg-primaria text-primaria-texto hover:opacity-90",
        contorno: "border border-borda bg-cartao hover:bg-black/5",
        fantasma: "hover:bg-black/5",
      },
      tamanho: { padrao: "h-10 px-4", pequeno: "h-8 px-3" },
    },
    defaultVariants: { variante: "primaria", tamanho: "padrao" },
  },
);

export type PropsBotao = ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof variantes>;

export function Button({ className, variante, tamanho, ...props }: PropsBotao) {
  return <button className={cn(variantes({ variante, tamanho }), className)} {...props} />;
}
