import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { EstadoAtualizacao } from "@shared/tipos";

export function AvisoDeAtualizacao() {
  const [estado, setEstado] = useState<EstadoAtualizacao>({ status: "nenhuma" });

  useEffect(() => {
    void window.clezar.atualizacao.estado().then(setEstado);
    return window.clezar.atualizacao.aoMudar(setEstado);
  }, []);

  if (estado.status === "nenhuma") return null;

  return (
    <div role="status" className="flex items-center justify-center gap-3 bg-primaria px-4 py-2 text-sm text-primaria-texto">
      {estado.status === "baixando" && <span>Baixando a versão {estado.versao}...</span>}
      {estado.status === "pronta" && (
        <>
          <span>Versão {estado.versao} pronta.</span>
          <Button variante="contorno" tamanho="pequeno" className="text-texto" onClick={() => void window.clezar.atualizacao.instalar()}>
            Reiniciar e atualizar
          </Button>
        </>
      )}
      {estado.status === "manual" && <span>Há uma nova versão ({estado.versao}). Peça o novo instalador ao administrador.</span>}
    </div>
  );
}
