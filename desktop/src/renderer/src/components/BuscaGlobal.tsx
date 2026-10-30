import { useEffect, useId, useMemo, useRef, useState } from "react";
import { IconeBusca } from "@/components/icones";
import { IconeDoItemDeModulo, IconeDoModulo } from "@/components/iconesDeModulo";
import { entradasDeBusca, pesquisar, type EntradaDeBusca } from "@/lib/busca";
import type { Modulo } from "@/lib/modulos";
import { cn } from "@/lib/utils";

interface Props {
  aberta: boolean;
  aoAbrir: () => void;
  aoFechar: () => void;
  modulos: Modulo[];
  aoEscolher: (entrada: EntradaDeBusca) => void;
}

/**
 * Pesquisa de qualquer módulo ou tela do sistema, no topo. Fechada é só a lupa; aberta (clique ou Ctrl/⌘+K)
 * vira uma pílula que cresce no lugar, com a lista logo abaixo, sem tela por cima. Setas escolhem, Enter abre,
 * Esc ou clique fora fecham.
 */
export function BuscaGlobal({ aberta, aoAbrir, aoFechar, modulos, aoEscolher }: Props) {
  const raiz = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const [consulta, setConsulta] = useState("");
  const [ativo, setAtivo] = useState(0);
  const idLista = useId();
  const entradas = useMemo(() => entradasDeBusca(modulos), [modulos]);
  const resultados = useMemo(() => pesquisar(entradas, consulta, 20), [entradas, consulta]);
  const escolhiveis = resultados.filter((r) => r.disponivel);
  const ativa = escolhiveis[ativo];
  // O topo se atualiza por outros motivos enquanto a busca está aberta: o efeito de abertura não pode reiniciar (e apagar o texto).
  const fechar = useRef(aoFechar);
  fechar.current = aoFechar;

  useEffect(() => {
    if (!aberta) return;
    setConsulta("");
    setAtivo(0);
    campo.current?.focus();
    const fora = (e: MouseEvent) => {
      if (!raiz.current?.contains(e.target as Node)) fechar.current();
    };
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, [aberta]);

  useEffect(() => setAtivo(0), [consulta]);

  function escolher(entrada: EntradaDeBusca | undefined) {
    if (!entrada || !entrada.disponivel) return;
    aoFechar();
    aoEscolher(entrada);
  }

  function aoTeclar(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      aoFechar();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (escolhiveis.length > 0) setAtivo((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + escolhiveis.length) % escolhiveis.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      escolher(ativa);
    }
  }

  // O item ativo acompanha as setas mesmo quando a lista rola.
  useEffect(() => {
    if (aberta && ativa) document.getElementById(idOpcao(ativa.rota))?.scrollIntoView?.({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ativa, aberta]);

  const idOpcao = (rota: string) => `${idLista}-${rota.replace(/[^a-z0-9]/gi, "-")}`;

  return (
    <div
      ref={raiz}
      // Centrada no topo; o espaço entre a marca e os botões da direita limita a largura.
      className={cn("absolute left-1/2 top-2.5 z-50 -translate-x-1/2 transition-[width] duration-300 ease-out", aberta ? "w-[min(34rem,calc(100vw-40rem))] min-w-72" : "w-9")}
    >
      <div className={cn("flex h-9 items-center overflow-hidden rounded-full border transition-colors duration-300", aberta ? "border-borda bg-cartao shadow-sm" : "border-transparent hover:bg-realce")}>
        <button
          type="button"
          className="inline-flex size-9 shrink-0 items-center justify-center text-suave hover:text-texto"
          aria-label="Pesquisar módulos e operações"
          aria-expanded={aberta}
          onClick={() => (aberta ? campo.current?.focus() : aoAbrir())}
        >
          <IconeBusca width={20} height={20} />
        </button>
        {aberta && (
          <input
            ref={campo}
            value={consulta}
            onChange={(e) => setConsulta(e.target.value)}
            onKeyDown={aoTeclar}
            role="combobox"
            aria-label="Pesquisar menus"
            aria-expanded="true"
            aria-controls={idLista}
            aria-activedescendant={ativa ? idOpcao(ativa.rota) : undefined}
            aria-autocomplete="list"
            placeholder="Pesquisar menus..."
            className="min-w-0 flex-1 bg-transparent pr-4 text-sm outline-none placeholder:text-suave"
          />
        )}
      </div>

      {aberta && (
        <ul
          id={idLista}
          role="listbox"
          aria-label="Resultados"
          className="absolute inset-x-0 top-full mt-2 max-h-[60vh] overflow-y-auto rounded-2xl border border-borda bg-cartao p-1.5 shadow-lg"
        >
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
                data-modulo={r.moduloId}
                onMouseEnter={() => r.disponivel && setAtivo(escolhiveis.indexOf(r))}
                onClick={() => escolher(r)}
                className={cn("flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 text-sm", selecionada && "bg-realce", !r.disponivel && "cursor-not-allowed opacity-50")}
              >
                {/* Cada resultado leva o ícone na cor do módulo a que pertence. */}
                <span aria-hidden="true" className="inline-flex shrink-0 text-primaria [&_svg]:size-5">
                  {r.ehModulo ? <IconeDoModulo id={r.moduloId} /> : <IconeDoItemDeModulo icone={r.icone} />}
                </span>
                <span className="font-medium">{r.titulo}</span>
                <span className="ml-auto truncate pl-3 text-xs text-suave">{r.disponivel ? r.trilha : `${r.trilha} · em breve`}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
