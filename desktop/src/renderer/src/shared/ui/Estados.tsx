import type { ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import type { ErroDeTela } from "@/shared/lib/erros";

export function EstadoVazio({ titulo, descricao, acao }: { titulo: string; descricao?: string; acao?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <p className="font-medium">{titulo}</p>
      {descricao && <p className="max-w-sm text-sm text-suave">{descricao}</p>}
      {acao && <div className="mt-2">{acao}</div>}
    </div>
  );
}

export function EstadoErro({ erro, aoTentarNovamente, acao }: { erro: ErroDeTela; aoTentarNovamente?: () => void; acao?: ReactNode }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <p className="font-medium text-perigo">{erro.titulo}</p>
      {erro.detalhe && <p className="max-w-sm text-sm text-suave">{erro.detalhe}</p>}
      {erro.rastreio && <p className="font-mono text-xs text-suave">Código: {erro.rastreio}</p>}
      {acao && <div className="mt-2">{acao}</div>}
      {erro.repetivel && aoTentarNovamente && (
        <Button variante="contorno" className="mt-2" onClick={aoTentarNovamente}>
          Tentar novamente
        </Button>
      )}
    </div>
  );
}

/** Carregamento: esqueleto de linhas, anunciado como ocupado para leitores de tela. */
export function Carregando({ rotulo = "Carregando", linhas = 5 }: { rotulo?: string; linhas?: number }) {
  return (
    <div role="status" aria-busy="true" aria-label={rotulo} className="flex flex-col gap-2 p-4">
      {Array.from({ length: linhas }, (_, i) => (
        <div key={i} className="h-8 animate-pulse rounded-padrao bg-fundo-suave" />
      ))}
    </div>
  );
}
