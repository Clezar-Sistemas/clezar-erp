import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { IconeDireita, IconeDocumento, IconeEsquerda, IconeFechar, IconeSalvar } from "@/shared/ui/icones";
import { BlocoLateral, PainelLateral, colunasComPainel } from "@/shared/ui/PainelLateral";
import { cn } from "@/shared/lib/utils";
import { useBloqueioDeNavegacao } from "@/app/navegacao";
import { VoltarDoDesvio } from "@/shared/ui/VoltarDoDesvio";

export interface Passo {
  id: string;
  rotulo: string;
  /** No lugar do número, dentro da bolinha do passo. */
  icone?: ReactNode;
  conteudo: ReactNode;
}

interface Props {
  /** Nome da tela, para leitores de tela ("Nova venda"). */
  titulo: string;
  passos: Passo[];
  /** A coluna da direita, sempre à vista: totais e pagamentos. */
  lateral: ReactNode;
  rotuloDoRegistrar: string;
  rotuloRegistrando: string;
  /** Por que registrar ainda não pode; vazio quando pode. */
  motivoDeNaoRegistrar?: string;
  salvando: boolean;
  /** Há algo digitado: sair da tela passa a pedir confirmação. */
  alterado: boolean;
  aoRegistrar: () => void;
  aoCancelar?: () => void;
}

/**
 * O esqueleto das telas de lançamento (venda, ficha, encomenda): passos numerados no alto (Principal, Pagamento, Resumo), o
 * passo atual à esquerda, o resumo sempre à direita e as ações no rodapé (Cancelar, Voltar, Avançar e Registrar). Todos os passos
 * ficam montados, só escondidos: o que foi digitado e o foco da busca não se perdem ao trocar de passo.
 */
