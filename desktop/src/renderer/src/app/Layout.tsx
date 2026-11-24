import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { EmAndamento } from "@/app/EmAndamento";
import { VoltarDaAba } from "@/app/VoltarDaAba";
import { BuscaGlobal } from "@/app/BuscaGlobal";
import { IconeDoModulo } from "@/app/iconesDeModulo";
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

      {/* O menu é a barra do topo: a logo, os módulos (o nome aparece só no que está aberto) e, à direita, a busca, as telas em
          andamento, a empresa, o tema e a conta. No macOS os botões da janela ficam à esquerda, antes da logo. */}
      <header className={cn("arrastavel relative flex h-14 shrink-0 items-center gap-1 pr-3", mac ? "pl-24" : "pl-3")}>
        <div className="logo-pulo mr-2 flex h-10 shrink-0 items-center gap-2 pl-1 pr-3">
          <Mascote estado="acordada" className="size-8 shrink-0" />
          <Marca className="whitespace-nowrap text-lg" />
        </div>

        <nav aria-label="Módulos" className="min-w-0 flex-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <ul className="flex w-max items-center gap-1">
            {modulos.map((modulo) => {
              const ativo = moduloAtivo(modulo, rota);
              // O nome aparece só no módulo em que a pessoa está; nos outros recolhe e fica o ícone (o nome vai na dica).
              const comNome = ativo;
              return (
                <li key={modulo.id} data-modulo={modulo.id}>
                  <Button
                    variante="fantasma"
                    // Hover e ativo têm a mesma cara: uma pílula na cor do módulo, com o ícone na mesma cor.
                    className={cn(
                      "h-10 gap-0 overflow-hidden whitespace-nowrap rounded-full px-2.5 transition-[background-color,color] duration-200 ease-out",
                      "hover:bg-[color-mix(in_oklab,var(--modulo,var(--primaria))_16%,transparent)] hover:text-tinta hover:[&>span:first-child]:text-[var(--modulo-icone)]",
                      ativo ? "bg-[color-mix(in_oklab,var(--modulo,var(--primaria))_16%,transparent)] text-tinta [&>span:first-child]:text-[var(--modulo-icone)]" : "text-suave",
                    )}
                    aria-label={modulo.rotulo}
                    title={comNome ? undefined : modulo.rotulo}
                    aria-current={ativo ? "page" : undefined}
                    motivoDesabilitado={modulo.disponivel ? undefined : "Este módulo ainda não foi desenvolvido."}
                    onClick={() => irParaModulo(modulo)}
                  >
                    <span className="inline-flex shrink-0">
                      <IconeDoModulo id={modulo.id} />
                    </span>
                    {/* Os nomes ficam sempre no lugar; recolhido, só ficam sem largura e invisíveis.
                        A largura anima de 0fr a 1fr (até a largura real do texto): com max-width fixo, nomes curtos
                        terminavam antes dos longos e a troca de módulo ficava dessincronizada. */}
                    <span
                      className={cn(
                        "grid transition-[grid-template-columns,opacity,margin] duration-300 ease-in-out motion-reduce:transition-none",
                        comNome ? "ml-2 grid-cols-[1fr] opacity-100" : "ml-0 grid-cols-[0fr] opacity-0",
                      )}
                    >
                      <span aria-hidden={!comNome} className="min-w-0 overflow-hidden whitespace-nowrap text-left">{modulo.rotulo}</span>
                    </span>
                  </Button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="flex shrink-0 items-center gap-1 pl-2">
          <EmAndamento abas={abas} ativaId={ativaId} ativar={ativar} fechar={fechar} expandido />
          <BuscaGlobal
            aberta={buscaAberta}
            aoAbrir={() => setBuscaAberta(true)}
            aoFechar={() => setBuscaAberta(false)}
            modulos={modulos}
            aoEscolher={(entrada) => (entrada.ehModulo ? void trocarModulo(entrada.rota) : void abrir(entrada.rota))}
          />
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

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-t-2xl border-t border-borda bg-fundo">
        <VoltarDaAba abas={abas} ativaId={ativaId} comBotao={comBotaoDeVoltar} fechar={fechar} />
        <main id="conteudo" ref={principal} tabIndex={-1} className="min-h-0 min-w-0 flex-1 outline-none">
          {children}
        </main>
      </div>
    </div>
  );
}
