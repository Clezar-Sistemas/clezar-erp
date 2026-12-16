import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { IconeSeta } from "@/shared/ui/icones";
import { cn } from "@/shared/lib/utils";

export interface OpcaoDaLista {
  valor: string;
  /** O texto da opção: aparece no campo quando ela está escolhida e é o que o filtro compara. */
  rotulo: string;
  /** Como a opção se desenha na lista aberta (ex.: recuada numa árvore). Sem ele, vale o `rotulo`. */
  conteudo?: ReactNode;
  /** Um selo (ex.: o logo do banco) que aparece dentro do campo, à esquerda do texto, enquanto esta opção está escolhida. */
  marca?: ReactNode;
  /** Aparece na lista só para dar contexto (ex.: a categoria de cima de uma achada): esmaecida, e as setas começam pelas outras. */
  esmaecida?: boolean;
}

interface Props {
  id?: string;
  valor: string;
  aoMudar: (valor: string) => void;
  opcoes: OpcaoDaLista[];
  /** Pode digitar para filtrar a lista. O texto digitado vale como valor mesmo fora da lista (ex.: cidade que a lista não traz). */
  digitavel?: boolean;
  /** Só vale escolher na lista: o que se digita apenas filtra (o campo aberto começa vazio) e, ao sair sem escolher, volta ao que estava; nada vira valor. */
  somenteDaLista?: boolean;
  /** Com a opção de valor vazio escolhida ("Nenhuma"), o campo fica vazio, sem o texto dela (que continua na lista). Padrão: vazio, exceto nos filtros em pílula (`compacto`). */
  vazioSemTexto?: boolean;
  /** Filtro próprio no lugar do "contém o texto" (ex.: a árvore: achada com as de cima e as de baixo). Recebe todas as opções e o texto. */
  filtrar?: (opcoes: OpcaoDaLista[], consulta: string) => OpcaoDaLista[];
  desabilitado?: boolean;
  aoSair?: () => void;
  /** Versão pequena, em pílula (filtros e rodapé das listas): o campo é baixo e a lista abre larga o bastante para o texto mais longo. */
  compacto?: boolean;
  /** Campo baixo dentro de uma tabela: a lista flutua sobre a tela, sem ser cortada pela rolagem da tabela. */
  emTabela?: boolean;
  /** A lista abre acima do campo (para campos na base da tela). */
  abrirParaCima?: boolean;
  /** Largura e margens da caixa toda (o campo ocupa a largura dela). */
  className?: string;
  /** O nome do campo quando não há rótulo visível (campos em linha numa tabela ou lista). */
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}

const semAcento = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/**
 * Lista de escolha própria do sistema (no lugar do <select> nativo, que usa o menu do macOS/Windows):
 * mesma aparência dos campos, abre logo abaixo, navega pelas setas e, se `digitavel`, filtra enquanto se digita.
 */
