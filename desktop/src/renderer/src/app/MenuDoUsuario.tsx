import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/app/Avatar";

/** O avatar do topo e o menu da conta (nome, login e Sair). Fecha com Esc ou clicando fora. */
export function MenuDoUsuario({ nome, login, aoSair }: { nome: string; login: string; aoSair: () => void }) {
  const [usuarioAberto, setUsuarioAberto] = useState(false);
  const areaDoUsuario = useRef<HTMLDivElement>(null);

  // O menu do usuário fecha com Esc ou clicando fora.
  useEffect(() => {
    if (!usuarioAberto) return;
    const fora = (e: MouseEvent) => {
      if (!areaDoUsuario.current?.contains(e.target as Node)) setUsuarioAberto(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setUsuarioAberto(false);
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [usuarioAberto]);

  return (
    <div ref={areaDoUsuario} className="relative">
      <button
        type="button"
        className="rounded-full hover:ring-2 hover:ring-borda"
        aria-label={`Conta de ${nome}`}
        aria-haspopup="menu"
        aria-expanded={usuarioAberto}
        onClick={() => setUsuarioAberto((a) => !a)}
      >
        <Avatar nome={nome} className="size-9" />
      </button>
      {usuarioAberto && (
        <div role="menu" className="absolute right-0 top-full z-30 mt-2 w-60 rounded-padrao border border-borda bg-cartao p-2 shadow-cartao">
          <div className="px-2 py-1.5">
            <p className="truncate text-sm font-medium">{nome}</p>
            <p className="truncate text-xs text-suave">{login}</p>
          </div>
          <button
            type="button"
            role="menuitem"
            className="mt-1 w-full rounded-padrao px-2 py-2 text-left text-sm hover:bg-realce"
            onClick={() => {
              setUsuarioAberto(false);
              aoSair();
            }}
          >
            Sair
          </button>
        </div>
      )}
    </div>
  );
}