export function TelaEmPassos({ titulo, passos, lateral, rotuloDoRegistrar, rotuloRegistrando, motivoDeNaoRegistrar, salvando, alterado, aoRegistrar, aoCancelar }: Props) {
  const [atual, setAtual] = useState(0);
  const [lateralRecolhida, setLateralRecolhida] = useState(false);
  const ultimo = atual === passos.length - 1;
  useBloqueioDeNavegacao(alterado);

  function aoEnviar(e: FormEvent) {
    e.preventDefault();
    aoRegistrar();
  }

  return (
    <form className="flex min-h-full flex-col bg-fundo-suave" noValidate aria-label={titulo} aria-busy={salvando} onSubmit={aoEnviar}>
      <div className="superficie-de-trabalho sticky top-0 z-10 border-b border-borda bg-cartao">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-x-3 px-6 py-2.5">
          <div className="flex items-center">
            <VoltarDoDesvio />
          </div>
          <nav aria-label="Passos" className="flex min-w-0 gap-1 overflow-x-auto">
            {passos.map((p, i) => (
              <button
                key={p.id}
                type="button"
                aria-current={i === atual ? "step" : undefined}
                className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full px-3 py-1.5 text-sm transition-colors text-suave transition-colors hover:text-texto aria-current:bg-[color-mix(in_oklab,var(--primaria)_8%,transparent)] aria-current:font-medium aria-current:text-tinta"
                onClick={() => setAtual(i)}
              >
                <span aria-hidden="true" className={cn("inline-flex size-6 items-center justify-center rounded-full border border-borda text-xs transition-colors [&_svg]:size-3.5", i === atual && "border-transparent bg-primaria text-primaria-texto")}>
                  {p.icone ?? i + 1}
                </span>
                {p.rotulo}
              </button>
            ))}
          </nav>
          <div className="flex items-center justify-end">
            {alterado && (
              <span className="flex items-center gap-1.5 text-xs text-alerta" aria-live="polite">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-alerta" />
                Não salvo
              </span>
            )}
          </div>
        </div>
      </div>

      <div className={cn("flex-1", colunasComPainel(lateralRecolhida))}>
        <div className="min-w-0 px-6 py-6">
          {passos.map((p, i) => (
            <section key={p.id} hidden={i !== atual} aria-label={p.rotulo} className="passo-de-lancamento flex w-full flex-col gap-6">
              {p.conteudo}
            </section>
          ))}
        </div>
        <PainelLateral titulo="Resumo" cabecalho="Resumo e pagamento" icone={<IconeDocumento />} recolhida={lateralRecolhida} aoAlternar={() => setLateralRecolhida((r) => !r)}>
          {/* Cada bloco do resumo vira um cartão, como um bilhete: o total em destaque e os pagamentos embaixo. */}
          <div className="flex flex-col gap-3 [&_section]:rounded-2xl [&_section]:border [&_section]:border-borda [&_section]:bg-fundo-suave [&_section]:p-3.5">{lateral}</div>
        </PainelLateral>
      </div>

      <div data-rodape-do-formulario="" className="superficie-de-trabalho sticky bottom-0 z-10 border-t border-borda bg-cartao">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-center gap-3 px-6 py-3">
          {aoCancelar && (
            <Button type="button" variante="fantasma" className="h-11 gap-2 rounded-full px-5 [&_svg]:size-4" onClick={aoCancelar}>
              <IconeFechar />
              Cancelar
            </Button>
          )}
          <Button type="button" variante="contorno" className="h-11 gap-2 rounded-full px-5 [&_svg]:size-4" motivoDesabilitado={atual === 0 ? "Este é o primeiro passo." : undefined} lado="acima" onClick={() => setAtual((a) => Math.max(a - 1, 0))}>
            <IconeEsquerda />
            Voltar
          </Button>
          <Button type="button" variante="contorno" className="h-11 gap-2 rounded-full px-5 [&_svg]:size-4" motivoDesabilitado={ultimo ? "Este é o último passo." : undefined} lado="acima" onClick={() => setAtual((a) => Math.min(a + 1, passos.length - 1))}>
            Avançar
            <IconeDireita />
          </Button>
          <Button type="submit" className="h-11 gap-2 rounded-full px-6 [&_svg]:size-4" lado="acima" motivoDesabilitado={salvando ? rotuloRegistrando : motivoDeNaoRegistrar}>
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
    <div className={cn("flex items-baseline justify-between gap-3 text-sm", forte && "mt-1 border-t border-borda pt-3 text-base font-semibold [&_dd]:text-2xl")}>
      <dt className={forte ? undefined : "text-suave"}>{rotulo}</dt>
      <dd className="tabular-nums">{valor}</dd>
    </div>
  );
}

/** O passo "Resumo": dados e itens para conferir antes de registrar. */
export function Conferencia({ dados, itens }: { dados: { rotulo: string; valor: ReactNode }[]; itens: { chave: string; descricao: ReactNode; quantidade: number; total: string }[] }) {
  return (
    <>
      <dl className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
        {dados.map((d) => (
          <div key={d.rotulo}>
            <dt className="text-xs text-suave">{d.rotulo}</dt>
            <dd className="text-sm font-medium">{d.valor}</dd>
          </div>
        ))}
      </dl>
      {itens.length === 0 ? (
        <p className="rounded-padrao border border-dashed border-borda px-3 py-6 text-center text-sm text-suave">Nenhum item ainda.</p>
      ) : (
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">Itens para conferir</caption>
          <thead className="text-left text-xs text-suave">
            <tr>
              <th scope="col" className="py-1.5 font-normal">Item</th>
              <th scope="col" className="w-20 py-1.5 text-right font-normal">Qtd.</th>
              <th scope="col" className="w-32 py-1.5 text-right font-normal">Total</th>
            </tr>
          </thead>
          <tbody>
            {itens.map((i) => (
              <tr key={i.chave} className="border-t border-borda">
                <td className="py-1.5">{i.descricao}</td>
                <td className="py-1.5 text-right tabular-nums">{i.quantidade}</td>
                <td className="py-1.5 text-right tabular-nums">{i.total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
