import type { ReactNode } from "react";
import { useAtualizacao } from "@/app/useAtualizacao";
import { BarraDeProgresso } from "@/shared/ui/BarraDeProgresso";
import { Button } from "@/shared/ui/button";
import { IconeExportar, IconeRestaurar } from "@/shared/ui/icones";

/**
 * Atualização opcional, no lugar em que a tela a encaixa (embaixo dos campos do login e embaixo de Configurações). Sem
 * versão nova, ou se o download falhou (o app tenta de novo sozinho), não mostra nada. `recolhido`: só o ícone, para a
 * barra lateral estreita.
 */
export function AvisoDeAtualizacao({ recolhido = false }: { recolhido?: boolean }) {
  const estado = useAtualizacao();
  const instalar = () => void window.clezar.atualizacao.instalar();
  const baixar = () => void window.clezar.servidor.baixarNovaVersao();

  if (estado.status === "baixando") {
    const rotulo = `Baixando atualização, ${estado.progresso}%`;
    if (recolhido) {
      return (
        <div role="status" aria-label={rotulo} title={rotulo} className="grid size-10 place-items-center rounded-full" style={{ background: `conic-gradient(var(--primaria) ${estado.progresso}%, var(--campo) 0)` }}>
          <span className="grid size-8 place-items-center rounded-full bg-cartao text-suave">
            <IconeExportar className="size-4" />
          </span>
        </div>
      );
    }
    return (
      <Cartao>
        <span>Baixando atualização… {estado.progresso}%</span>
        <BarraDeProgresso valor={estado.progresso} rotulo="Download da atualização" />
      </Cartao>
    );
  }

  if (estado.status === "pronta") {
    if (recolhido) return <Icone rotulo="Reiniciar e atualizar" aoClicar={instalar} icone={<IconeRestaurar />} />;
    return (
      <Cartao>
        <span>Atualização pronta.</span>
        <Button tamanho="pequeno" onClick={instalar}>
          Reiniciar e atualizar
        </Button>
      </Cartao>
    );
  }

  if (estado.status === "manual") {
    if (recolhido) return <Icone rotulo="Baixar atualização" aoClicar={baixar} icone={<IconeExportar />} />;
    return (
      <Cartao>
        <span>Há uma atualização. Baixe, arraste o ClezarERP para Aplicativos e abra de novo.</span>
        <Button tamanho="pequeno" onClick={baixar}>
          Baixar
        </Button>
      </Cartao>
    );
  }

  return null;
}

function Cartao({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="flex w-full flex-col items-stretch gap-2 rounded-2xl border border-borda bg-cartao p-3 text-center text-xs text-texto">
      {children}
    </div>
  );
}

function Icone({ rotulo, icone, aoClicar }: { rotulo: string; icone: ReactNode; aoClicar: () => void }) {
  return (
    <button type="button" aria-label={rotulo} title={rotulo} className="relative grid size-10 cursor-pointer place-items-center rounded-full text-tinta hover:bg-realce" onClick={aoClicar}>
      {icone}
      <span aria-hidden="true" className="absolute right-1.5 top-1.5 size-2.5 rounded-full bg-marca" />
    </button>
  );
}
