import { useEffect, useId, useMemo, useRef, useState } from "react";
import { IconeSeta } from "@/shared/ui/icones";
import { cn } from "@/shared/lib/utils";

export interface OpcaoDaLista {
  valor: string;
  rotulo: string;
}

interface Props {
  id?: string;
  valor: string;
  aoMudar: (valor: string) => void;
  opcoes: OpcaoDaLista[];
  /** Pode digitar para filtrar a lista. O texto digitado vale como valor mesmo fora da lista (ex.: cidade que a lista não traz). */
  digitavel?: boolean;
  placeholder?: string;
  desabilitado?: boolean;
  aoSair?: () => void;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}

const semAcento = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/**
 * Lista de escolha própria do sistema (no lugar do <select> nativo, que usa o menu do macOS/Windows):
 * mesma aparência dos campos, abre logo abaixo, navega pelas setas e, se `digitavel`, filtra enquanto se digita.
 */
export function Combobox({ id, valor, aoMudar, opcoes, digitavel = false, placeholder, desabilitado, aoSair, ...aria }: Props) {
  const idLista = useId();
  const [aberta, setAberta] = useState(false);
  const [consulta, setConsulta] = useState<string | null>(null); // null: ainda não digitou, mostra tudo
  const [ativa, setAtiva] = useState(0);
  const caixa = useRef<HTMLDivElement>(null);
  const lista = useRef<HTMLUListElement>(null);

  const rotuloDoValor = opcoes.find((o) => o.valor === valor)?.rotulo ?? valor;
  const visiveis = useMemo(() => {
    if (!digitavel || !consulta) return opcoes;
    const q = semAcento(consulta);
    return opcoes.filter((o) => semAcento(o.rotulo).includes(q));
  }, [opcoes, digitavel, consulta]);

  useEffect(() => {
    lista.current?.children[ativa]?.scrollIntoView?.({ block: "nearest" });
  }, [ativa, aberta]);

  function abrir() {
    if (desabilitado || aberta) return;
    setConsulta(null);
    setAtiva(Math.max(0, opcoes.findIndex((o) => o.valor === valor)));
    setAberta(true);
  }

  function fechar() {
    setAberta(false);
    setConsulta(null);
  }

  function escolher(o: OpcaoDaLista) {
    aoMudar(o.valor);
    fechar();
  }

  function aoTeclar(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!aberta) return abrir();
      setAtiva((i) => Math.min(Math.max(i + (e.key === "ArrowDown" ? 1 : -1), 0), visiveis.length - 1));
    } else if (e.key === "Enter" && aberta) {
      e.preventDefault();
      const o = visiveis[ativa];
      if (o) escolher(o);
    } else if (e.key === "Escape" && aberta) {
      e.preventDefault();
      e.stopPropagation();
      fechar();
    } else if (!digitavel && (e.key === " " || e.key === "Enter")) {
      e.preventDefault();
      abrir();
    }
  }

  return (
    <div ref={caixa} className="relative">
      <input
        id={id}
        role="combobox"
        aria-expanded={aberta}
        aria-controls={idLista}
        aria-autocomplete={digitavel ? "list" : "none"}
        autoComplete="off"
        readOnly={!digitavel}
        disabled={desabilitado}
        placeholder={placeholder}
        value={aberta && digitavel && consulta !== null ? consulta : rotuloDoValor}
        onChange={(e) => {
          setConsulta(e.target.value);
          setAtiva(0);
          setAberta(true);
          aoMudar(e.target.value);
        }}
        onFocus={() => digitavel && abrir()}
        onClick={abrir}
        onBlur={() => {
          fechar();
          aoSair?.();
        }}
        onKeyDown={aoTeclar}
        className={cn(
          "h-10 w-full rounded-padrao border border-borda-forte bg-fundo pl-3 pr-9 text-sm text-texto placeholder:text-suave focus-visible:border-foco focus-visible:shadow-[inset_0_0_0_1px_var(--foco)] focus-visible:outline-none disabled:opacity-60 aria-[invalid=true]:border-perigo",
          !digitavel && "cursor-pointer",
        )}
        {...aria}
      />
      <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-suave">
        <IconeSeta />
      </span>
      {aberta && visiveis.length > 0 && (
        <ul
          ref={lista}
          id={idLista}
          role="listbox"
          className="absolute left-0 right-0 top-full z-30 mt-1 max-h-60 overflow-auto rounded-padrao border border-borda bg-cartao p-1 shadow-lg"
        >
          {visiveis.map((o, i) => (
            <li
              key={o.valor || "vazio"}
              role="option"
              aria-selected={o.valor === valor}
              // mousedown antes do blur do campo: senão a lista fecha antes do clique chegar.
              onMouseDown={(e) => {
                e.preventDefault();
                escolher(o);
              }}
              onMouseEnter={() => setAtiva(i)}
              className={cn("cursor-pointer rounded-padrao px-3 py-2 text-sm", i === ativa && "bg-realce", o.valor === valor && "font-medium text-tinta")}
            >
              {o.rotulo}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
