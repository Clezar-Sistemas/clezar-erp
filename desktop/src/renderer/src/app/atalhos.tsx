import { useAbaAtiva } from "@/app/navegacao";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { definicaoDe, padraoDe, type IdDeAtalho } from "@/app/atalhos-catalogo";
import { clienteApi } from "@/shared/lib/api";
import { useNotificarSeHouver } from "@/shared/ui/Toasts";

export const ehMac = () => /mac/i.test(navigator.platform || navigator.userAgent);

/** Teclas com nome no formato das combinações (o servidor só aceita letras e números): o que cada uma é no teclado. */
const TECLAS_COM_NOME: Record<string, string> = { mais: "+", barra: "/", espaco: " " };
const NOMES_DAS_TECLAS = Object.fromEntries(Object.entries(TECLAS_COM_NOME).map(([nome, tecla]) => [tecla, nome]));

/** Compara um KeyboardEvent com uma combinação como "mod+shift+k". */
export function corresponde(evento: Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey"> & { code?: string }, teclas: string, mac: boolean): boolean {
  const partes = teclas.toLowerCase().split("+");
  const tecla = partes.at(-1)!;
  const mods = new Set(partes.slice(0, -1));
  const simbolo = tecla in TECLAS_COM_NOME;
  // Com Option/Alt o Mac troca a letra por outro caractere: vale a tecla física.
  const mesmaTecla = mods.has("alt") && /^[a-z]$/.test(tecla) && evento.code ? evento.code === `Key${tecla.toUpperCase()}` : evento.key.toLowerCase() === (TECLAS_COM_NOME[tecla] ?? tecla);
  return (
    mesmaTecla &&
    // "+" e "/" saem com Shift em alguns teclados e sem em outros: o Shift não conta para eles.
    (simbolo || evento.shiftKey === mods.has("shift")) &&
    evento.altKey === mods.has("alt") &&
    evento.metaKey === (mac && mods.has("mod")) &&
    evento.ctrlKey === (mods.has("ctrl") || (!mac && mods.has("mod")))
  );
}

/** A combinação que o evento forma, no formato guardado ("mod+shift+s"); nulo se for só um modificador ou uma tecla fora do formato. */
export function combinacaoDoEvento(evento: Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey"> & { code?: string }, mac: boolean): string | null {
  if (["Control", "Shift", "Alt", "Meta", "AltGraph", "CapsLock", "Dead"].includes(evento.key)) return null;
  let tecla = evento.key.toLowerCase();
  if (evento.altKey && evento.code?.startsWith("Key")) tecla = evento.code.slice(3).toLowerCase();
  tecla = NOMES_DAS_TECLAS[tecla] ?? tecla;
  if (!/^[a-z0-9]{1,20}$/.test(tecla)) return null;
  const mods: string[] = [];
  if (mac ? evento.metaKey : evento.ctrlKey) mods.push("mod");
  if (mac && evento.ctrlKey) mods.push("ctrl");
  if (evento.altKey) mods.push("alt");
  if (evento.shiftKey && !(tecla in TECLAS_COM_NOME)) mods.push("shift");
  return [...mods, tecla].join("+");
}

const SETAS: Record<string, string> = { arrowup: "↑", arrowdown: "↓", arrowleft: "←", arrowright: "→" };
const NOMES: Record<string, string> = { escape: "Esc", enter: "Enter", tab: "Tab", espaco: "Espaço", mais: "+", barra: "/", pagedown: "PgDn", pageup: "PgUp", backspace: "⌫", delete: "Del" };

export function rotuloDeTeclas(teclas: string, mac: boolean): string {
  return teclas
    .split("+")
    .map((p) => (p === "mod" ? (mac ? "⌘" : "Ctrl") : p === "ctrl" ? (mac ? "⌃" : "Ctrl") : p === "shift" ? (mac ? "⇧" : "Shift") : p === "alt" ? (mac ? "⌥" : "Alt") : (SETAS[p] ?? NOMES[p] ?? p.toUpperCase())))
    .join(mac ? "" : "+");
}

type Trocas = Record<string, string>;
interface TrocasPorSistema {
  mac: Trocas;
  windows: Trocas;
}

