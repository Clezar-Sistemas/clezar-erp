import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useConfirmar } from "@/components/Confirmacao";
import { useNotificar } from "@/components/Toasts";
import { rotaCanonica, tipoDaRota, tituloDaRota } from "@/lib/modulos";

export const MAXIMO_DE_ABAS = 8;

export interface Aba {
  id: string;
  rota: string;
  /** Título definido pela própria tela (ex.: nome do cliente); sem ele, vale o da rota. */
  titulo?: string;
  /** Aba de onde esta foi aberta: ao fechar a ativa, o foco volta para ela (como no sono-leve). */
  origemId?: string;
}

interface Navegacao {
  /** Rota da aba em que a tela está. */
  rota: string;
  /** Muda a tela da própria aba. `forcar` pula a pergunta de "descartar alterações" (o que estava pendente acabou de ser salvo). */
  navegar(rota: string, opcoes?: { forcar?: boolean }): Promise<boolean>;
  /** Abre a rota em outra aba (ou volta para a aba que já a mostra). */
  abrir(rota: string): Promise<boolean>;
  /** Fecha a aba desta tela e volta para a aba de onde ela foi aberta. `forcar` pula a pergunta de "descartar alterações" (o que estava pendente acabou de ser salvo). */
  fechar(opcoes?: { forcar?: boolean }): Promise<boolean>;
}

interface Abas {
  abas: Aba[];
  ativaId: string;
  ativar(id: string): void;
  abrir(rota: string): Promise<boolean>;
  fechar(id: string): Promise<boolean>;
  /** Troca o módulo: a primeira aba (sempre a do módulo atual) passa a mostrar a tela dele; as demais continuam abertas. */
  irParaModulo(rota: string): Promise<boolean>;
}

type NavegarNaAba = (abaId: string, destino: string, opcoes?: { forcar?: boolean }) => Promise<boolean>;
const NavegarContexto = createContext<NavegarNaAba | null>(null);
const AbasContexto = createContext<Abas | null>(null);
const NavegacaoDaAbaContexto = createContext<Navegacao | null>(null);
const AbaDaTelaContexto = createContext<{ id: string; ativa: boolean } | null>(null);
const TituloContexto = createContext<{ definirTitulo(abaId: string, titulo: string | undefined): void } | null>(null);
const BloqueioContexto = createContext<{ definir(abaId: string, mensagem: string | null): void } | null>(null);

export function tituloDaAba(aba: Aba): string {
  return aba.titulo ?? tituloDaRota(aba.rota);
}

/**
 * Abas de navegação interna (sem URL). Cada aba é uma tela viva: ao trocar de aba nada é perdido.
 * Uma rota aparece em uma aba só. Se uma tela marcou alterações não salvas, sair dela pergunta antes.
 */
