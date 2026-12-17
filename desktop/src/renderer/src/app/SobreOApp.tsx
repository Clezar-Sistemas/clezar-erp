import { useEffect, useState } from "react";
import { useAtualizacao } from "@/app/useAtualizacao";
import type { EstadoAtualizacao } from "@comum/tipos";

/** Versão do app e situação da atualização: aparece no menu do usuário, o único lugar da tela em que a versão é mostrada. */
export function SobreOApp() {
  const [versao, setVersao] = useState("");
  const atualizacao = useAtualizacao();

  useEffect(() => {
    void window.clezar.app.versao().then(setVersao);
  }, []);

  const situacao = descrever(atualizacao);
  return (
    <div className="text-sm text-suave">
      <p>Versão {versao}</p>
      {situacao && <p className="mt-1">{situacao}</p>}
    </div>
  );
}

function descrever(estado: EstadoAtualizacao): string | null {
  if (estado.status === "baixando") return `Baixando atualização… ${estado.progresso}%`;
  if (estado.status === "pronta") return "Atualização pronta para instalar.";
  if (estado.status === "manual") return "Há uma atualização disponível.";
  return null;
}
