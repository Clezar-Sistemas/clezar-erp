import { cva, type VariantProps } from "class-variance-authority";
import { useId, type ButtonHTMLAttributes } from "react";
import { cn } from "@/shared/lib/utils";

const variantes = cva(
  "inline-flex items-center justify-center rounded-full text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50",
  {
    variants: {
      variante: {
        primaria: "bg-primaria text-primaria-texto hover:opacity-90",
        contorno: "border border-borda-forte bg-cartao hover:bg-realce",
        fantasma: "hover:bg-realce",
        fundo: "bg-fundo-suave text-texto",
        perigo: "bg-perigo text-fundo hover:opacity-90",
      },
      tamanho: { padrao: "h-11 px-5", pequeno: "h-8 px-3.5" },
    },
    defaultVariants: { variante: "primaria", tamanho: "padrao" },
  },
);

export type PropsBotao = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof variantes> & {
    /**
     * Ação que pertence ao fluxo mas está indisponível agora: continua visível e focável (aria-disabled),
     * não dispara e explica o motivo em um tooltip (também lido por leitores de tela).
     */
    motivoDesabilitado?: string;
    /**
     * A ação deste botão está em andamento: ele não dispara de novo e mais nada aparece em volta. Quem diz o que está
     * acontecendo é o próprio texto do botão ("Salvando...").
     */
    ocupado?: boolean;
    /** De que lado do botão o tooltip se alinha: "fim" para botões junto da borda direita da tela. */
    dica?: "inicio" | "fim";
    /** Para onde o tooltip abre. Botões na base da tela abrem "acima": abaixo, mesmo invisível, ele aumentaria a área rolável. */
    lado?: "abaixo" | "acima";
  };

export function Button({ className, variante, tamanho, motivoDesabilitado, ocupado = false, dica = "inicio", lado = "abaixo", onClick, children, ...props }: PropsBotao) {
  const idDica = useId();

  if (ocupado || !motivoDesabilitado) {
    return (
      // Dentro de um <form>, botão sem tipo envia o formulário. Quem quer enviar declara type="submit".
      // Ocupado é o mesmo elemento (não perde o foco), com o clique anulado: nem o Enter envia de novo.
      <button
        type="button"
        className={cn(variantes({ variante, tamanho }), className)}
        {...props}
        {...(ocupado ? { "aria-disabled": true, "aria-busy": true } : {})}
        onClick={ocupado ? (e) => e.preventDefault() : onClick}
      >
        {children}
      </button>
    );
  }

  return (
    <span className={cn("group relative inline-flex", className?.includes("w-full") && "w-full")}>
      <button
        {...props}
        type={props.type ?? "button"}
        aria-disabled="true"
        aria-describedby={idDica}
        className={cn(variantes({ variante, tamanho }), className)}
        onClick={(e) => e.preventDefault()}
      >
        {children}
      </button>
      <span
        id={idDica}
        role="tooltip"
        className={cn("pointer-events-none invisible absolute z-20 w-max max-w-44 rounded-padrao border border-borda bg-cartao px-2 py-1 text-xs text-texto shadow-md group-focus-within:visible group-hover:visible", lado === "acima" ? "bottom-full mb-1" : "top-full mt-1", dica === "fim" ? "right-0" : "left-0")}
      >
        {motivoDesabilitado}
      </span>
    </span>
  );
}