export function NavegacaoProvider({ inicial, children }: { inicial: string; children: ReactNode }) {
  const proximoId = useRef(1);
  const novoId = () => `aba-${proximoId.current++}`;
  const [abas, setAbas] = useState<Aba[]>(() => [{ id: novoId(), rota: inicial }]);
  const [ativaId, setAtivaId] = useState(() => abas[0]!.id);
  const bloqueios = useRef(new Map<string, string>());
  const confirmar = useConfirmar();
  const notificar = useNotificar();

  // Espelho síncrono do estado, para as funções abaixo lerem o valor mais recente entre uma pergunta e outra.
  const atual = useRef({ abas, ativaId });
  atual.current = { abas, ativaId };

  const confirmarDescarte = useCallback(
    async (abaId: string): Promise<boolean> => {
      const mensagem = bloqueios.current.get(abaId);
      if (!mensagem) return true;
      const sair = await confirmar({
        titulo: "Descartar alterações?",
        mensagem,
        confirmar: "Descartar e sair",
        cancelar: "Continuar editando",
        perigo: true,
      });
      if (sair) bloqueios.current.delete(abaId);
      return sair;
    },
    [confirmar],
  );

  const fechar = useCallback(
    async (id: string): Promise<boolean> => {
      const { abas: lista, ativaId: ativa } = atual.current;
      if (lista.length <= 1) return false;
      const indice = lista.findIndex((a) => a.id === id);
      if (indice <= 0) return false; // a primeira aba é a do módulo: não fecha
      if (id !== ativa) setAtivaId(id); // mostra a aba que está perguntando
      if (!(await confirmarDescarte(id))) return false;
      const restantes = atual.current.abas.filter((a) => a.id !== id);
      setAbas(restantes);
      if (id !== ativa) {
        setAtivaId(ativa); // fechou uma aba de fundo: a ativa continua a mesma
      } else {
        // Volta para a aba de onde esta foi aberta; sem origem (ou se ela já fechou), como no navegador:
        // assume a da direita; sem ela, a da esquerda.
        const origem = lista.find((a) => a.id === lista[indice]!.origemId && a.id !== id);
        setAtivaId((origem ?? lista[indice + 1] ?? lista[indice - 1]!).id);
      }
      return true;
    },
    [confirmarDescarte],
  );

  const abrir = useCallback(
    async (rota: string): Promise<boolean> => {
      // Só há uma aba de cada tipo de tela: abrir outro cliente com a de cliente aberta usa a mesma aba.
      const existente = atual.current.abas.find((a) => tipoDaRota(a.rota) === tipoDaRota(rota));
      if (existente) {
        setAtivaId(existente.id); // a pessoa vê a aba que será usada antes de qualquer pergunta
        if (existente.rota === rota) return true;
        // A mesma tela aberta por outro módulo (ex.: Clientes por Vendas e por Encomendas): usa a aba que já está aberta,
        // sem perguntar nada e sem mexer no que há nela; só passa a valer a rota (e a cor) de quem abriu agora.
        if (rotaCanonica(existente.rota) === rotaCanonica(rota)) {
          setAbas((lista) => lista.map((a) => (a.id === existente.id ? { ...a, rota } : a)));
          return true;
        }
        // Outro registro do mesmo tipo: troca a tela da aba, perguntando antes se houver alterações não salvas.
        if (!(await confirmarDescarte(existente.id))) return false;
        setAbas((lista) => lista.map((a) => (a.id === existente.id ? { id: a.id, rota, origemId: a.origemId } : a)));
        return true;
      }
      if (atual.current.abas.length >= MAXIMO_DE_ABAS) {
        notificar({ tipo: "aviso", texto: `Já há ${MAXIMO_DE_ABAS} abas abertas. Feche alguma para abrir outra.` });
        return false;
      }
      const aba = { id: novoId(), rota, origemId: atual.current.ativaId };
      setAbas((lista) => [...lista, aba]);
      setAtivaId(aba.id);
      return true;
    },
    [notificar, confirmarDescarte],
  );

  const navegarNaAba = useCallback(
    async (abaId: string, destino: string, opcoes?: { forcar?: boolean }): Promise<boolean> => {
      const aba = atual.current.abas.find((a) => a.id === abaId);
      if (!aba || destino === aba.rota) return true;
      if (opcoes?.forcar) bloqueios.current.delete(abaId);
      if (!(await confirmarDescarte(abaId))) return false;

      const outra = atual.current.abas.find((a) => a.id !== abaId && tipoDaRota(a.rota) === tipoDaRota(destino));
      if (outra) {
        // Já existe uma aba desse tipo de tela: ela passa a mostrar o destino (se era outro registro, pergunta antes de
        // descartar o que houver nela) e esta se fecha.
        if (outra.rota !== destino && !(await confirmarDescarte(outra.id))) return false;
        setAbas((lista) => lista.filter((a) => a.id !== abaId).map((a) => (a.id === outra.id && a.rota !== destino ? { id: a.id, rota: destino, origemId: a.origemId } : a)));
        setAtivaId(outra.id);
      } else {
        setAbas((lista) => lista.map((a) => (a.id === abaId ? { id: a.id, rota: destino, origemId: a.origemId } : a)));
      }
      return true;
    },
    [confirmarDescarte],
  );

  const irParaModulo = useCallback(
    async (rota: string): Promise<boolean> => {
      const primeira = atual.current.abas[0]!;
      if (primeira.rota !== rota) {
        const outra = atual.current.abas.find((a) => tipoDaRota(a.rota) === tipoDaRota(rota));
        if (outra) {
          setAtivaId(outra.id);
          return true;
        }
        if (!(await confirmarDescarte(primeira.id))) return false;
        setAbas((lista) => lista.map((a, i) => (i === 0 ? { id: a.id, rota } : a)));
      }
      setAtivaId(primeira.id);
      return true;
    },
    [confirmarDescarte],
  );

  const valor = useMemo<Abas>(() => ({ abas, ativaId, ativar: setAtivaId, abrir, fechar, irParaModulo }), [abas, ativaId, abrir, fechar, irParaModulo]);
  const bloqueio = useMemo(
    () => ({ definir: (abaId: string, m: string | null) => void (m ? bloqueios.current.set(abaId, m) : bloqueios.current.delete(abaId)) }),
    [],
  );
  const titulo = useMemo(
    () => ({
      definirTitulo: (abaId: string, texto: string | undefined) =>
        setAbas((lista) => (lista.some((a) => a.id === abaId && a.titulo !== texto) ? lista.map((a) => (a.id === abaId ? { ...a, titulo: texto } : a)) : lista)),
    }),
    [],
  );

  return (
    <AbasContexto.Provider value={valor}>
      <BloqueioContexto.Provider value={bloqueio}>
        <TituloContexto.Provider value={titulo}>
          <NavegarContexto.Provider value={navegarNaAba}>
            {/* Fora de um painel (testes, telas soltas), o conteúdo pertence à aba ativa. */}
            <PainelDaAba abaId={ativaId}>{children}</PainelDaAba>
          </NavegarContexto.Provider>
        </TituloContexto.Provider>
      </BloqueioContexto.Provider>
    </AbasContexto.Provider>
  );
}