export interface AtalhoRegistrado {
  id: IdDeAtalho;
  /** Devolver `false` recusa o atalho: a tecla segue o caminho normal (digita, por exemplo). */
  acao: (evento: KeyboardEvent) => void | false;
  /** Sobrescreve se vale dentro de campos de texto (o padrão vem do catálogo). */
  emCampos?: boolean;
  /** Só vale com o cursor dentro deste elemento (e vence os sem escopo). */
  escopo?: RefObject<HTMLElement | null>;
}

interface ContextoAtalhos {
  registrar(atalho: AtalhoRegistrado): () => void;
  /** A combinação em uso para a ação: a que a pessoa escolheu ou a padrão. */
  teclasDe(id: IdDeAtalho): string;
  /** O que a pessoa trocou, neste sistema. */
  trocas: Trocas;
  mac: boolean;
  /** Troca a combinação (ou volta ao padrão, com nulo) e guarda no servidor. */
  definir(id: IdDeAtalho, teclas: string | null): void;
  restaurarTudo(): void;
  /** Busca de novo no servidor (ao entrar no sistema). */
  recarregar(): void;
}

const Contexto = createContext<ContextoAtalhos | null>(null);

function emCampoDeTexto(alvo: EventTarget | null): boolean {
  return alvo instanceof HTMLElement && (alvo.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(alvo.tagName));
}

/** Menu, lista aberta, diálogo ou painel por cima da tela: as teclas são deles (Esc fecha o painel, e não a tela de baixo). */
const SOBREPOSICAO = 'dialog[open], [role="menu"], [role="listbox"], [data-sobreposicao]';
/** Há algo por cima de verdade? A lista da pesquisa global fica sempre montada (escondida com aria-hidden), e não conta. */
function haAlgoPorCima(): boolean {
  return [...document.querySelectorAll(SOBREPOSICAO)].some((el) => el.closest('[aria-hidden="true"], [hidden], [inert]') === null);
}

/** O que vale mesmo com algo por cima. */
const SEMPRE = new Set<IdDeAtalho>(["busca", "atalhos", "salvar", "imprimir"]);
// Trocar de módulo com um painel aberto também vale: a pessoa sabe para onde quer ir.

