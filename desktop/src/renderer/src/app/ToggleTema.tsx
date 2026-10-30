import { useTema } from "@/shared/lib/tema";
import { IconeLua, IconeSol } from "@/shared/ui/icones";
import { cn } from "@/shared/lib/utils";

/** Alterna entre claro e escuro (a escolha fica guardada neste computador). */
export function ToggleTema({ className }: { className?: string }) {
  const { preferencia, escolher } = useTema();
  const escuro =
    preferencia === "escuro" || (preferencia === "sistema" && typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  return (
    <button
      type="button"
      className={cn("nao-arrastavel inline-flex size-9 items-center justify-center rounded-padrao text-suave hover:bg-realce hover:text-texto", className)}
      aria-label={escuro ? "Usar tema claro" : "Usar tema escuro"}
      title={escuro ? "Tema claro" : "Tema escuro"}
      onClick={() => escolher(escuro ? "claro" : "escuro")}
    >
      {escuro ? <IconeSol /> : <IconeLua />}
    </button>
  );
}
