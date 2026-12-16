import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { EmAndamento } from "@/app/EmAndamento";
import { BuscaGlobal } from "@/app/BuscaGlobal";
import { BarraDeModulos } from "@/app/BarraDeModulos";
import { BotaoDoWhatsapp } from "@/app/BotaoDoWhatsapp";
import { Cenario } from "@/shared/ui/Cenario";
import { Mascote } from "@/shared/ui/Mascote";
import { SobreOApp } from "@/app/SobreOApp";
import { AvisoDeAtualizacao } from "@/app/AvisoDeAtualizacao";
import { useBarraExpandida } from "@/app/useBarraExpandida";
import { ehMac, useAtalho, useAtalhosDoUsuario } from "@/app/atalhos";
import { AtalhosDoUsuarioDialogo } from "@/app/AtalhosDoUsuarioDialogo";
import { ATALHOS_DE_MODULO, type IdDeAtalho } from "@/app/atalhos-catalogo";
import { moduloAtivo, modulosVisiveis, rotaDoModulo, rotaInicial, type Modulo } from "@/app/modulos";
import { useAbas } from "@/app/navegacao";
import { cn } from "@/shared/lib/utils";
import { SeletorDeEmpresa } from "@/app/SeletorDeEmpresa";
import { MenuDoUsuario } from "@/app/MenuDoUsuario";
import type { EstadoSessao } from "@comum/tipos";

/** Um atalho de módulo (Cmd/Ctrl + o número do módulo na barra lateral). Não desenha nada. */
function AtalhoDoModulo({ id, aoIr }: { id: IdDeAtalho; aoIr: () => void }) {
  useAtalho(id, aoIr);
  return null;
}

interface Props {
  estado: EstadoSessao;
  aoTrocarEmpresa: (empresaId: string) => void;
  aoSair: () => void;
  desenvolvimento: boolean;
  children: ReactNode;
}

