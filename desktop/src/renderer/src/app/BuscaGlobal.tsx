import { Fragment, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import { IconeBusca } from "@/shared/ui/icones";
import { IconeDoItemDeModulo, IconeDoModulo } from "@/app/iconesDeModulo";
import { entradasDeBusca, pesquisar, type EntradaDeBusca } from "@/app/busca";
import type { Modulo } from "@/app/modulos";
import { ehMac } from "@/app/atalhos";
import { cn } from "@/shared/lib/utils";

interface Props {
  aberta: boolean;
  aoAbrir: () => void;
  aoFechar: () => void;
  modulos: Modulo[];
  aoEscolher: (entrada: EntradaDeBusca) => void;
}

/** Quanto a lista leva para sumir (o texto só é limpo depois, para ela não mudar no meio da saída). */
const SAIDA_DA_LISTA_MS = 240;

/**
 * Junta os resultados por módulo, na ordem em que cada módulo aparece primeiro: o módulo vem antes das telas dele, e as telas ficam
 * recuadas embaixo ("Nova venda" dentro de "Vendas"). As setas seguem essa mesma ordem.
 */
function agruparPorModulo(lista: EntradaDeBusca[]): EntradaDeBusca[] {
  const grupos = new Map<string, EntradaDeBusca[]>();
  for (const entrada of lista) grupos.set(entrada.moduloId, [...(grupos.get(entrada.moduloId) ?? []), entrada]);
  return [...grupos.values()].flatMap((g) => [...g.filter((e) => e.ehModulo), ...g.filter((e) => !e.ehModulo)]);
}

/**
 * Pesquisa de qualquer módulo ou tela do sistema, no meio do topo. Fechada é uma pílula com a lupa; aberta (clique ou
 * Ctrl/⌘+K) vira o campo, com a lista logo abaixo, sem escurecer nada. Setas escolhem, Enter abre, Esc ou clique fora fecham.
 */
export function BuscaGlobal({ aberta, aoAbrir, aoFechar, modulos, aoEscolher }: Props) {
  const raiz = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const [consulta, setConsulta] = useState("");
  const [ativo, setAtivo] = useState(0);
  useEffect(() => {
    if (aberta) return;
    const fim = setTimeout(() => setConsulta(""), SAIDA_DA_LISTA_MS);
    return () => clearTimeout(fim);
  }, [aberta]);
  const idLista = useId();
  const entradas = useMemo(() => entradasDeBusca(modulos), [modulos]);
  const resultados = useMemo(() => agruparPorModulo(pesquisar(entradas, consulta, 20)), [entradas, consulta]);
  const escolhiveis = resultados.filter((r) => r.disponivel);
  const ativa = escolhiveis[ativo];
  // O topo se atualiza por outros motivos enquanto a busca está aberta: o efeito de abertura não pode reiniciar (e apagar o texto).
  const fechar = useRef(aoFechar);
  fechar.current = aoFechar;

  // Como no sono-leve: o campo e a lista ficam sempre montados e a animação é só de opacidade/escala. Montar e desmontar a lista
  // (até 20 resultados, com ícones) no começo da animação era o que travava a abertura. O foco espera a pílula sair do lugar, e o
  // texto só é limpo depois que a lista terminou de sumir (senão ela mudaria de conteúdo durante a saída).
  useEffect(() => {
    // Fechada, o campo não pode ficar com o foco (ele só fica transparente, sem sair da tela).
    if (!aberta) {
      campo.current?.blur();
      return;
    }
    setAtivo(0);
    const foco = setTimeout(() => campo.current?.focus(), 60);
    const fora = (e: MouseEvent) => {
      if (!raiz.current?.contains(e.target as Node)) fechar.current();
    };
    document.addEventListener("mousedown", fora);
    return () => {
      clearTimeout(foco);
      document.removeEventListener("mousedown", fora);
    };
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
    <div ref={raiz} className="nao-arrastavel relative z-50 h-10 w-full">
      <button
        type="button"
        className="vidro absolute inset-0 flex cursor-pointer items-center gap-3 rounded-full border px-4 text-sm text-suave hover:text-texto"
        aria-label="Pesquisar módulos e operações"
        aria-expanded={aberta}
        title="Pesquisar (Ctrl/⌘+K)"
        onClick={() => (aberta ? campo.current?.focus() : aoAbrir())}
      >
        <IconeBusca width={18} height={18} />
        <span className="truncate">Pesquisar</span>
        <kbd aria-hidden="true" className="ml-auto shrink-0 rounded-md border border-borda px-1.5 font-sans text-xs">
          {ehMac() ? "⌘K" : "Ctrl K"}
        </kbd>
      </button>

      {/* Aberta: o campo cobre a pílula e a lista desce dele. */}
      <div
        className={cn(
          "absolute inset-0 flex items-center gap-3 rounded-full border border-borda-forte bg-cartao px-4 shadow-lg transition-[opacity,visibility,scale] duration-200",
          aberta ? "visible scale-100 opacity-100" : "invisible scale-95 opacity-0",
        )}
      >
        <span aria-hidden="true" className="inline-flex shrink-0 text-suave">
          <IconeBusca width={18} height={18} />
        </span>
        <input
          ref={campo}
          value={consulta}
          onChange={(e) => setConsulta(e.target.value)}
          onKeyDown={aoTeclar}
          role="combobox"
          aria-label="Pesquisar menus"
          aria-expanded={aberta}
          aria-controls={idLista}
          aria-activedescendant={ativa ? idOpcao(ativa.rota) : undefined}
          aria-autocomplete="list"
          aria-hidden={aberta ? undefined : true}
          tabIndex={aberta ? 0 : -1}
          className="min-w-0 flex-1 bg-transparent text-sm outline-none"
        />
      </div>

          <ul
            id={idLista}
            role="listbox"
            aria-label="Resultados"
            aria-hidden={aberta ? undefined : true}
            className={cn(
              "lista-da-busca absolute inset-x-0 top-full mt-2 max-h-[60vh] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden rounded-2xl border border-borda bg-cartao p-1.5 shadow-lg",
              // A entrada é animação; a saída, transição (por isso ela só existe fechada).
              aberta ? "painel-entrando visible" : "invisible scale-95 opacity-0 transition-[opacity,scale,visibility] duration-200",
            )}
          >
            {resultados.length === 0 && <li className="px-3 py-6 text-center text-sm text-suave">Nada encontrado para “{consulta.trim()}”.</li>}
            {resultados.map((r, i) => {
              const selecionada = r === ativa;
              // A vez de cada linha na cascata; passou do que cabe à vista, entram juntas.
              const vez = { "--i": Math.min(i, 8) } as CSSProperties;
              // Telas de um módulo cujo próprio item não está nos resultados ganham o nome do módulo como título do grupo.
              const tituloDoGrupo = !r.ehModulo && resultados[i - 1]?.moduloId !== r.moduloId ? modulos.find((m) => m.id === r.moduloId)?.rotulo : undefined;
              return (
                <Fragment key={r.rota}>
                  {tituloDoGrupo && (
                    <li role="presentation" aria-hidden="true" style={vez} className="px-3 pb-1 pt-2 text-xs font-bold uppercase tracking-wide text-suave">
                      {tituloDoGrupo}
                    </li>
                  )}
                  <li
                    id={idOpcao(r.rota)}
                    style={vez}
                    role="option"
                    aria-selected={selecionada}
                    aria-disabled={!r.disponivel}
                    data-modulo={r.moduloId}
                    onMouseEnter={() => r.disponivel && setAtivo(escolhiveis.indexOf(r))}
                    onClick={() => escolher(r)}
                    className={cn(
                      "flex min-h-9 cursor-pointer items-center gap-3 rounded-xl px-3 text-sm",
                      !r.ehModulo && "ml-5",
                      selecionada && "bg-realce",
                      !r.disponivel && "cursor-not-allowed opacity-50",
                    )}
                  >
                    {/* Cada resultado leva o ícone na cor do módulo a que pertence. */}
                    <span aria-hidden="true" className="inline-flex shrink-0 text-tinta [&_svg]:size-5">
                      {r.ehModulo ? <IconeDoModulo id={r.moduloId} /> : <IconeDoItemDeModulo icone={r.icone} />}
                    </span>
                    <span className="font-medium">{r.titulo}</span>
                    {!r.disponivel && <span className="ml-auto truncate pl-3 text-xs text-suave">em breve</span>}
                  </li>
                </Fragment>
              );
            })}
          </ul>
    </div>
  );
}
