import { useAbaAtiva } from "@/lib/navegacao";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

export interface Atalho {
  /** Combinação, por exemplo "mod+b", "mod+1", "f1". "mod" é Cmd no macOS e Ctrl nos demais. */
  teclas: string;
  descricao: string;
  acao: () => void;
  /** Por padrão atalhos com modificador valem dentro de campos de texto; sem modificador, não. */
  emCampos?: boolean;
}

export const ehMac = () => /mac/i.test(navigator.platform || navigator.userAgent);

/** Compara um KeyboardEvent com uma combinação como "mod+shift+k". */
export function corresponde(evento: Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey">, teclas: string, mac: boolean): boolean {
  const partes = teclas.toLowerCase().split("+");
  const tecla = partes.at(-1)!;
  const mods = new Set(partes.slice(0, -1));
  const modPrincipal = mac ? evento.metaKey : evento.ctrlKey;
  return (
    evento.key.toLowerCase() === tecla &&
    modPrincipal === mods.has("mod") &&
    evento.shiftKey === mods.has("shift") &&
    evento.altKey === mods.has("alt") &&
    // o outro modificador "principal" não pode estar ativo sem querer
    (mac ? evento.ctrlKey : evento.metaKey) === false
  );
}

export function rotuloDeTeclas(teclas: string, mac: boolean): string {
  return teclas
    .split("+")
    .map((p) => (p === "mod" ? (mac ? "⌘" : "Ctrl") : p === "shift" ? "Shift" : p === "alt" ? (mac ? "⌥" : "Alt") : p.length === 1 ? p.toUpperCase() : p.toUpperCase()))
    .join(mac ? "" : "+");
}

interface ContextoAtalhos {
  registrar(atalho: Atalho): () => void;
  lista: Atalho[];
}

const Contexto = createContext<ContextoAtalhos | null>(null);

function emCampoDeTexto(alvo: EventTarget | null): boolean {
  return alvo instanceof HTMLElement && (alvo.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(alvo.tagName));
}

export function AtalhosProvider({ children }: { children: ReactNode }) {
  const registro = useRef(new Set<Atalho>());
  const [lista, setLista] = useState<Atalho[]>([]);

  useEffect(() => {
    const mac = ehMac();
    function aoTeclar(evento: KeyboardEvent) {
      for (const atalho of registro.current) {
        if (!corresponde(evento, atalho.teclas, mac)) continue;
        const comModificador = atalho.teclas.includes("mod+");
        if (emCampoDeTexto(evento.target) && !atalho.emCampos && !(comModificador && atalho.emCampos !== false)) continue;
        evento.preventDefault();
        atalho.acao();
        return;
      }
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, []);

  const valor = useMemo<ContextoAtalhos>(
    () => ({
      lista,
      registrar(atalho) {
        registro.current.add(atalho);
        setLista([...registro.current]);
        return () => {
          registro.current.delete(atalho);
          setLista([...registro.current]);
        };
      },
    }),
    [lista],
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

/** Registra um atalho enquanto o componente estiver montado. */
export function useAtalho(atalho: Atalho | null): void {
  const contexto = useContext(Contexto);
  const acao = useRef(atalho?.acao);
  acao.current = atalho?.acao;
  const teclas = atalho?.teclas;
  const descricao = atalho?.descricao;
  const emCampos = atalho?.emCampos;
  // Telas em abas escondidas continuam montadas, mas não reagem ao teclado.
  const abaAtiva = useAbaAtiva();

  useEffect(() => {
    if (!contexto || !teclas || !descricao || !abaAtiva) return;
    return contexto.registrar({ teclas, descricao, emCampos, acao: () => acao.current?.() });
    // o contexto muda quando a lista muda; registramos uma vez por combinação
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teclas, descricao, emCampos, abaAtiva]);
}

export function useListaDeAtalhos(): Atalho[] {
  return useContext(Contexto)?.lista ?? [];
}
