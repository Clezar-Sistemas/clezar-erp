import { useLayoutEffect, useRef, useState, type InputHTMLAttributes } from "react";
import { Input } from "@/shared/ui/campos";
import { centavosDoTexto, formatarCentavos, limparTextoDeValor, textoDoValor } from "./dinheiro";

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> {
  /** Valor em centavos (inteiro). */
  valor: number;
  aoMudar: (centavos: number) => void;
}

/**
 * Campo de valor em reais, digitado como se escreve: 100 são R$ 100,00 e a vírgula separa os centavos (100,50). Ao entrar no campo,
 * o texto vira o valor editável (vazio se for zero) e fica todo selecionado: o que se digita substitui, não soma ao que já havia.
 * Ao sair, mostra formatado (R$ 100,50). Guarda e devolve centavos inteiros.
 */
export function CampoMoeda({ valor, aoMudar, ...props }: Props) {
  // Enquanto o campo tem o foco, o que a pessoa vê é o texto que ela digita; fora dele, o valor formatado.
  const [texto, setTexto] = useState<string | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  // Ao entrar no campo, o texto muda para o valor editável; só depois dessa troca é que se pode selecioná-lo (antes, o cursor ficaria
  // onde a pessoa clicou). Feito na renderização, e não num temporizador, para nunca cair no meio do que a pessoa já está digitando.
  const selecionar = useRef(false);
  useLayoutEffect(() => {
    if (selecionar.current && campo.current) {
      selecionar.current = false;
      campo.current.select();
    }
  });

  return (
    <Input
      {...props}
      ref={campo}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={texto ?? formatarCentavos(valor)}
      onChange={(e) => {
        const limpo = limparTextoDeValor(e.target.value);
        setTexto(limpo);
        aoMudar(centavosDoTexto(limpo));
      }}
      onFocus={(e) => {
        props.onFocus?.(e);
        selecionar.current = true;
        setTexto(textoDoValor(valor));
      }}
      onBlur={(e) => {
        setTexto(null);
        props.onBlur?.(e);
      }}
      className={props.className ? `text-right tabular-nums ${props.className}` : "text-right tabular-nums"}
    />
  );
}
