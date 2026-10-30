import { memo, useEffect, useState } from "react";
import { AvisoDeAtualizacao } from "@/components/AvisoDeAtualizacao";
import { ConfirmacaoProvider } from "@/components/Confirmacao";
import { Layout } from "@/components/Layout";
import { ToastProvider } from "@/components/Toasts";
import { AtalhosProvider } from "@/lib/atalhos";
import { moduloDaRota } from "@/lib/modulos";
import { HubDoModulo } from "@/telas/Hub";
import { NavegacaoProvider, PainelDaAba, useAbas } from "@/lib/navegacao";
import { ClientesRotas } from "@/clientes/ClientesRotas";
import { ehRotaDeClientes } from "@/clientes/raiz";
import { FornecedoresRotas } from "@/fornecedores/FornecedoresRotas";
import { ehRotaDeFornecedores } from "@/fornecedores/raiz";
import { RevendedoresRotas } from "@/revendedores/RevendedoresRotas";
import { ehRotaDeRevendedores } from "@/revendedores/raiz";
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
    tela = <ConfigurarServidor servidorAtual={estado.servidor} aoVoltar={estado.servidor ? () => setEditandoServidor(false) : undefined} />;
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
  const { abas, ativaId } = useAbas();

  return (
    <Layout estado={estado} aoTrocarEmpresa={aoTrocarEmpresa} aoSair={() => void window.clezar.sessao.sair()} desenvolvimento={DESENVOLVIMENTO}>
      {/* Todas as abas ficam montadas (escondidas as inativas): trocar de aba não perde filtros nem formulários. */}
      {abas.map((aba) => (
        <PainelDaAba key={aba.id} abaId={aba.id}>
          <div hidden={aba.id !== ativaId} data-modulo={moduloDaRota(aba.rota)?.id} className="h-full overflow-auto bg-fundo">
            <Conteudo rota={aba.rota} estado={estado} />
          </div>
        </PainelDaAba>
      ))}
    </Layout>
  );
}

const Conteudo = memo(function Conteudo({ rota, estado }: { rota: string; estado: EstadoSessao }) {
  const modulo = moduloDaRota(rota);
  if (ehRotaDeClientes(rota)) return <ClientesRotas />;
  if (ehRotaDeRevendedores(rota)) return <RevendedoresRotas />;
  if (ehRotaDeFornecedores(rota)) return <FornecedoresRotas />;
  if (modulo?.id === rota && modulo.frentes) return <HubDoModulo key={modulo.id} modulo={modulo} />;
  return (
    <div className="p-6">
      {rota === "inicio" && <Inicio estado={estado} />}
      {rota === "exemplo" && DESENVOLVIMENTO && <ExemploPadroes />}
      {rota !== "inicio" && rota !== "exemplo" && <ModuloEmBreve nome={modulo?.rotulo ?? rota} />}
    </div>
  );
});