export function useAbas(): Abas {
  const a = useContext(AbasContexto);
  if (!a) throw new Error("useAbas fora de NavegacaoProvider");
  return a;
}

/**
 * Conteúdo de uma aba: só a ativa recebe atalhos de teclado e foco; as outras seguem montadas, escondidas.
 * Os valores de contexto são memoizados por aba: telas escondidas não re-renderizam quando outra aba muda
 * (isso mantém leves os quadros em que as animações de aba e de módulo começam).
 */
export function PainelDaAba({ abaId, children }: { abaId: string; children: ReactNode }) {
  const { abas, ativaId, abrir, fechar } = useAbas();
  const navegarNaAba = useContext(NavegarContexto);
  if (!navegarNaAba) throw new Error("PainelDaAba fora de NavegacaoProvider");
  const rota = abas.find((a) => a.id === abaId)?.rota ?? "";
  const ativa = ativaId === abaId;
  const tela = useMemo(() => ({ id: abaId, ativa }), [abaId, ativa]);
  const navegar = useCallback((destino: string, opcoes?: { forcar?: boolean }) => navegarNaAba(abaId, destino, opcoes), [navegarNaAba, abaId]);
  const bloqueio = useContext(BloqueioContexto);
  const fecharEsta = useCallback(
    (opcoes?: { forcar?: boolean }) => {
      if (opcoes?.forcar) bloqueio?.definir(abaId, null);
      return fechar(abaId);
    },
    [bloqueio, fechar, abaId],
  );
  const navegacao = useMemo(() => ({ rota, navegar, abrir, fechar: fecharEsta }), [rota, navegar, abrir, fecharEsta]);
  return (
    <AbaDaTelaContexto.Provider value={tela}>
      <NavegacaoDaAbaContexto.Provider value={navegacao}>{children}</NavegacaoDaAbaContexto.Provider>
    </AbaDaTelaContexto.Provider>
  );
}

/** A aba onde a tela está é a ativa? (Telas em abas escondidas não devem reagir ao teclado.) */
export function useAbaAtiva(): boolean {
  return useContext(AbaDaTelaContexto)?.ativa ?? true;
}

export function useNavegacao(): Navegacao {
  const navegacao = useContext(NavegacaoDaAbaContexto);
  if (!navegacao) throw new Error("useNavegacao fora de NavegacaoProvider");
  return navegacao;
}

/** Enquanto `ativo`, sair da tela (ou fechar a aba) pede confirmação. */
export function useBloqueioDeNavegacao(ativo: boolean, mensagem = "Há alterações não salvas. Se sair agora, elas serão perdidas."): void {
  const contexto = useContext(BloqueioContexto);
  const abaId = useContext(AbaDaTelaContexto)?.id;
  useEffect(() => {
    if (!contexto || !abaId) return;
    contexto.definir(abaId, ativo ? mensagem : null);
    return () => contexto.definir(abaId, null);
  }, [ativo, mensagem, contexto, abaId]);
}

/** Título da aba definido pela tela (ex.: o nome do cliente aberto). `null` volta ao título da rota. */
export function useTituloDaAba(titulo: string | null): void {
  const abaId = useContext(AbaDaTelaContexto)?.id;
  const { definirTitulo } = useContext(TituloContexto) ?? {};
  useEffect(() => {
    if (!abaId) return;
    definirTitulo?.(abaId, titulo ?? undefined);
  }, [abaId, titulo, definirTitulo]);
}
