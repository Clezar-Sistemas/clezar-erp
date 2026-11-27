import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { EmAndamento } from "@/app/EmAndamento";
import { VoltarDaAba } from "@/app/VoltarDaAba";
import { BuscaGlobal } from "@/app/BuscaGlobal";
import { IconeDoModulo } from "@/app/iconesDeModulo";
import { BotaoDoWhatsapp } from "@/app/BotaoDoWhatsapp";
import { IconeEngrenagem } from "@/shared/ui/icones";
import { Marca, Mascote } from "@/shared/ui/Mascote";
import { ehMac, useAtalho } from "@/app/atalhos";
import { moduloAtivo, modulosVisiveis, rotaDoModulo, rotaInicial, type Modulo } from "@/app/modulos";
import { useAbas } from "@/app/navegacao";
import { cn } from "@/shared/lib/utils";
import { SeletorDeEmpresa } from "@/app/SeletorDeEmpresa";
import { MenuDoUsuario } from "@/app/MenuDoUsuario";
import type { EstadoSessao } from "@comum/tipos";

interface Props {
  estado: EstadoSessao;
  aoTrocarEmpresa: (empresaId: string) => void;
  aoSair: () => void;
  desenvolvimento: boolean;
  children: ReactNode;
}

export function Layout({ estado, aoTrocarEmpresa, aoSair, desenvolvimento, children }: Props) {
  const { abas, ativaId, ativar, abrir, fechar, irParaModulo: trocarModulo, comBotaoDeVoltar } = useAbas();
  const rota = abas.find((a) => a.id === ativaId)?.rota ?? rotaInicial(estado.administrador);
  const [buscaAberta, setBuscaAberta] = useState(false);
  // A coruja do topo tem animações infinitas dentro do SVG (rodam na thread principal, repintando a barra o tempo todo). Enquanto a
  // busca abre ou fecha, elas pausam: a pílula anima a largura na mesma barra e as duas competiam por quadros.
  const [buscaMexendo, setBuscaMexendo] = useState(false);
  useEffect(() => {
    if (buscaAberta) {
      setBuscaMexendo(true);
      return;
    }
    const fim = setTimeout(() => setBuscaMexendo(false), 600);
    return () => clearTimeout(fim);
  }, [buscaAberta]);
  const principal = useRef<HTMLElement>(null);
  // Estável entre renders: a busca recalcula as entradas (e refaz as linhas) quando esta lista muda de identidade.
  const modulos = useMemo(() => modulosVisiveis(desenvolvimento, estado.administrador), [desenvolvimento, estado.administrador]);
  const nomeDoUsuario = estado.usuarioNome || estado.usuarioLogin;
  const mac = ehMac();

  // O único atalho de teclado do app, por enquanto: a busca.
  useAtalho({ teclas: "mod+k", descricao: "Pesquisar módulos e operações", acao: () => setBuscaAberta(true), emCampos: true });

  // A primeira aba é sempre a do módulo atual: trocar de módulo muda ela, e as outras abas ficam como estão.
  function irParaModulo(modulo: Modulo) {
    void trocarModulo(rotaDoModulo(modulo));
  }

  // Ao trocar de aba ou de tela, o foco vai para o conteúdo (teclado e leitores de tela).
  useEffect(() => principal.current?.focus(), [rota, ativaId]);

  return (
    <div data-busca={buscaMexendo ? "mexendo" : undefined} className="flex h-full flex-col bg-moldura">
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

      {/* O menu é a barra do topo, em três colunas: a logo; no meio, os módulos (só ícones; o nome vai na dica) seguidos da busca; e,
          à direita, as telas em andamento, a empresa, o tema e a conta. As laterais dividem a sobra por igual, o que mantém o meio
          centralizado; faltando largura, é o menu que encolhe e rola. No macOS os botões da janela ficam à esquerda, antes da
          logo; o espaço deles é da coluna da logo, e não do topo todo, para o meio do menu ser o meio da janela. */}
      <header className="arrastavel relative grid h-14 shrink-0 grid-cols-[minmax(0,1fr)_minmax(0,auto)_minmax(0,1fr)] items-center px-3">
        <div className={cn("logo-pulo flex h-10 items-center gap-2 justify-self-start pr-3", mac ? "pl-[84px]" : "pl-1")}>
          <Mascote estado="acordada" className="size-8 shrink-0" />
          <Marca className="hidden whitespace-nowrap text-lg xl:inline" />
        </div>

        <div className="flex min-w-0 items-center">
        {/* Com a busca aberta, o menu some junto com o crescer da pílula, que fica no lugar dele (sem o traço vazar por baixo). */}
        <nav
          aria-label="Módulos"
          className={cn(
            "min-w-0 overflow-x-auto transition-opacity duration-300 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
            buscaAberta && "pointer-events-none opacity-0",
          )}
        >
          <ul className="flex w-max items-center">
            {modulos.map((modulo) => {
              const ativo = moduloAtivo(modulo, rota);
              return (
                <li key={modulo.id} data-modulo={modulo.id}>
                  <Button
                    variante="fantasma"
                    // A área de clique tem a altura da barra; o realce do mouse é o retângulo de dentro, e o módulo aberto leva o
                    // traço embaixo, na cor dele.
                    className={cn(
                      "group relative h-14 rounded-none px-px hover:bg-transparent",
                      "after:absolute after:inset-x-1 after:bottom-0 after:h-[3px] after:rounded-t-full after:transition-colors",
                      ativo ? "after:bg-[var(--modulo-icone,var(--primaria))]" : "after:bg-transparent",
                    )}
                    aria-label={modulo.rotulo}
                    title={modulo.rotulo}
                    aria-current={ativo ? "page" : undefined}
                    motivoDesabilitado={modulo.disponivel ? undefined : "Este módulo ainda não foi desenvolvido."}
                    onClick={() => irParaModulo(modulo)}
                  >
                    <span
                      className={cn(
                        "inline-flex size-10 items-center justify-center rounded-lg transition-colors duration-200 ease-out xl:w-14 [&_svg]:size-6",
                        "group-hover:bg-[color-mix(in_oklab,var(--modulo,var(--primaria))_16%,transparent)] group-hover:text-[var(--modulo-icone,var(--primaria))]",
                        ativo ? "text-[var(--modulo-icone,var(--primaria))]" : "text-suave",
                      )}
                    >
                      <IconeDoModulo id={modulo.id} />
                    </span>
                  </Button>
                </li>
              );
            })}
          </ul>
        </nav>
          <BuscaGlobal
            aberta={buscaAberta}
            aoAbrir={() => setBuscaAberta(true)}
            aoFechar={() => setBuscaAberta(false)}
            modulos={modulos}
            aoEscolher={(entrada) => (entrada.ehModulo ? void trocarModulo(entrada.rota) : void abrir(entrada.rota))}
          />
        </div>

        <div className="flex max-w-full min-w-0 items-center gap-1 justify-self-end pl-2 [&>*]:shrink-0 [&>.seletor-de-empresa]:shrink">
          <EmAndamento abas={abas} ativaId={ativaId} ativar={ativar} fechar={fechar} />
          {!estado.administrador && <BotaoDoWhatsapp key={estado.empresaAtivaId} ativo={rota === "whatsapp"} aoAbrir={() => void abrir("whatsapp")} />}
          {!estado.administrador && (
            <button
              type="button"
              className="inline-flex size-9 items-center justify-center rounded-full text-suave hover:bg-realce hover:text-texto"
              aria-label="Configurações da empresa"
              title="Configurações da empresa"
              onClick={() => void abrir("empresa")}
            >
              <IconeEngrenagem />
            </button>
          )}
          {estado.administrador ? (
            <span className="flex h-9 items-center px-2 text-sm font-medium text-suave">Administração da plataforma</span>
          ) : (
            <SeletorDeEmpresa empresas={estado.empresas} ativaId={estado.empresaAtivaId} aoTrocar={aoTrocarEmpresa} />
          )}
          <MenuDoUsuario nome={nomeDoUsuario} login={estado.usuarioLogin} aoSair={aoSair} />
        </div>
      </header>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-t-2xl border-t border-borda bg-fundo-suave">
        <VoltarDaAba abas={abas} ativaId={ativaId} comBotao={comBotaoDeVoltar} fechar={fechar} />
        <main id="conteudo" ref={principal} tabIndex={-1} className="min-h-0 min-w-0 flex-1 outline-none">
          {children}
        </main>
      </div>
    </div>
  );
}