export function Layout({ estado, aoTrocarEmpresa, aoSair, desenvolvimento, children }: Props) {
  const { abas, ativaId, ativar, abrir, fechar, irParaModulo: trocarModulo } = useAbas();
  const rota = abas.find((a) => a.id === ativaId)?.rota ?? rotaInicial(estado.administrador);
  const [buscaAberta, setBuscaAberta] = useState(false);
  const principal = useRef<HTMLElement>(null);
  // Estável entre renders: a busca recalcula as entradas (e refaz as linhas) quando esta lista muda de identidade.
  const modulos = useMemo(() => modulosVisiveis(desenvolvimento, estado.administrador), [desenvolvimento, estado.administrador]);
  const moduloAberto = modulos.find((m) => moduloAtivo(m, rota))?.id;
  const nomeDoUsuario = estado.usuarioNome || estado.usuarioLogin;
  const mac = ehMac();
  const barra = useBarraExpandida();
  const empresa = estado.empresas.find((e) => e.id === estado.empresaAtivaId);

  const [atalhosAbertos, setAtalhosAbertos] = useState(false);
  const { recarregar: carregarAtalhos } = useAtalhosDoUsuario() ?? {};
  // Os atalhos que a pessoa trocou vêm do servidor assim que ela entra.
  useEffect(() => carregarAtalhos?.(), [carregarAtalhos]);
  useAtalho("busca", () => setBuscaAberta(true));
  useAtalho("atalhos", () => setAtalhosAbertos(true));
  const posicao = abas.findIndex((a) => a.id === ativaId);
  const irParaAba = (passo: number) => abas.length > 1 && ativar(abas[(posicao + passo + abas.length) % abas.length]!.id);
  useAtalho("aba.proxima", () => irParaAba(1));
  useAtalho("aba.anterior", () => irParaAba(-1));
  // A primeira aba é a do módulo e não fecha: o atalho só vale nas abertas por cima dela.
  useAtalho("aba.fechar", () => void fechar(ativaId), { ativo: posicao > 0 });

  // A primeira aba é sempre a do módulo atual: trocar de módulo muda ela, e as outras abas ficam como estão.
  function irParaModulo(modulo: Modulo) {
    void trocarModulo(rotaDoModulo(modulo));
  }

  // Ao trocar de aba ou de tela, o foco vai para o conteúdo (teclado e leitores de tela).
  useEffect(() => principal.current?.focus(), [rota, ativaId]);

  return (
    <div className="relative isolate flex h-full">
      <Cenario modulo={rota === "whatsapp" ? "whatsapp" : moduloAberto} cor={moduloAberto === "inicio" && rota !== "whatsapp" ? (empresa?.cor ?? undefined) : undefined} />
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-padrao focus:bg-primaria focus:px-3 focus:py-2 focus:text-primaria-texto"
        onClick={(e) => {
          e.preventDefault();
          principal.current?.focus();
        }}
      >
        Pular para o conteúdo
      </a>

      {/* A largura da barra lateral: o topo a usa para pôr a pesquisa sobre a coluna do meio (global.css). */}
      <div className="janela-abrir vidro-janela flex min-h-0 min-w-0 flex-1 flex-col" style={{ "--barra": barra.expandida ? "220px" : "64px" } as CSSProperties}>
        {/* No macOS os botões da janela ficam aqui dentro, no começo do topo. A altura (60px) e o recuo casam com
            trafficLightPosition em main/index.ts. */}
        <header className="topo arrastavel vidro-faixa relative z-20 grid h-[60px] shrink-0 items-center gap-3 longe-dos-botoes">
          <div className={cn("flex min-w-0 items-center gap-2", mac ? "pl-[84px]" : "pl-4")}>
            {/* A coruja expande e recolhe a barra lateral. */}
            <button
              type="button"
              className="logo-pulo vidro flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border"
              aria-label={barra.expandida ? "Recolher barra lateral" : "Expandir barra lateral"}
              title={barra.expandida ? "Recolher barra lateral" : "Expandir barra lateral"}
              aria-expanded={barra.expandida}
              onClick={barra.alternar}
            >
              <Mascote estado="acordada" className="size-8" />
            </button>
            <div className="flex min-w-0 flex-col items-start leading-tight">
              <SobreOApp />
              {estado.administrador ? (
                <span className="truncate text-xs text-suave">Administração da plataforma</span>
              ) : (
                <SeletorDeEmpresa empresas={estado.empresas} ativaId={estado.empresaAtivaId} aoTrocar={aoTrocarEmpresa} />
              )}
            </div>
          </div>

          {modulos.slice(0, ATALHOS_DE_MODULO.length).map((m, i) => (
            <AtalhoDoModulo key={m.id} id={ATALHOS_DE_MODULO[i]!} aoIr={() => irParaModulo(m)} />
          ))}
          {atalhosAbertos && <AtalhosDoUsuarioDialogo aoFechar={() => setAtalhosAbertos(false)} />}
          <BuscaGlobal
            aberta={buscaAberta}
            aoAbrir={() => setBuscaAberta(true)}
            aoFechar={() => setBuscaAberta(false)}
            modulos={modulos}
            aoEscolher={(entrada) => (entrada.ehModulo ? void trocarModulo(entrada.rota) : void abrir(entrada.rota))}
          />

          <div className="flex items-center gap-2 justify-self-end">
            <EmAndamento abas={abas} ativaId={ativaId} ativar={ativar} fechar={fechar} />
            {!estado.administrador && <BotaoDoWhatsapp key={estado.empresaAtivaId} ativo={rota === "whatsapp"} aoAbrir={() => void abrir("whatsapp")} />}
            <MenuDoUsuario nome={nomeDoUsuario} login={estado.usuarioLogin} fotoUrl={estado.usuarioFotoUrl} aoSair={aoSair} aoAbrirAtalhos={() => setAtalhosAbertos(true)} />
          </div>
        </header>

        <div className="flex min-h-0 flex-1 border-t border-borda">
          <BarraDeModulos modulos={modulos} logoDaEmpresa={empresa?.logoUrl} rota={rota} aoEscolher={irParaModulo} expandida={barra.expandida} aoConfigurar={estado.administrador ? undefined : () => void abrir("empresa")} rodape={<AvisoDeAtualizacao recolhido={!barra.expandida} />} />
          <main id="conteudo" ref={principal} tabIndex={-1} className="min-h-0 min-w-0 flex-1 overflow-hidden outline-none">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
