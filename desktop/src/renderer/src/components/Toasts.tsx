import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export type TipoDeNotificacao = "sucesso" | "erro" | "aviso" | "info";

export interface Notificacao {
  tipo: TipoDeNotificacao;
  texto: string;
}

interface Item extends Notificacao {
  id: number;
}

const Contexto = createContext<((n: Notificacao) => void) | null>(null);

const ESTILOS: Record<TipoDeNotificacao, string> = {
  sucesso: "border-sucesso bg-sucesso-suave text-sucesso",
  erro: "border-perigo bg-perigo-suave text-perigo",
  aviso: "border-alerta bg-alerta-suave text-alerta",
  info: "border-borda-forte bg-cartao text-texto",
};

const DURACAO_MS: Record<TipoDeNotificacao, number> = { sucesso: 4000, info: 4000, aviso: 7000, erro: 10000 };

export function ToastProvider({ children }: { children: ReactNode }) {
  const [itens, setItens] = useState<Item[]>([]);
  const proximo = useRef(1);

  const remover = useCallback((id: number) => setItens((atuais) => atuais.filter((i) => i.id !== id)), []);
  const notificar = useCallback(
    (n: Notificacao) => {
      const id = proximo.current++;
      setItens((atuais) => [...atuais.slice(-3), { ...n, id }]);
      setTimeout(() => remover(id), DURACAO_MS[n.tipo]);
    },
    [remover],
  );

  return (
    <Contexto.Provider value={notificar}>
      {children}
      <div className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-80 flex-col gap-2">
        {itens.map((item) => (
          <Aviso key={item.id} item={item} aoFechar={() => remover(item.id)} />
        ))}
      </div>
    </Contexto.Provider>
  );
}

function Aviso({ item, aoFechar }: { item: Item; aoFechar: () => void }) {
  const [visivel, setVisivel] = useState(false);
  useEffect(() => setVisivel(true), []);
  return (
    <div
      // Erros interrompem o leitor de tela; os demais esperam a vez.
      role={item.tipo === "erro" ? "alert" : "status"}
      className={cn(
        "pointer-events-auto flex items-start gap-2 rounded-padrao border px-3 py-2 text-sm shadow-md transition-opacity",
        ESTILOS[item.tipo],
        visivel ? "opacity-100" : "opacity-0",
      )}
    >
      <span className="flex-1">{item.texto}</span>
      <button type="button" aria-label="Fechar aviso" className="rounded-padrao px-1 hover:bg-realce" onClick={aoFechar}>
        ×
      </button>
    </div>
  );
}

export function useNotificar(): (n: Notificacao) => void {
  const notificar = useContext(Contexto);
  if (!notificar) throw new Error("useNotificar fora de ToastProvider");
  return notificar;
}
