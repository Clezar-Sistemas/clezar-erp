import type { HTMLAttributes } from "react";
import { cn } from "@/shared/lib/utils";

export function Cartao({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("w-full max-w-md rounded-2xl border border-borda bg-cartao p-8 shadow-cartao", className)} {...props} />;
}
