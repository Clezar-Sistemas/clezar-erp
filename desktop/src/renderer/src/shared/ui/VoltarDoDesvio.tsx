import { createContext, useContext, useEffect } from "react";
import { Button } from "@/shared/ui/button";
import { IconeEsquerda } from "@/shared/ui/icones";

/** O desvio em que a tela está: ela foi aberta a partir de outra, e voltar fecha esta e devolve a pessoa à de origem. */
export interface Desvio {
  /** "Voltar para Nova venda". */
  rotulo: string;
  voltar(): void;
  /** A tela avisa que já mostra o seu botão de voltar (na própria barra), para a faixa de reserva não aparecer em cima. Devolve o "desavisar". */
  registrar(): () => void;
}

export const DesvioContexto = createContext<Desvio | null>(null);

/** Para telas que já têm o seu botão de voltar (como os cadastros): evita a faixa de reserva "← Voltar para …" por cima. */
export function useRegistrarVoltar(ativo = true): void {
  const desvio = useContext(DesvioContexto);
  useEffect(() => (ativo && desvio ? desvio.registrar() : undefined), [desvio, ativo]);
}

/** Botão de voltar do desvio, para a barra de ferramentas da tela (ao lado do filtro e do "+"). Fora de um desvio, não aparece. */
export function VoltarDoDesvio() {
  const desvio = useContext(DesvioContexto);
  useRegistrarVoltar();
  if (!desvio) return null;
  return (
    <Button type="button" variante="fantasma" className="size-10 shrink-0 px-0 [&_svg]:size-[22px]" aria-label={desvio.rotulo} title={desvio.rotulo} onClick={desvio.voltar}>
      <IconeEsquerda />
    </Button>
  );
}
