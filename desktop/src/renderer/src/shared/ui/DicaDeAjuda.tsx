import { useId } from "react";
import { IconeInfo } from "@/shared/ui/icones";

/**
 * Um "i" pequeno que mostra uma explicação ao passar o mouse ou ao focar (teclado). Para o texto de apoio que ajuda só uma vez
 * ou só quem tem dúvida: não ocupa a tela o tempo todo. O que é óbvio, nem isso precisa. O texto fica na página (só escondido), então
 * leitores de tela o leem pelo `aria-describedby` do botão, ou do campo, se `id` for o `${id}-ajuda` dele.
 */
export function DicaDeAjuda({ texto, id }: { texto: string; id?: string }) {
  const idGerado = useId();
  const idDoTexto = id ?? idGerado;
  return (
    <span className="group relative inline-flex align-middle">
      <button
        type="button"
        aria-label="Mais informações"
        aria-describedby={idDoTexto}
        className="inline-flex size-4 cursor-help items-center justify-center rounded-full text-suave hover:text-texto focus-visible:text-texto [&_svg]:size-4"
      >
        <IconeInfo />
      </button>
      <span
        id={idDoTexto}
        role="tooltip"
        className="pointer-events-none invisible absolute left-0 top-full z-20 mt-1 w-max max-w-64 whitespace-normal rounded-padrao border border-borda bg-cartao px-2 py-1 text-xs font-normal normal-case text-texto shadow-md group-focus-within:visible group-hover:visible"
      >
        {texto}
      </span>
    </span>
  );
}
