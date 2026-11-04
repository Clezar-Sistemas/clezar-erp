import { createContext, useContext, type ReactNode } from "react";

const SomenteLeituraContexto = createContext(false);

export const SomenteLeituraProvider = SomenteLeituraContexto.Provider;

/** Verdadeiro dentro de um formulário em modo de consulta: todo campo fica desabilitado. */
export const useSomenteLeitura = () => useContext(SomenteLeituraContexto);

export interface SecaoRegistrada {
  id: string;
  titulo: string;
  icone: ReactNode;
}

/** O que cada seção recebe do formulário: como se registrar (para as abas do topo) e se está aberta ou recolhida. */
export interface ControleDeSecoes {
  registrar(secao: SecaoRegistrada): () => void;
  estaAberta(id: string): boolean;
  alternar(id: string): void;
}

/** Fora de um formulário padrão, não existe: a seção fica sempre aberta e não se registra em lugar nenhum. */
export const SecoesContexto = createContext<ControleDeSecoes | null>(null);