export function Combobox({ id, valor, aoMudar, opcoes, digitavel = false, somenteDaLista = false, vazioSemTexto: vazioPedido, filtrar, desabilitado, aoSair, compacto = false, emTabela = false, abrirParaCima = false, className, ...aria }: Props) {
  const idLista = useId();
  const [aberta, setAberta] = useState(false);
  const [consulta, setConsulta] = useState<string | null>(null); // null: ainda não digitou, mostra tudo
  const [ativa, setAtiva] = useState(0);
  const caixa = useRef<HTMLDivElement>(null);
  const lista = useRef<HTMLUListElement>(null);

  // Sem escolha, o campo fica em branco (o rótulo já diz o que preencher); nos filtros em pílula, o texto da opção vazia ("Todas") é o que identifica o filtro.
  const vazioSemTexto = vazioPedido ?? !compacto;
  const rotuloDoValor = vazioSemTexto && valor === "" ? "" : (opcoes.find((o) => o.valor === valor)?.rotulo ?? valor);
  const marca = valor === "" ? undefined : opcoes.find((o) => o.valor === valor)?.marca;
  const visiveis = useMemo(() => {
    if (!digitavel || !consulta) return opcoes;
    if (filtrar) return filtrar(opcoes, consulta);
    const q = semAcento(consulta);
    return opcoes.filter((o) => semAcento(o.rotulo).includes(q));
  }, [opcoes, digitavel, consulta, filtrar]);

  // Ao filtrar, a primeira opção a receber Enter é a primeira achada, não o contexto esmaecido que vem na frente dela.
  useEffect(() => {
    if (consulta) setAtiva(Math.max(0, visiveis.findIndex((o) => !o.esmaecida)));
  }, [visiveis, consulta]);

  useEffect(() => {
    lista.current?.children[ativa]?.scrollIntoView?.({ block: "nearest" });
  }, [ativa, aberta]);

  // Dentro de uma tabela ou de um diálogo, a lista é posicionada pela janela: presa a eles, criaria rolagem em tudo. Ela acompanha o
  // campo quando algo rola.
  const [onde, setOnde] = useState<React.CSSProperties>();
  const [emDialogo, setEmDialogo] = useState(false);
  useLayoutEffect(() => setEmDialogo(!!caixa.current?.closest("dialog:not(.tela)")), [aberta]);
  const flutua = emTabela || emDialogo;
  useLayoutEffect(() => {
    if (!flutua || !aberta) return setOnde(undefined);
    function medir() {
      const r = caixa.current!.getBoundingClientRect();
      const semEspaco = window.innerHeight - r.bottom < 250 && r.top > window.innerHeight - r.bottom;
      setOnde({ position: "fixed", left: r.left, minWidth: r.width, ...(emTabela || compacto ? {} : { width: r.width }), ...(semEspaco ? { bottom: window.innerHeight - r.top + 4 } : { top: r.bottom + 4 }) });
    }
    medir();
    window.addEventListener("scroll", medir, true);
    window.addEventListener("resize", medir);
    return () => {
      window.removeEventListener("scroll", medir, true);
      window.removeEventListener("resize", medir);
    };
  }, [flutua, emTabela, compacto, aberta]);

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
    <div ref={caixa} className={cn("relative", className)}>
      <input
        id={id}
        role="combobox"
        aria-expanded={aberta}
        aria-controls={idLista}
        aria-autocomplete={digitavel ? "list" : "none"}
        autoComplete="off"
        readOnly={!digitavel}
        disabled={desabilitado}
        // Aberto, o campo mostra o que se digita. Em `somenteDaLista` começa vazio (a escolha atual fica destacada na lista): senão o
        // que se digita se somaria ao texto da escolha ("Nenhuma (categoria principal)curto") e nada casaria.
        value={aberta && digitavel && (consulta !== null || somenteDaLista) ? (consulta ?? "") : rotuloDoValor}
        onChange={(e) => {
          setConsulta(e.target.value);
          setAtiva(0);
          setAberta(true);
          if (!somenteDaLista) aoMudar(e.target.value);
        }}
        onFocus={() => digitavel && abrir()}
        onClick={abrir}
        onBlur={() => {
          fechar();
          aoSair?.();
        }}
        onKeyDown={aoTeclar}
        className={cn(
          "w-full border text-texto focus-visible:border-foco focus-visible:shadow-[inset_0_0_0_1px_var(--foco)] focus-visible:outline-none disabled:opacity-60 aria-[invalid=true]:border-perigo",
          compacto ? "h-8 truncate rounded-full border-transparent bg-campo pl-3 pr-8 text-xs" : emTabela ? "h-8 truncate rounded-lg border-borda-campo bg-campo pl-2 pr-8 text-sm" : cn("h-[2.875rem] rounded-[0.875rem] border-borda-campo bg-campo pr-9 text-sm", marca ? "pl-11" : "pl-3"),
          !digitavel && "cursor-pointer disabled:cursor-not-allowed",
        )}
        {...aria}
      />
      {marca && <span className="pointer-events-none absolute inset-y-0 left-2 flex items-center">{marca}</span>}
      <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-suave">
        <IconeSeta />
      </span>
      {aberta && visiveis.length > 0 && (
        <ul
          ref={lista}
          id={idLista}
          role="listbox"
          style={flutua ? (onde ?? { position: "fixed", top: 0, left: 0, visibility: "hidden" }) : undefined}
          className={cn(
            "absolute left-0 z-30 max-h-60 overflow-auto rounded-2xl border border-borda bg-cartao p-1.5 shadow-lg",
            // Compacta: a lista pode ser mais larga que o campo (nomes longos), sem passar de 20rem.
            emTabela ? "w-max max-w-80" : compacto ? cn("w-max max-w-80", !flutua && "min-w-full") : !flutua && "right-0",
            !flutua && (abrirParaCima ? "bottom-full mb-1" : "top-full mt-1"),
          )}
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
              className={cn("cursor-pointer rounded-xl px-3 text-sm transition-colors", compacto ? "py-1.5 text-xs" : "py-2", i === ativa && "bg-realce", o.esmaecida && "text-suave", o.valor === valor && "bg-[color-mix(in_oklab,var(--primaria)_14%,transparent)] font-medium text-tinta")}
            >
              {o.conteudo ?? o.rotulo}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
