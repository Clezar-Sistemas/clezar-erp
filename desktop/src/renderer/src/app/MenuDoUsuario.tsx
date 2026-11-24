import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/app/Avatar";
import { useTema } from "@/shared/lib/tema";
import { IconeLua, IconeSair, IconeSol } from "@/shared/ui/icones";

/** A foto (iniciais) da conta e o menu que ela abre: nome e login, trocar o tema (claro/escuro) e Sair. Fecha com Esc ou clicando fora. */
export function MenuDoUsuario({ nome, login, aoSair }: { nome: string; login: string; aoSair: () => void }) {
  const [aberto, setAberto] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  const { preferencia, escolher } = useTema();
  const escuro = preferencia === "escuro" || (preferencia === "sistema" && typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      if (!area.current?.contains(e.target as Node)) setAberto(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);

  const item = "flex w-full items-center gap-2 rounded-padrao px-2 py-2 text-left text-sm hover:bg-realce";

  return (
    <div ref={area} className="relative">
      <button
        type="button"
        className="rounded-full hover:ring-2 hover:ring-borda"
        aria-label={`Conta de ${nome}`}
        aria-haspopup="menu"
        aria-expanded={aberto}
        onClick={() => setAberto((a) => !a)}
      >
        <Avatar nome={nome} className="size-9" />
      </button>
      {aberto && (
        <div role="menu" className="menu-descendo absolute right-0 top-full z-30 mt-2 w-60 rounded-padrao border border-borda bg-cartao p-2 shadow-cartao">
          <div className="px-2 py-1.5">
            <p className="truncate text-sm font-medium">{nome}</p>
            <p className="truncate text-xs text-suave">{login}</p>
          </div>
          <button
            type="button"
            role="menuitem"
            className={`${item} mt-1`}
            onClick={() => {
              setAberto(false);
              escolher(escuro ? "claro" : "escuro");
            }}
          >
            {escuro ? <IconeSol className="size-4 text-suave" /> : <IconeLua className="size-4 text-suave" />}
            {escuro ? "Usar tema claro" : "Usar tema escuro"}
          </button>
          <button
            type="button"
            role="menuitem"
            className={item}
            onClick={() => {
              setAberto(false);
              aoSair();
            }}
          >
            <IconeSair className="size-4 text-suave" />
            Sair
          </button>
        </div>
      )}
    </div>
  );
}
