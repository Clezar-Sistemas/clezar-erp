import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { Dialogo } from "./Dialogo";

export interface PedidoDeConfirmacao {
  titulo: string;
  mensagem: string;
  confirmar?: string;
  cancelar?: string;
  perigo?: boolean;
  /**
   * O foco já abre no botão de confirmar, e Enter confirma. Sem isto o foco abre em "Cancelar" (o lado seguro): só vale para
   * quem a confirmação é uma formalidade (ex.: sair e descartar alterações que a pessoa já decidiu abandonar).
   */
  focoNaConfirmacao?: boolean;
}

type Confirmar = (pedido: PedidoDeConfirmacao) => Promise<boolean>;

const Contexto = createContext<Confirmar | null>(null);

export function ConfirmacaoProvider({ children }: { children: ReactNode }) {
  const [pedido, setPedido] = useState<PedidoDeConfirmacao | null>(null);
  const resolver = useRef<((resposta: boolean) => void) | null>(null);

  const confirmar = useCallback<Confirmar>(
    (novo) =>
      new Promise<boolean>((resolve) => {
        resolver.current?.(false);
        resolver.current = resolve;
        setPedido(novo);
      }),
    [],
  );

  function responder(resposta: boolean) {
    resolver.current?.(resposta);
    resolver.current = null;
    setPedido(null);
  }

  return (
    <Contexto.Provider value={confirmar}>
      {children}
      <Dialogo aberto={pedido !== null} aoFechar={() => responder(false)} titulo={pedido?.titulo ?? ""}>
        <p className="text-sm text-suave">{pedido?.mensagem}</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variante="contorno" data-foco-inicial={pedido?.focoNaConfirmacao ? undefined : ""} onClick={() => responder(false)}>
            {pedido?.cancelar ?? "Cancelar"}
          </Button>
          <Button variante={pedido?.perigo ? "perigo" : "primaria"} data-foco-inicial={pedido?.focoNaConfirmacao ? "" : undefined} onClick={() => responder(true)}>
            {pedido?.confirmar ?? "Confirmar"}
          </Button>
        </div>
      </Dialogo>
    </Contexto.Provider>
  );
}

export function useConfirmar(): Confirmar {
  const confirmar = useContext(Contexto);
  if (!confirmar) throw new Error("useConfirmar fora de ConfirmacaoProvider");
  return confirmar;
}
