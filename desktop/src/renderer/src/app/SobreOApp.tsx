import { useEffect, useState } from "react";
import { useAtualizacao } from "@/app/useAtualizacao";
import { Marca } from "@/shared/ui/Mascote";
import { Popover } from "@/shared/ui/Popover";
import type { EstadoAtualizacao } from "@comum/tipos";

/** O nome do app no topo: clicar mostra o "Sobre", o único lugar da tela em que a versão aparece. */
export function SobreOApp() {
  const [aberto, setAberto] = useState(false);
  return (
    <div className="nao-arrastavel">
      <Popover
        aberto={aberto}
        aoFechar={() => setAberto(false)}
        titulo="Sobre o ClezarERP"
        alinhar="esquerda"
        gatilho={
          <button type="button" aria-label="Sobre o ClezarERP" aria-expanded={aberto} className="-mx-1 block cursor-pointer rounded-md px-1 hover:bg-realce" onClick={() => setAberto((a) => !a)}>
            <Marca className="whitespace-nowrap text-base" />
          </button>
        }
      >
        <Detalhes />
      </Popover>
    </div>
  );
}

function Detalhes() {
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
