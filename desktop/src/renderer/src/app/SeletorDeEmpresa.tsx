import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/app/Avatar";
import { IconeEngrenagem, IconeSeta } from "@/shared/ui/icones";
import { cn } from "@/shared/lib/utils";
import type { EmpresaResumo } from "@comum/tipos";

interface Props {
  empresas: EmpresaResumo[];
  ativaId: string | null;
  aoTrocar: (empresaId: string) => void;
  aoConfigurar: () => void;
}

/** A empresa ativa no topo: com mais de uma, abre a lista para trocar; ao lado, a engrenagem das configurações da empresa. */
export function SeletorDeEmpresa({ empresas, ativaId, aoTrocar, aoConfigurar }: Props) {
  const [aberto, setAberto] = useState(false);
  const area = useRef<HTMLDivElement>(null);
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
      <Avatar nome={ativa?.nome ?? ""} className="size-6 text-[0.65rem]" />
      <span className="max-w-48 truncate">{ativa?.nome}</span>
    </>
  );

  return (
    <div ref={area} className="relative flex items-center">
      {podeTrocar ? (
        <button
          type="button"
          className="flex h-9 items-center gap-2 rounded-padrao px-2 text-sm font-medium hover:bg-realce"
          aria-label={`Trocar empresa (atual: ${ativa?.nome ?? ""})`}
          aria-haspopup="menu"
          aria-expanded={aberto}
          onClick={() => setAberto((a) => !a)}
        >
          {rotulo}
          <IconeSeta className="text-suave" />
        </button>
      ) : (
        <span className="flex h-9 items-center gap-2 px-2 text-sm font-medium" title="Empresa ativa">
          {rotulo}
        </span>
      )}
      <button
        type="button"
        className="inline-flex size-9 items-center justify-center rounded-padrao text-suave hover:bg-realce hover:text-texto"
        aria-label="Configurações da empresa"
        title="Configurações da empresa"
        onClick={() => {
          setAberto(false);
          aoConfigurar();
        }}
      >
        <IconeEngrenagem />
      </button>
      {aberto && (
        <ul role="menu" aria-label="Empresas" className="absolute left-0 top-full z-30 mt-2 max-h-80 w-64 overflow-auto rounded-padrao border border-borda bg-cartao p-2 shadow-cartao">
          {empresas.map((empresa) => {
            const atual = empresa.id === ativaId;
            return (
              <li key={empresa.id} role="none">
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={atual}
                  className={cn("flex w-full items-center gap-2 rounded-padrao px-2 py-2 text-left text-sm hover:bg-realce", atual && "font-medium")}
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
