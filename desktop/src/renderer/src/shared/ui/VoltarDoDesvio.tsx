import { createContext, useContext } from "react";
import { Button } from "@/shared/ui/button";
import { IconeEsquerda } from "@/shared/ui/icones";

/** O desvio em que a tela está: ela foi aberta a partir de outra, e voltar fecha esta e devolve a pessoa à de origem. */
export interface Desvio {
  /** "Voltar para Nova venda". */
  rotulo: string;
  voltar(): void;
}

export const DesvioContexto = createContext<Desvio | null>(null);

/** Botão de voltar do desvio, para a barra ou o cabeçalho de cada tela (nunca numa faixa à parte). Fora de um desvio, não aparece. */
export function VoltarDoDesvio() {
  const desvio = useContext(DesvioContexto);
  if (!desvio) return null;
  return (
    <Button type="button" variante="fantasma" className="-ml-2 size-10 shrink-0 px-0 [&_svg]:size-[22px]" aria-label={desvio.rotulo} title={desvio.rotulo} onClick={desvio.voltar}>
      <IconeEsquerda />
    </Button>
  );
}
