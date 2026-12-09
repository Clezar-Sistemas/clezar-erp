import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/shared/lib/utils";

export type TipoDeNotificacao = "sucesso" | "erro" | "aviso" | "info";

export interface Notificacao {
  tipo: TipoDeNotificacao;
  texto: string;
  /** Identifica de que se trata (ex.: a linha do carrinho): um aviso novo com a mesma chave não empilha, só troca o texto do que já está na tela e recomeça o tempo. */
  chave?: string;
}

interface Item extends Notificacao {
  id: number;
  /** Já foi dispensado: toca a animação de saída e some. */
  saindo?: boolean;
  /** Sobe quando o aviso é atualizado no lugar: recomeça o tempo e a barra. */
  versao: number;
}

const Contexto = createContext<((n: Notificacao) => void) | null>(null);

const COR: Record<TipoDeNotificacao, string> = {
  sucesso: "text-sucesso",
  erro: "text-perigo",
  aviso: "text-alerta",
  info: "text-info",
};

/** Quanto tempo cada tipo fica na tela. Erros ficam mais, para dar tempo de ler. */
const DURACAO_MS: Record<TipoDeNotificacao, number> = { sucesso: 4000, info: 4000, aviso: 7000, erro: 10000 };
const SAIDA_MS = 220;

function Icone({ tipo }: { tipo: TipoDeNotificacao }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9" />
      {tipo === "sucesso" && <path d="m8 12.5 3 3 5-6" />}
      {tipo === "erro" && <path d="M9 9l6 6M15 9l-6 6" />}
      {tipo === "aviso" && <path d="M12 7.5v5M12 16.2v.1" />}
      {tipo === "info" && <path d="M12 11v5M12 7.9v.1" />}
    </svg>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [itens, setItens] = useState<Item[]>([]);
  const proximo = useRef(1);

  const remover = useCallback((id: number) => setItens((atuais) => atuais.filter((i) => i.id !== id)), []);
  const dispensar = useCallback(
    (id: number) => {
      setItens((atuais) => atuais.map((i) => (i.id === id ? { ...i, saindo: true } : i)));
      setTimeout(() => remover(id), SAIDA_MS);
    },
    [remover],
  );
  const notificar = useCallback((n: Notificacao) => {
    const id = proximo.current++;
    setItens((atuais) => {
      // Mesma chave: o aviso que já está na tela muda de texto no lugar, sem entrar de novo, e o tempo recomeça.
      const mesmo = n.chave ? atuais.find((i) => i.chave === n.chave && !i.saindo) : undefined;
      if (mesmo) return atuais.map((i) => (i === mesmo ? { ...i, ...n, versao: i.versao + 1 } : i));
      // O mesmo aviso (mesmo tipo e texto) não se repete na tela: o novo toma o lugar do que já estava, e o tempo recomeça.
      return [...atuais.filter((i) => i.tipo !== n.tipo || i.texto !== n.texto).slice(-3), { ...n, id, versao: 0 }];
    });
  }, []);

  // Diálogo e gaveta abrem na camada superior do navegador e cobririam os avisos (um erro no cadastro rápido ficaria invisível).
  // O aviso também vai para essa camada, e de novo para o topo dela a cada aviso novo, para ficar acima do que abriu por último.
  const camada = useRef<HTMLDivElement>(null);
  const ultimo = itens[itens.length - 1]?.id;
  useLayoutEffect(() => {
    const el = camada.current;
    if (!el || ultimo === undefined || typeof el.showPopover !== "function") return;
    // O atributo só entra onde há camada superior; sem ela (testes), o aviso fica como uma caixa comum.
    el.setAttribute("popover", "manual");
    if (el.matches(":popover-open")) el.hidePopover();
    el.showPopover();
  }, [ultimo]);

  return (
    <Contexto.Provider value={notificar}>
      {children}
      <div ref={camada} className="pointer-events-none fixed inset-auto right-4 bottom-4 z-50 m-0 flex w-96 overflow-visible border-0 bg-transparent p-0 max-w-[calc(100vw-2rem)] flex-col gap-2">
        {itens.map((item) => (
          <Aviso key={item.id} item={item} aoFechar={() => dispensar(item.id)} />
        ))}
      </div>
    </Contexto.Provider>
  );
}

/**
 * Um aviso: entra deslizando, mostra uma barra que se esvazia até ele sumir e sai deslizando. Com o mouse
 * (ou o foco) em cima, o tempo e a barra pausam; ao sair, continuam de onde pararam.
 */
function Aviso({ item, aoFechar }: { item: Item; aoFechar: () => void }) {
  const duracao = DURACAO_MS[item.tipo];
  const [pausado, setPausado] = useState(false);
  const restante = useRef(duracao);
  const visto = useRef(item.versao);
  const fechar = useRef(aoFechar);
  fechar.current = aoFechar;

  useEffect(() => {
    if (pausado || item.saindo) return;
    if (visto.current !== item.versao) {
      visto.current = item.versao;
      restante.current = duracao;
    }
    const inicio = Date.now();
    const espera = setTimeout(() => fechar.current(), restante.current);
    return () => {
      clearTimeout(espera);
      restante.current -= Date.now() - inicio;
    };
  }, [pausado, item.saindo, item.versao, duracao]);

  return (
    <div
      // Erros interrompem o leitor de tela; os demais esperam a vez.
      role={item.tipo === "erro" ? "alert" : "status"}
      data-estado={item.saindo ? "saindo" : "entrando"}
      onMouseEnter={() => setPausado(true)}
      onMouseLeave={() => setPausado(false)}
      onFocus={() => setPausado(true)}
      onBlur={() => setPausado(false)}
      className={cn("aviso pointer-events-auto relative overflow-hidden rounded-xl border border-borda bg-cartao shadow-lg", COR[item.tipo])}
    >
      <div className="flex items-start gap-3 px-4 py-3">
        <span className="mt-px shrink-0">
          <Icone tipo={item.tipo} />
        </span>
        <p className="flex-1 whitespace-pre-line text-sm text-texto">{item.texto}</p>
        <button type="button" aria-label="Fechar aviso" className="-mr-1 shrink-0 cursor-pointer rounded-padrao px-1.5 text-lg leading-none text-suave hover:bg-realce hover:text-texto" onClick={aoFechar}>
          ×
        </button>
      </div>
      <div className="h-1 bg-realce" aria-hidden="true">
        <div key={item.versao} className="aviso-barra h-full bg-current opacity-60" style={{ "--duracao": `${duracao}ms`, animationPlayState: pausado ? "paused" : "running" } as CSSProperties} />
      </div>
    </div>
  );
}

/** Para peças de base (a grade, os documentos) que também se desenham sozinhas: sem o provedor, o aviso não sai. */
export function useNotificarSeHouver(): (n: Notificacao) => void {
  return useContext(Contexto) ?? semAviso;
}

const semAviso = () => undefined;

export function useNotificar(): (n: Notificacao) => void {
  const notificar = useContext(Contexto);
  if (!notificar) throw new Error("useNotificar fora de ToastProvider");
  return notificar;
}
