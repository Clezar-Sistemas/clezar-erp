import { useState, type ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { IconeEsquerda, IconeImprimir } from "@/shared/ui/icones";
import { PainelLateral, colunasComPainel } from "@/shared/ui/PainelLateral";
import { cn } from "@/shared/lib/utils";
import { Carregando } from "@/shared/ui/Estados";
import { useAtalho } from "@/app/atalhos";
import { useNotificarSeHouver } from "@/shared/ui/Toasts";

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
  /** O voltar, à esquerda do título, como nas telas de lançamento. */
  aoVoltar: () => void;
  /** O botão "Imprimir", no rodapé ao lado das operações. */
  imprimir: { aoClicar: () => void; motivoDesabilitado?: string };
}

/**
 * A consulta de um lançamento (venda, ficha, encomenda), com o mesmo desenho da tela em que se lança: o registro à esquerda, o resumo à
 * direita e as operações no rodapé. É a tela do registro que já não se edita por inteiro; o que ainda muda entra como campo no resumo.
 */
export function TelaDeConsulta({ titulo, subtitulo, selos, children, lateral, rodape, aoVoltar, imprimir }: Props) {
  const [lateralRecolhida, setLateralRecolhida] = useState(false);
  const notificar = useNotificarSeHouver();
  useAtalho("imprimir", () => (imprimir.motivoDesabilitado ? notificar({ tipo: "aviso", texto: imprimir.motivoDesabilitado }) : imprimir.aoClicar()));

  return (
    <div className="flex h-full flex-col bg-fundo-suave">
      <div className="min-h-0 flex-1 overflow-auto">
        <div className={cn("min-h-full", colunasComPainel(lateralRecolhida))}>
          <div className="flex min-w-0 flex-col">
            <header className="superficie-de-trabalho sticky top-0 z-10 flex flex-wrap items-center gap-3 px-6 py-3">
              <BotaoVoltar aoVoltar={aoVoltar} />
              <div className="min-w-0">
                <h2 className="text-lg font-semibold">{titulo}</h2>
                <p className="text-sm text-suave">{subtitulo}</p>
              </div>
              <span className="flex items-center gap-2">{selos}</span>
            </header>
            <div className="flex min-w-0 flex-col gap-6 px-6 pb-5 pt-2">{children}</div>
          </div>
          <PainelLateral titulo="Resumo" semCabecalho recolhida={lateralRecolhida} aoAlternar={() => setLateralRecolhida((r) => !r)}>
            <div className="flex flex-col [&>*:first-child]:pt-0 [&>*:last-child]:border-b-0 [&>*]:border-b [&>*]:border-borda [&>*]:py-6">{lateral}</div>
          </PainelLateral>
        </div>
      </div>
      <div className="border-t border-borda bg-cartao">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-center gap-3 px-6 py-3">
          <Button type="button" variante="contorno" className="h-11 gap-2 rounded-full px-5 [&_svg]:size-4" lado="acima" motivoDesabilitado={imprimir.motivoDesabilitado} onClick={imprimir.aoClicar}>
            <IconeImprimir />
            Imprimir
          </Button>
          {rodape}
        </div>
      </div>
    </div>
  );
}

export function BotaoVoltar({ aoVoltar }: { aoVoltar: () => void }) {
  useAtalho("voltar", () => aoVoltar());
  return (
    <Button type="button" variante="fantasma" className="-ml-2 size-10 shrink-0 px-0 [&_svg]:size-[22px]" aria-label="Voltar" title="Voltar" onClick={aoVoltar}>
      <IconeEsquerda />
    </Button>
  );
}

/** Enquanto o registro não chega: já dá para voltar. */
export function CarregandoConsulta({ rotulo, aoVoltar }: { rotulo: string; aoVoltar: () => void }) {
  return (
    <div className="flex flex-col items-start gap-4 px-6 py-3">
      <BotaoVoltar aoVoltar={aoVoltar} />
      <div className="w-full">
        <Carregando rotulo={rotulo} linhas={5} />
      </div>
    </div>
  );
}
