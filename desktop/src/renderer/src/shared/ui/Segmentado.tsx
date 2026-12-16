import { useRealceDeslizante } from "@/shared/lib/useRealceDeslizante";
import { cn } from "@/shared/lib/utils";

interface Props {
  rotulo: string;
  opcoes: { valor: string; rotulo: string }[];
  valor: string;
  aoMudar: (valor: string) => void;
  /** Esconde o nome ao lado (o leitor de tela continua lendo): para opções que se explicam sozinhas ("Ativos", "Inativos"). */
  semRotulo?: boolean;
}

/** Escolha única entre poucas opções, em pílulas: o realce claro desliza até a escolhida. */
export function Segmentado({ rotulo, opcoes, valor, aoMudar, semRotulo = false }: Props) {
  const { registrar, estilo } = useRealceDeslizante(valor, opcoes.length);
  return (
    <div className="flex items-center gap-2 text-xs">
      {!semRotulo && (
        <span aria-hidden="true" className="text-suave">
          {rotulo}
        </span>
      )}
      <div role="radiogroup" aria-label={rotulo} className="relative flex rounded-full bg-campo p-1">
        <span aria-hidden="true" className="absolute left-0 top-0 rounded-full bg-cartao shadow-sm transition-[translate,width] duration-300 ease-out" style={estilo} />
        {opcoes.map((o) => (
          <button
            key={o.valor}
            ref={registrar(o.valor)}
            type="button"
            role="radio"
            aria-checked={o.valor === valor}
            className={cn("relative h-8 cursor-pointer whitespace-nowrap rounded-full px-3.5 font-medium transition-colors duration-300 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-borda-forte", o.valor === valor ? "text-texto" : "text-suave hover:text-texto focus-visible:bg-realce")}
            onClick={() => aoMudar(o.valor)}
          >
            {o.rotulo}
          </button>
        ))}
      </div>
    </div>
  );
}
