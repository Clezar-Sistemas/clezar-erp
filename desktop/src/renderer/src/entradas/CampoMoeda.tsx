import { useLayoutEffect, useRef, type InputHTMLAttributes } from "react";
import { Input } from "@/components/ui/campos";
import { centavosDoTexto, formatarCentavos } from "./dinheiro";

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> {
  /** Valor em centavos (inteiro). */
  valor: number;
  aoMudar: (centavos: number) => void;
}

/** Campo de valor em reais: digitar 1234 vira R$ 12,34. Guarda e devolve centavos inteiros. */
export function CampoMoeda({ valor, aoMudar, ...props }: Props) {
  const ref = useRef<HTMLInputElement>(null);

  // O cursor fica sempre no fim, como em uma calculadora.
  useLayoutEffect(() => {
    const campo = ref.current;
    if (campo && document.activeElement === campo) campo.setSelectionRange(campo.value.length, campo.value.length);
  });

  return (
    <Input
      {...props}
      ref={ref}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={formatarCentavos(valor)}
      onChange={(e) => aoMudar(centavosDoTexto(e.target.value))}
      onFocus={(e) => {
        props.onFocus?.(e);
        const { length } = e.currentTarget.value;
        e.currentTarget.setSelectionRange(length, length);
      }}
      className={props.className ? `text-right tabular-nums ${props.className}` : "text-right tabular-nums"}
    />
  );
}
