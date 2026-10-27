import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useConfirmar } from "@/components/Confirmacao";

interface Navegacao {
  rota: string;
  /** `forcar` pula a pergunta de "descartar alterações": para quando o que estava pendente acabou de ser salvo. */
  navegar(rota: string, opcoes?: { forcar?: boolean }): Promise<boolean>;
}

const Contexto = createContext<Navegacao | null>(null);
const BloqueioContexto = createContext<{ definir(mensagem: string | null): void } | null>(null);

/** Navegação interna simples (sem URL). Se uma tela marcou alterações não salvas, pergunta antes de sair. */
export function NavegacaoProvider({ inicial, children }: { inicial: string; children: ReactNode }) {
  const [rota, setRota] = useState(inicial);
  const bloqueio = useRef<string | null>(null);
  const confirmar = useConfirmar();

  const navegar = useCallback(
    async (destino: string, opcoes?: { forcar?: boolean }) => {
      if (destino === rota) return true;
      if (opcoes?.forcar) {
        bloqueio.current = null;
      }

      if (bloqueio.current) {
        const sair = await confirmar({
          titulo: "Descartar alterações?",
          mensagem: bloqueio.current,
          confirmar: "Descartar e sair",
          cancelar: "Continuar editando",
          perigo: true,
        });
        if (!sair) return false;
        bloqueio.current = null;
      }
      setRota(destino);
      return true;
    },
    [rota, confirmar],
  );

  const valor = useMemo(() => ({ rota, navegar }), [rota, navegar]);
  const definir = useMemo(() => ({ definir: (m: string | null) => void (bloqueio.current = m) }), []);

  return (
    <Contexto.Provider value={valor}>
      <BloqueioContexto.Provider value={definir}>{children}</BloqueioContexto.Provider>
    </Contexto.Provider>
  );
}

export function useNavegacao(): Navegacao {
  const n = useContext(Contexto);
  if (!n) throw new Error("useNavegacao fora de NavegacaoProvider");
  return n;
}

/** Enquanto `ativo`, sair da tela pede confirmação. */
export function useBloqueioDeNavegacao(ativo: boolean, mensagem = "Há alterações não salvas. Se sair agora, elas serão perdidas."): void {
  const contexto = useContext(BloqueioContexto);
  useEffect(() => {
    contexto?.definir(ativo ? mensagem : null);
    return () => contexto?.definir(null);
  }, [ativo, mensagem, contexto]);
}
