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
      {ativa?.logoUrl && (
        <img
          src={ativa.logoUrl}
          alt=""
          draggable={false}
          className="!size-8 shrink-0 rounded-full object-cover"
        />
      )}
      <span className="max-w-48 min-w-0 truncate">{ativa?.nome}</span>
    </>
  );

  return (
    <div
      ref={area}
      className="seletor-de-empresa relative flex min-w-0 items-center"
    >
      {podeTrocar ? (
        <button
          type="button"
          className="flex min-w-0 max-w-full cursor-pointer items-center gap-1.5 rounded-md text-sm text-suave hover:bg-realce hover:text-texto [&_svg]:size-3 [&_svg]:shrink-0"
          aria-label={`Trocar empresa (atual: ${ativa?.nome ?? ""})`}
          aria-haspopup="menu"
          aria-expanded={aberto}
          onClick={() => setAberto((a) => !a)}
        >
          {rotulo}
          <IconeSeta
            className={
              aberto
                ? "rotate-180 transition-transform duration-300"
                : "transition-transform duration-300"
            }
          />
        </button>
      ) : (
        <span
          className="flex min-w-0 max-w-full items-center gap-1.5 text-sm text-suave"
          title="Empresa ativa"
        >
          {rotulo}
        </span>
      )}
      {montado && (
        <div className="absolute left-1/2 top-full z-30 -translate-x-1/2">
          <ul
            ref={painel}
            role="menu"
            aria-label="Empresas"
            data-saindo={saindo || undefined}
            className="menu-descendo mt-3 max-h-80 w-64 overflow-auto rounded-3xl border border-borda bg-cartao p-2 shadow-cartao"
          >
            {empresas.map((empresa) => {
              const atual = empresa.id === ativaId;
              return (
                <li key={empresa.id} role="none">
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={atual}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-sm transition-colors hover:bg-realce",
                      atual && "font-medium",
                    )}
                    onClick={() => {
                      setAberto(false);
                      if (!atual) aoTrocar(empresa.id);
                    }}
                  >
                    {empresa.logoUrl ? (
                      <img
                        src={empresa.logoUrl}
                        alt=""
                        draggable={false}
                        className="size-8 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <Avatar nome={empresa.nome} className="size-8 text-xs" />
                    )}
                    <span className="truncate">{empresa.nome}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
