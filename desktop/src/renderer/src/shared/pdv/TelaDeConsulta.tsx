import { useState, type ReactNode } from "react";
import { PainelLateral, colunasComPainel } from "@/shared/ui/PainelLateral";
import { cn } from "@/shared/lib/utils";

interface Props {
  /** O registro: número e pessoa. */
  titulo: string;
  subtitulo: ReactNode;
  /** Situação (e prazo), ao lado do título. */
  selos: ReactNode;
  /** Dados, itens e o que mais o registro tem. */
  children: ReactNode;
  /** A coluna da direita: totais e pagamentos. */
  lateral: ReactNode;
  /** O rodapé: as operações sobre o registro (ou o formulário de uma delas). */
  rodape: ReactNode;
}

/**
 * A consulta de um lançamento (venda, ficha, encomenda), com o mesmo desenho da tela em que se lança: o registro à esquerda, o resumo à
 * direita e as operações no rodapé. Nada aqui se edita; para isso há "Editar".
 */
export function TelaDeConsulta({ titulo, subtitulo, selos, children, lateral, rodape }: Props) {
  const [lateralRecolhida, setLateralRecolhida] = useState(false);

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 overflow-auto">
        <div className={cn("min-h-full", colunasComPainel(lateralRecolhida))}>
          <div className="flex min-w-0 flex-col gap-6 px-6 py-5">
            <header className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold">{titulo}</h2>
                <p className="text-sm text-suave">{subtitulo}</p>
              </div>
              <span className="flex items-center gap-2">{selos}</span>
            </header>
            {children}
          </div>
          <PainelLateral titulo="Resumo" semCabecalho recolhida={lateralRecolhida} aoAlternar={() => setLateralRecolhida((r) => !r)}>
            <div className="flex flex-col pt-8 [&>*:last-child]:border-b-0 [&>*]:border-b [&>*]:border-borda [&>*]:py-4">{lateral}</div>
          </PainelLateral>
        </div>
      </div>
      <div className="border-t border-borda bg-cartao">
        <div className="mx-auto w-full max-w-5xl px-6 py-3 [&>div]:justify-center">{rodape}</div>
      </div>
    </div>
  );
}
