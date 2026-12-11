import { useState } from "react";
import { AMOSTRAS } from "@/shared/impressao/amostras";
import { Bancada } from "@/shared/impressao/Bancada";
import { TIPOS_DE_DOCUMENTO, type TipoDeDocumento } from "@/shared/impressao/espelho";
import { Segmentado } from "@/shared/ui/Segmentado";
import { VoltarDoDesvio } from "@/shared/ui/VoltarDoDesvio";

/** O cadastro dos espelhos: a mesma bancada da impressão, sobre um documento de exemplo de cada tipo. */
export function EspelhosDeImpressao() {
  const [tipo, setTipo] = useState<TipoDeDocumento>("venda");
  return (
    <section aria-labelledby="titulo-espelhos" className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 flex-wrap items-center gap-3 border-b border-borda px-4 py-3">
        <VoltarDoDesvio />
        <h1 id="titulo-espelhos" className="text-xl font-semibold">
          Espelhos de impressão
        </h1>
        <Segmentado semRotulo rotulo="Documento" opcoes={[...TIPOS_DE_DOCUMENTO]} valor={tipo} aoMudar={(v) => setTipo(v as TipoDeDocumento)} />
      </header>
      <Bancada key={tipo} documento={AMOSTRAS[tipo]} />
    </section>
  );
}
