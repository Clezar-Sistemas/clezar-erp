import { createContext, useContext } from "react";

const SomenteLeituraContexto = createContext(false);

export const SomenteLeituraProvider = SomenteLeituraContexto.Provider;

/** Verdadeiro dentro de um formulário em modo de consulta: todo campo fica desabilitado. */
export const useSomenteLeitura = () => useContext(SomenteLeituraContexto);
