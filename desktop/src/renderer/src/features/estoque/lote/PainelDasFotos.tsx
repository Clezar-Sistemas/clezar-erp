import { useState } from "react";
import { Dialogo } from "@/shared/ui/Dialogo";
import { cn } from "@/shared/lib/utils";

const EXEMPLOS = [
  ["PJ-001.jpg", "foto principal do produto de referência PJ-001"],
  ["PJ-001_2.jpg", "segunda foto do mesmo produto"],
  ["Pijama longo listrado.jpg", "também vale o nome do produto"],
];

interface Props {
  aberto: boolean;
  /** Sem produto preenchido não há com o que casar os nomes. */
  temProdutos: boolean;
  aoFechar: () => void;
  aoEscolher: (arquivos: File[]) => void;
}

/** Fotos de vários produtos de uma vez: o nome de cada arquivo diz de quem ela é. */
export function PainelDasFotos({ aberto, temProdutos, aoFechar, aoEscolher }: Props) {
  const [sobre, setSobre] = useState(false);
  return (
    <Dialogo aberto={aberto} aoFechar={aoFechar} titulo="Fotos de vários produtos" largura="max-w-xl">
      <div className="flex flex-col gap-4 pt-4 text-sm">
        <p className="text-suave">Escolha todas as fotos juntas: o nome de cada arquivo diz de qual produto ela é. Para um produto só, use o ícone de foto na linha dele.</p>
        <dl className="flex flex-col gap-1.5">
          {EXEMPLOS.map(([arquivo, destino]) => (
            <div key={arquivo} className="flex flex-wrap gap-x-2">
              <dt className="font-medium">{arquivo}</dt>
              <dd className="text-suave">{destino}</dd>
            </div>
          ))}
        </dl>
        {temProdutos ? (
          <label
            className={cn("flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-dashed border-borda-forte px-4 py-8 text-center transition-colors hover:bg-realce focus-within:border-foco", sobre && "bg-realce")}
            onDragOver={(e) => {
              e.preventDefault();
              setSobre(true);
            }}
            onDragLeave={() => setSobre(false)}
            onDrop={(e) => {
              e.preventDefault();
              setSobre(false);
              aoEscolher(Array.from(e.dataTransfer.files));
            }}
          >
            <span className="font-medium">Arraste as fotos para cá ou clique para escolher</span>
            <span className="text-suave">JPEG, PNG ou WebP, até 10 por produto</span>
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              aria-label="Fotos dos produtos"
              onChange={(e) => {
                aoEscolher(Array.from(e.target.files ?? []));
                e.target.value = "";
              }}
            />
          </label>
        ) : (
          <p className="rounded-padrao bg-alerta-suave px-3 py-2 text-alerta">Preencha os produtos na grade antes: é pela referência ou pelo nome que as fotos acham o lugar.</p>
        )}
      </div>
    </Dialogo>
  );
}
