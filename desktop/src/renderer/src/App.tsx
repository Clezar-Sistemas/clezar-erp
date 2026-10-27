import { useEffect, useState } from "react";
import { AvisoDeAtualizacao } from "@/components/AvisoDeAtualizacao";
import { ConfigurarServidor, Inicio, Login, SelecionarEmpresa, TrocarSenha } from "@/telas/Telas";
import type { EstadoSessao } from "@shared/tipos";

export function App() {
  const [estado, setEstado] = useState<EstadoSessao | null>(null);
  const [editandoServidor, setEditandoServidor] = useState(false);
  const [escolhendoEmpresa, setEscolhendoEmpresa] = useState(false);

  useEffect(() => {
    void window.clezar.sessao.estado().then(setEstado);
    return window.clezar.sessao.aoMudar((novo) => {
      setEstado(novo);
      setEditandoServidor(false);
      setEscolhendoEmpresa(false);
    });
  }, []);

  if (!estado) return null;

  let tela;
  if (!estado.servidor || editandoServidor) {
    tela = <ConfigurarServidor servidorAtual={estado.servidor} />;
  } else if (!estado.autenticado) {
    tela = <Login servidor={estado.servidor} aoTrocarServidor={() => setEditandoServidor(true)} />;
  } else if (estado.deveTrocarSenha) {
    tela = <TrocarSenha />;
  } else if (!estado.empresaAtivaId || escolhendoEmpresa) {
    tela = <SelecionarEmpresa estado={estado} />;
  } else {
    tela = <Inicio estado={estado} aoTrocarEmpresa={() => setEscolhendoEmpresa(true)} />;
  }

  return (
    <div className="flex h-full flex-col">
      <AvisoDeAtualizacao />
      <div className="min-h-0 flex-1">{tela}</div>
    </div>
  );
}
