import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function Cartao({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("w-full max-w-md rounded-padrao border border-borda bg-cartao p-6 shadow-sm", className)} {...props} />;
}
