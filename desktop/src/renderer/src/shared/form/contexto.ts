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

/** Como as seções avisam o formulário que existem (para o atalho de seções no topo). Fora de um formulário padrão, não faz nada. */
export const SecoesContexto = createContext<((secao: SecaoRegistrada) => () => void) | null>(null);