export function AtalhosProvider({ children }: { children: ReactNode }) {
  const registro = useRef<AtalhoRegistrado[]>([]);
  const mac = useMemo(ehMac, []);
  const [trocas, setTrocas] = useState<TrocasPorSistema>({ mac: {}, windows: {} });
  const trocasRef = useRef(trocas);
  trocasRef.current = trocas;
  const notificar = useNotificarSeHouver();

  const daqui = trocas[mac ? "mac" : "windows"];
  const teclasDe = useCallback((id: IdDeAtalho) => trocasRef.current[mac ? "mac" : "windows"][id] ?? padraoDe(id, mac), [mac]);

  const recarregar = useCallback(() => {
    if (!window.clezar?.api) return;
    void clienteApi()
      .GET("/api/conta/atalhos")
      .then(({ data }) => data && setTrocas({ mac: data.mac ?? {}, windows: data.windows ?? {} }))
      .catch(() => undefined);
  }, []);

  const guardar = useCallback(
    (novas: TrocasPorSistema) => {
      setTrocas(novas);
      trocasRef.current = novas;
      if (!window.clezar?.api) return;
      void clienteApi()
        .PUT("/api/conta/atalhos", { body: novas })
        .then(({ error }) => error && notificar({ tipo: "erro", texto: "Não foi possível guardar o atalho. Ele vale só até fechar o app." }))
        .catch(() => notificar({ tipo: "erro", texto: "Não foi possível guardar o atalho. Ele vale só até fechar o app." }));
    },
    [notificar],
  );

  const definir = useCallback(
    (id: IdDeAtalho, teclas: string | null) => {
      const sistema = mac ? "mac" : "windows";
      const nova = { ...trocasRef.current[sistema] };
      if (teclas === null || teclas === padraoDe(id, mac)) delete nova[id];
      else nova[id] = teclas;
      guardar({ ...trocasRef.current, [sistema]: nova });
    },
    [mac, guardar],
  );

  const restaurarTudo = useCallback(() => guardar({ ...trocasRef.current, [mac ? "mac" : "windows"]: {} }), [mac, guardar]);

  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      if (evento.isComposing) return;
      const algoPorCima = haAlgoPorCima();
      const candidatos = registro.current.filter((atalho) => {
        if (!corresponde(evento, teclasDe(atalho.id), mac)) return false;
        const definicao = definicaoDe(atalho.id);
        // Algo por cima (lista aberta, painel) é dono das teclas, menos para o que está dentro dele: o formulário do painel, o campo da lista.
        const dentro = atalho.escopo?.current?.contains(evento.target as Node) ?? false;
        if (algoPorCima && !SEMPRE.has(atalho.id) && !(dentro && atalho.id !== "voltar")) return false;
        if (emCampoDeTexto(evento.target) && !(atalho.emCampos ?? definicao.emCampos)) return false;
        // Um atalho escopado só vale quando o cursor está dentro dele (o "+" do campo de cliente, por exemplo).
        if (atalho.escopo && atalho.id === "novo" && !atalho.escopo.current?.contains(evento.target as Node)) return false;
        return true;
      });
      if (candidatos.length === 0) return;
      // Vence quem cobre o lugar do cursor (o formulário de dentro do painel, e não o da tela de baixo); depois, o registrado por último.
      const alvo = evento.target as Node;
      const escolhido = candidatos.findLast((a) => a.escopo?.current?.contains(alvo)) ?? candidatos.findLast((a) => !a.escopo) ?? candidatos.at(-1)!;
      if (evento.defaultPrevented && escolhido.id === "voltar") return;
      if (escolhido.acao(evento) !== false) evento.preventDefault();
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [mac, teclasDe]);

  const valor = useMemo<ContextoAtalhos>(
    () => ({
      registrar(atalho) {
        registro.current.push(atalho);
        return () => {
          registro.current = registro.current.filter((a) => a !== atalho);
        };
      },
      teclasDe,
      trocas: daqui,
      mac,
      definir,
      restaurarTudo,
      recarregar,
    }),
    [teclasDe, daqui, mac, definir, restaurarTudo, recarregar],
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

/** Registra o atalho da ação enquanto o componente estiver montado e a aba dele for a ativa. A combinação vem da escolha da pessoa. */
export function useAtalho(id: IdDeAtalho, acao: (evento: KeyboardEvent) => void | false, opcoes: { ativo?: boolean; emCampos?: boolean; escopo?: RefObject<HTMLElement | null> } = {}): void {
  const contexto = useContext(Contexto);
  const ultima = useRef(acao);
  ultima.current = acao;
  // Telas em abas escondidas continuam montadas, mas não reagem ao teclado.
  const abaAtiva = useAbaAtiva();
  const { ativo = true, emCampos, escopo } = opcoes;

  useEffect(() => {
    if (!contexto || !ativo || !abaAtiva) return;
    return contexto.registrar({ id, emCampos, escopo, acao: (e) => ultima.current(e) });
    // `contexto.registrar` é estável; o resto define quando registrar de novo.
  }, [contexto, id, ativo, abaAtiva, emCampos, escopo]);
}

/** A combinação em uso para a ação, já escrita para mostrar ("⌘S", "Ctrl+S"); vazia fora do provedor. */
export function useRotuloDoAtalho(id: IdDeAtalho): string {
  const contexto = useContext(Contexto);
  return contexto ? rotuloDeTeclas(contexto.teclasDe(id), contexto.mac) : "";
}

/** Tudo o que a tela de atalhos precisa: combinações em uso, trocas e as funções para mudar. */
export function useAtalhosDoUsuario(): ContextoAtalhos | null {
  return useContext(Contexto);
}

/** A combinação de uma ação como texto cru ("mod+s"), para quem trata a tecla por conta própria (a busca de uma lista, por exemplo). */
export function useTeclasDoAtalho(id: IdDeAtalho): string {
  const contexto = useContext(Contexto);
  return contexto ? contexto.teclasDe(id) : padraoDe(id, ehMac());
}
