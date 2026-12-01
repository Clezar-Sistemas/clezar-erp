import type { HTMLAttributes } from "react";
import { cn } from "@/shared/lib/utils";

export function Cartao({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("w-full max-w-md janela-abrir vidro rounded-3xl border p-8", className)} {...props} />;
}
