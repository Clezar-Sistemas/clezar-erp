import { BotaoVoltar } from "@/shared/pdv/TelaDeConsulta";
import { useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { IconeFechar, IconeImprimir, IconeSalvar } from "@/shared/ui/icones";
import { BlocoLateral, PainelLateral, colunasComPainel } from "@/shared/ui/PainelLateral";
import { cn } from "@/shared/lib/utils";
import { useBloqueioDeNavegacao } from "@/app/navegacao";
import { DesvioContexto, VoltarDoDesvio } from "@/shared/ui/VoltarDoDesvio";
import { useAtalho } from "@/app/atalhos";
import { useNotificarSeHouver } from "@/shared/ui/Toasts";

/** O que a tela de lançamento mostra a mais quando abre um registro que já existe (abrir é editar). */
export interface RegistroAberto {
  titulo: string;
  /** Situação (e prazo), ao lado do título. */
  selos: ReactNode;
  /** O que o registro tem além do que se edita (contas a receber), no fim do resumo. */
  blocos?: ReactNode;
  /** As operações sobre o registro, no rodapé. */
  operacoes: ReactNode;
  aoVoltar: () => void;
  /** Imprime o documento como está salvo. */
  imprimir: () => void;
  /** Avisa que há (ou não há mais) alteração por salvar. */
  aoMudarAlterado: (alterado: boolean) => void;
}

interface Props {
  registro?: RegistroAberto;
  /** Nome da tela, para leitores de tela ("Nova venda"). */
  titulo: string;
  /** O que se preenche: dados, busca de produtos e itens. */
  children: ReactNode;
  /** A coluna da direita, sempre à vista: totais e pagamentos. Sem ela, os campos ficam centralizados, como nos cadastros. */
  lateral?: ReactNode;
  rotuloDoRegistrar: string;
  rotuloRegistrando: string;
  /** Por que registrar ainda não pode; vazio quando pode. */
  motivoDeNaoRegistrar?: string;
  salvando: boolean;
  /** Há algo digitado: sair da tela passa a pedir confirmação. */
  alterado: boolean;
  aoRegistrar: () => void;
  aoCancelar?: () => void;
  /** O botão "Imprimir" no rodapé, ao lado do registrar: imprime o que está na tela, antes de registrar. */
  imprimir?: { aoClicar: () => void; motivoDesabilitado?: string };
}

/**
 * O esqueleto das telas de lançamento (venda, ficha, encomenda): o que se preenche à esquerda, o resumo com os pagamentos sempre à
 * direita e as ações no rodapé (Cancelar, Imprimir e Registrar).
 */
export function TelaDeLancamento({ titulo, children, lateral, rotuloDoRegistrar, rotuloRegistrando, motivoDeNaoRegistrar, salvando, alterado, aoRegistrar, aoCancelar, imprimir: imprimirDoLancamento, registro }: Props) {
  const imprimir = registro ? { aoClicar: registro.imprimir, motivoDesabilitado: alterado ? "Salve as alterações antes de imprimir." : undefined } : imprimirDoLancamento;
  const aoMudarAlterado = registro?.aoMudarAlterado;
  useEffect(() => {
    aoMudarAlterado?.(alterado);
    return () => aoMudarAlterado?.(false);
  }, [alterado, aoMudarAlterado]);
  const [lateralRecolhida, setLateralRecolhida] = useState(false);
  useBloqueioDeNavegacao(alterado);

  function aoEnviar(e: FormEvent) {
    e.preventDefault();
    aoRegistrar();
  }

  // Atalhos: salvar (se ainda não pode, diz por quê), voltar, imprimir e "+" para ir à busca de produtos.
  const formulario = useRef<HTMLFormElement>(null);
  const desvio = useContext(DesvioContexto);
  const notificar = useNotificarSeHouver();
  useAtalho(
    "salvar",
    () => {
      if (salvando) return;
      if (motivoDeNaoRegistrar) notificar({ tipo: "aviso", texto: motivoDeNaoRegistrar });
      else aoRegistrar();
    },
    { escopo: formulario },
  );
  useAtalho("voltar", () => void (aoCancelar ? aoCancelar() : desvio?.voltar()), { ativo: !registro && Boolean(aoCancelar ?? desvio), escopo: formulario });
  useAtalho("imprimir", () => (imprimir?.motivoDesabilitado ? notificar({ tipo: "aviso", texto: imprimir.motivoDesabilitado }) : imprimir?.aoClicar()), { ativo: Boolean(imprimir), escopo: formulario });
  useAtalho("novo", () => {
    const busca = formulario.current?.querySelector<HTMLInputElement>("[data-busca-de-produto]");
    if (!busca) return false;
    busca.focus();
    busca.select();
  });

  return (
    <form ref={formulario} className="flex min-h-full flex-col bg-fundo-suave" noValidate aria-label={titulo} aria-busy={salvando} onSubmit={aoEnviar}>
      <div className={cn("flex-1", lateral ? colunasComPainel(lateralRecolhida) : "flex flex-col")}>
        <div className="flex min-w-0 flex-col">
          {/* No alto da coluna da esquerda, como nos cadastros: voltar, o título e o estado. O painel da direita sobe até o topo. */}
          <div className="superficie-de-trabalho sticky top-0 z-10 flex flex-wrap items-center gap-3 px-6 py-3">
            {registro ? <BotaoVoltar aoVoltar={registro.aoVoltar} /> : <VoltarDoDesvio />}
            <h1 className="min-w-0 truncate text-lg font-semibold">{registro?.titulo ?? titulo}</h1>
            {registro && <span className="flex items-center gap-2">{registro.selos}</span>}
            {alterado && (
              <span className="flex items-center gap-1.5 text-xs text-alerta" aria-live="polite">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-alerta" />
                Não salvo
              </span>
            )}
          </div>
          <div className={cn("min-w-0 flex-1 px-6", lateral ? "pb-6 pt-2" : "pb-8 pt-2")}>
            <div className={cn("flex w-full flex-col gap-6", lateral ? "passo-de-lancamento" : "mx-auto max-w-[46.5rem]")}>{children}</div>
          </div>
        </div>
        {lateral && (
          <PainelLateral titulo="Resumo" semCabecalho recolhida={lateralRecolhida} aoAlternar={() => setLateralRecolhida((r) => !r)}>
            {/* Os blocos do resumo são faixas soltas no painel, separadas por uma linha fina: sem cartões dentro do painel. */}
            <div className="flex flex-col [&>section:first-child]:pt-0 [&>section:last-child]:border-b-0 [&>section]:border-b [&>section]:border-borda [&>section]:py-6">{lateral}{registro?.blocos}</div>
          </PainelLateral>
        )}
      </div>

      <div data-rodape-do-formulario="" className="superficie-de-trabalho sticky bottom-0 z-10 border-t border-borda bg-cartao">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-center gap-3 px-6 py-3">
          {registro?.operacoes}
          {aoCancelar && (
            <Button type="button" variante="fantasma" className="h-11 gap-2 rounded-full px-5 [&_svg]:size-4" onClick={aoCancelar}>
              <IconeFechar />
              Cancelar
            </Button>
          )}
          {imprimir && (
            <Button type="button" variante="contorno" className="h-11 gap-2 rounded-full px-5 [&_svg]:size-4" lado="acima" motivoDesabilitado={imprimir.motivoDesabilitado} onClick={imprimir.aoClicar}>
              <IconeImprimir />
              Imprimir
            </Button>
          )}
          <Button type="submit" className="h-11 gap-2 rounded-full px-6 [&_svg]:size-4" lado="acima" ocupado={salvando} motivoDesabilitado={motivoDeNaoRegistrar}>
            <IconeSalvar />
            {salvando ? rotuloRegistrando : rotuloDoRegistrar}
          </Button>
        </div>
      </div>
    </form>
  );
}

export { BlocoLateral };

/** Uma linha "rótulo ... valor" do resumo. `forte` é o total. */
export function LinhaDoResumo({ rotulo, valor, forte }: { rotulo: string; valor: ReactNode; forte?: boolean }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-3 text-sm", forte && "mt-1 border-t border-borda pt-3 text-base font-semibold [&_dd]:text-lg")}>
      <dt className={forte ? undefined : "text-suave"}>{rotulo}</dt>
      <dd className="tabular-nums">{valor}</dd>
    </div>
  );
}
