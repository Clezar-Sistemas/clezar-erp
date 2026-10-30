import { useEffect, useId, useMemo, useRef, useState } from "react";
import { IconeBusca } from "@/components/icones";
import { entradasDeBusca, pesquisar, type EntradaDeBusca } from "@/lib/busca";
import type { Modulo } from "@/lib/modulos";
import { cn } from "@/lib/utils";

interface Props {
  aberta: boolean;
  aoFechar: () => void;
  modulos: Modulo[];
  aoEscolher: (entrada: EntradaDeBusca) => void;
}

/** Pesquisa de qualquer módulo ou tela do sistema (lupa do topo, Ctrl/⌘+K). Setas escolhem, Enter abre, Esc fecha. */
export function BuscaGlobal({ aberta, aoFechar, modulos, aoEscolher }: Props) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const [consulta, setConsulta] = useState("");
  const [ativo, setAtivo] = useState(0);
  const idLista = useId();
  const entradas = useMemo(() => entradasDeBusca(modulos), [modulos]);
  const resultados = useMemo(() => pesquisar(entradas, consulta), [entradas, consulta]);
  const escolhiveis = resultados.filter((r) => r.disponivel);

  useEffect(() => {
    const el = dialogo.current;
    if (!el) return;
    if (aberta && !el.open) {
      setConsulta("");
      setAtivo(0);
      el.showModal();
      campo.current?.focus();
    }
    if (!aberta && el.open) el.close();
  }, [aberta]);

  useEffect(() => setAtivo(0), [consulta]);

  function escolher(entrada: EntradaDeBusca | undefined) {
    if (!entrada || !entrada.disponivel) return;
    aoFechar();
    aoEscolher(entrada);
  }

  function aoTeclar(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (escolhiveis.length === 0) return;
      setAtivo((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + escolhiveis.length) % escolhiveis.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      escolher(escolhiveis[ativo]);
    }
  }

  const idOpcao = (rota: string) => `${idLista}-${rota.replace(/[^a-z0-9]/gi, "-")}`;
  const ativa = escolhiveis[ativo];

  return (
    <dialog
      ref={dialogo}
      aria-label="Pesquisar no sistema"
      onCancel={(e) => {
        e.preventDefault();
        aoFechar();
      }}
      onClick={(e) => {
        if (e.target === dialogo.current) aoFechar();
      }}
      className="mx-auto mt-[12vh] w-[min(34rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-borda bg-cartao p-0 shadow-lg"
    >
      <div className="flex items-center gap-2 border-b border-borda px-4">
        <IconeBusca className="shrink-0 text-suave" />
        <input
          ref={campo}
          value={consulta}
          onChange={(e) => setConsulta(e.target.value)}
          onKeyDown={aoTeclar}
          role="combobox"
          aria-expanded="true"
          aria-controls={idLista}
          aria-activedescendant={ativa ? idOpcao(ativa.rota) : undefined}
          aria-autocomplete="list"
          placeholder="Pesquisar módulos e operações"
          className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-suave"
        />
      </div>
      <ul id={idLista} role="listbox" aria-label="Resultados" className="max-h-[50vh] overflow-y-auto p-2">
        {resultados.length === 0 && <li className="px-3 py-6 text-center text-sm text-suave">Nada encontrado para “{consulta.trim()}”.</li>}
        {resultados.map((r) => {
          const selecionada = r === ativa;
          return (
            <li
              key={r.rota}
              id={idOpcao(r.rota)}
              role="option"
              aria-selected={selecionada}
              aria-disabled={!r.disponivel}
              onMouseEnter={() => r.disponivel && setAtivo(escolhiveis.indexOf(r))}
              onClick={() => escolher(r)}
              className={cn(
                "flex cursor-pointer items-center justify-between gap-3 rounded-padrao px-3 py-2 text-sm",
                selecionada && "bg-realce",
                !r.disponivel && "cursor-not-allowed opacity-50",
              )}
            >
              <span className="font-medium">{r.titulo}</span>
              <span className="truncate text-xs text-suave">{r.disponivel ? r.trilha : `${r.trilha} · em breve`}</span>
            </li>
          );
        })}
      </ul>
    </dialog>
  );
}
