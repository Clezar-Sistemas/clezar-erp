import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/app/Avatar";
import { IconeSeta } from "@/shared/ui/icones";
import { useSaida } from "@/shared/lib/useSaida";
import { cn } from "@/shared/lib/utils";
import type { EmpresaResumo } from "@comum/tipos";

interface Props {
  empresas: EmpresaResumo[];
  ativaId: string | null;
  aoTrocar: (empresaId: string) => void;
}

/** A empresa ativa, embaixo da marca no topo: com mais de uma, abre a lista para trocar. */
export function SeletorDeEmpresa({ empresas, ativaId, aoTrocar }: Props) {
  const [aberto, setAberto] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  const { montado, saindo, painel } = useSaida<HTMLUListElement>(aberto);
  const ativa = empresas.find((e) => e.id === ativaId);
  const podeTrocar = empresas.length > 1;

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

  const rotulo = (
    <>
      <span className="max-w-48 min-w-0 truncate">{ativa?.nome}</span>
    </>
  );

  return (
    <div ref={area} className="seletor-de-empresa relative flex min-w-0 items-center">
      {podeTrocar ? (
        <button
          type="button"
          className="flex min-w-0 max-w-full cursor-pointer items-center gap-1 rounded-md text-xs text-suave hover:bg-realce hover:text-texto [&_svg]:size-3 [&_svg]:shrink-0"
          aria-label={`Trocar empresa (atual: ${ativa?.nome ?? ""})`}
          aria-haspopup="menu"
          aria-expanded={aberto}
          onClick={() => setAberto((a) => !a)}
        >
          {rotulo}
          <IconeSeta className={aberto ? "rotate-180 transition-transform duration-300" : "transition-transform duration-300"} />
        </button>
      ) : (
        <span className="flex min-w-0 max-w-full items-center text-xs text-suave" title="Empresa ativa">
          {rotulo}
        </span>
      )}
      {montado && (
        <ul ref={painel} role="menu" aria-label="Empresas" data-saindo={saindo || undefined} className="menu-descendo menu-da-esquerda absolute left-0 top-full z-30 mt-3 max-h-80 w-64 overflow-auto rounded-3xl border border-borda bg-cartao p-2 shadow-cartao">
          {empresas.map((empresa) => {
            const atual = empresa.id === ativaId;
            return (
              <li key={empresa.id} role="none">
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={atual}
                  className={cn("flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-sm transition-colors hover:bg-realce", atual && "font-medium")}
                  onClick={() => {
                    setAberto(false);
                    if (!atual) aoTrocar(empresa.id);
                  }}
                >
                  <Avatar nome={empresa.nome} className="size-6 text-[0.65rem]" />
                  <span className="truncate">{empresa.nome}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
