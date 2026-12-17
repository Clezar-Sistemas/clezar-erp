import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/app/Avatar";
import { SobreOApp } from "@/app/SobreOApp";
import { MinhaContaDialogo } from "@/app/MinhaContaDialogo";
import { OrdemDasColunasDialogo } from "@/app/OrdemDasColunasDialogo";
import { useSaida } from "@/shared/lib/useSaida";
import { useTema } from "@/shared/lib/tema";
import { IconeCadastros, IconeGrade, IconeLua, IconeSair, IconeSeta, IconeSol, IconeTeclado } from "@/shared/ui/icones";

/** A foto (ou as iniciais) da conta e o menu que ela abre: nome e login, Minha conta (foto e senha), trocar o tema (claro/escuro), ordenar as colunas dos módulos e Sair. Fecha com Esc ou clicando fora. */
export function MenuDoUsuario({ nome, login, fotoUrl, aoSair, aoAbrirAtalhos }: { nome: string; login: string; fotoUrl?: string | null; aoSair: () => void; aoAbrirAtalhos: () => void }) {
  const [contaAberta, setContaAberta] = useState(false);
  const [aberto, setAberto] = useState(false);
  const [ordemAberta, setOrdemAberta] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  const { preferencia, escolher } = useTema();
  const { montado, saindo, painel } = useSaida<HTMLDivElement>(aberto);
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

  const item = "flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-sm transition-colors hover:bg-realce";

  return (
    <div ref={area} className="relative">
      <button
        type="button"
        className="flex cursor-pointer items-center gap-2 rounded-full pr-1 text-sm hover:bg-realce [&>svg]:text-suave"
        aria-label={`Conta de ${nome}`}
        aria-haspopup="menu"
        aria-expanded={aberto}
        onClick={() => setAberto((a) => !a)}
      >
        <Avatar nome={nome} foto={fotoUrl} className="size-10" />
        <span aria-hidden="true" className="hidden max-w-40 truncate xl:inline">
          Olá, <span className="font-semibold">{nome.split(" ")[0]}</span>
        </span>
        <IconeSeta className={aberto ? "rotate-180 transition-transform duration-150" : "transition-transform duration-150"} />
      </button>
      {montado && (
        <div ref={painel} role="menu" data-saindo={saindo || undefined} className="painel-entrando menu-da-conta absolute right-0 top-full z-30 mt-3 w-64 rounded-3xl border border-borda bg-cartao p-2 shadow-cartao">
          <div className="flex items-center gap-3 border-b border-borda px-2 pb-3 pt-1.5">
            <Avatar nome={nome} foto={fotoUrl} className="size-11" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{nome}</p>
              <p className="truncate text-xs text-suave">{login}</p>
            </div>
          </div>
          <button
            type="button"
            role="menuitem"
            className={`${item} mt-1`}
            onClick={() => {
              setAberto(false);
              setContaAberta(true);
            }}
          >
            <IconeCadastros className="size-4 text-suave" />
            Minha conta
          </button>
          <button
            type="button"
            role="menuitem"
            className={item}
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
              setOrdemAberta(true);
            }}
          >
            <IconeGrade className="size-4 text-suave" />
            Ordem das colunas
          </button>
          <button
            type="button"
            role="menuitem"
            className={item}
            onClick={() => {
              setAberto(false);
              aoAbrirAtalhos();
            }}
          >
            <IconeTeclado className="size-4 text-suave" />
            Atalhos de teclado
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
          <div className="mt-1 border-t border-borda px-3 pb-1 pt-2.5">
            <SobreOApp />
          </div>
        </div>
      )}
      {contaAberta && <MinhaContaDialogo nome={nome} login={login} fotoUrl={fotoUrl} aoFechar={() => setContaAberta(false)} />}
      {ordemAberta && <OrdemDasColunasDialogo aoFechar={() => setOrdemAberta(false)} />}
    </div>
  );
}
