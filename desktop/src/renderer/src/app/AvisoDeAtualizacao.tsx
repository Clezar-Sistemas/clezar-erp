import { useEffect, useState } from "react";
import { Button } from "@/shared/ui/button";
import { IconeFechar } from "@/shared/ui/icones";
import type { EstadoAtualizacao } from "@comum/tipos";

/** Cartão flutuante, fora do fluxo: uma faixa no topo empurraria o cabeçalho para baixo dos botões da janela no macOS. */
export function AvisoDeAtualizacao() {
  const [estado, setEstado] = useState<EstadoAtualizacao>({ status: "nenhuma" });
  const [dispensado, setDispensado] = useState<EstadoAtualizacao["status"] | null>(null);

  useEffect(() => {
    void window.clezar.atualizacao.estado().then(setEstado);
    return window.clezar.atualizacao.aoMudar(setEstado);
  }, []);

  // Fechar vale para a situação atual: quando a versão fica pronta para instalar, o aviso volta.
  if (estado.status === "nenhuma" || estado.status === dispensado) return null;

  return (
    <div
      role="status"
      className="nao-arrastavel fixed bottom-20 left-1/2 z-50 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-xl border border-borda bg-cartao py-2 pl-4 pr-2 text-sm text-texto shadow-lg"
    >
      {estado.status === "baixando" && <span>Baixando a versão {estado.versao}...</span>}
      {estado.status === "pronta" && (
        <>
          <span>Versão {estado.versao} pronta.</span>
          <Button tamanho="pequeno" onClick={() => void window.clezar.atualizacao.instalar()}>
            Reiniciar e atualizar
          </Button>
        </>
      )}
      {estado.status === "manual" && (
        <>
          <span>Há uma nova versão ({estado.versao}). Baixe, arraste o ClezarERP para Aplicativos e abra de novo.</span>
          <Button tamanho="pequeno" onClick={() => void window.clezar.servidor.baixarNovaVersao()}>
            Baixar
          </Button>
        </>
      )}
      {/* Pronta não fecha: o botão de reiniciar é a saída da tela de atualização obrigatória. */}
      {estado.status !== "pronta" && (
        <button type="button" aria-label="Fechar aviso" className="cursor-pointer rounded-md p-1 text-suave hover:text-texto" onClick={() => setDispensado(estado.status)}>
          <IconeFechar className="size-4" />
        </button>
      )}
    </div>
  );
}
