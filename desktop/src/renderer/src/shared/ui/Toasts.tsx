import { createContext, useCallback, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/shared/lib/utils";

export type TipoDeNotificacao = "sucesso" | "erro" | "aviso" | "info";

export interface Notificacao {
  tipo: TipoDeNotificacao;
  texto: string;
}

interface Item extends Notificacao {
  id: number;
  /** Já foi dispensado: toca a animação de saída e some. */
  saindo?: boolean;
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
    // O mesmo aviso (mesmo tipo e texto) não se repete na tela: o novo toma o lugar do que já estava, e o tempo recomeça.
    setItens((atuais) => [...atuais.filter((i) => i.tipo !== n.tipo || i.texto !== n.texto).slice(-3), { ...n, id }]);
  }, []);

  return (
    <Contexto.Provider value={notificar}>
      {children}
      <div className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-96 max-w-[calc(100vw-2rem)] flex-col gap-2">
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
  const fechar = useRef(aoFechar);
  fechar.current = aoFechar;

  useEffect(() => {
    if (pausado || item.saindo) return;
    const inicio = Date.now();
    const espera = setTimeout(() => fechar.current(), restante.current);
    return () => {
      clearTimeout(espera);
      restante.current -= Date.now() - inicio;
    };
  }, [pausado, item.saindo]);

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
        <p className="flex-1 text-sm text-texto">{item.texto}</p>
        <button type="button" aria-label="Fechar aviso" className="-mr-1 shrink-0 cursor-pointer rounded-padrao px-1.5 text-lg leading-none text-suave hover:bg-realce hover:text-texto" onClick={aoFechar}>
          ×
        </button>
      </div>
      <div className="h-1 bg-realce" aria-hidden="true">
        <div className="aviso-barra h-full bg-current opacity-60" style={{ "--duracao": `${duracao}ms`, animationPlayState: pausado ? "paused" : "running" } as CSSProperties} />
      </div>
    </div>
  );
}

export function useNotificar(): (n: Notificacao) => void {
  const notificar = useContext(Contexto);
  if (!notificar) throw new Error("useNotificar fora de ToastProvider");
  return notificar;
}
