import { useEffect, useState } from "react";
import { AvisoDeAtualizacao } from "@/components/AvisoDeAtualizacao";
import { ConfirmacaoProvider } from "@/components/Confirmacao";
import { Layout } from "@/components/Layout";
import { ToastProvider } from "@/components/Toasts";
import { AtalhosProvider } from "@/lib/atalhos";
import { MODULOS } from "@/lib/modulos";
import { NavegacaoProvider, useNavegacao } from "@/lib/navegacao";
import { ClientesRotas } from "@/clientes/ClientesRotas";
import { ExemploPadroes } from "@/telas/ExemploPadroes";
import { ConfigurarServidor, Inicio, Login, ModuloEmBreve, SelecionarEmpresa, TrocarSenha } from "@/telas/Telas";
import type { EstadoSessao } from "@shared/tipos";

const DESENVOLVIMENTO = import.meta.env.DEV;

export function App() {
  return (
    <ToastProvider>
      <ConfirmacaoProvider>
        <AtalhosProvider>
          <Sessao />
        </AtalhosProvider>
      </ConfirmacaoProvider>
    </ToastProvider>
  );
}

function Sessao() {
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
    tela = (
      // A navegação recomeça no Início a cada troca de empresa ou de usuário.
      <NavegacaoProvider key={`${estado.usuarioLogin}:${estado.empresaAtivaId}`} inicial="inicio">
        <AreaLogada estado={estado} aoTrocarEmpresa={() => setEscolhendoEmpresa(true)} />
      </NavegacaoProvider>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <AvisoDeAtualizacao />
      <div className="min-h-0 flex-1">{tela}</div>
    </div>
  );
}

function AreaLogada({ estado, aoTrocarEmpresa }: { estado: EstadoSessao; aoTrocarEmpresa: () => void }) {
  const { rota } = useNavegacao();
  const modulo = MODULOS.find((m) => rota === m.id || rota.startsWith(`${m.id}/`));

  return (
    <Layout estado={estado} aoTrocarEmpresa={aoTrocarEmpresa} aoSair={() => void window.clezar.sessao.sair()} desenvolvimento={DESENVOLVIMENTO}>
      {rota === "inicio" && <Inicio estado={estado} />}
      {rota === "exemplo" && DESENVOLVIMENTO && <ExemploPadroes />}
      {rota.startsWith("cadastros/clientes") && <ClientesRotas />}
      {rota !== "inicio" && rota !== "exemplo" && !rota.startsWith("cadastros/clientes") && <ModuloEmBreve nome={modulo?.rotulo ?? rota} />}
    </Layout>
  );
}
