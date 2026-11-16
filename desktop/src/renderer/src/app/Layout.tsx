import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { BarraDeAbas } from "@/app/BarraDeAbas";
import { BuscaGlobal } from "@/app/BuscaGlobal";
import { IconeSeta, IconeMenu } from "@/shared/ui/icones";
import { IconeDoModulo } from "@/app/iconesDeModulo";
import { Marca, Mascote } from "@/shared/ui/Mascote";
import { ToggleTema } from "@/app/ToggleTema";
import { ehMac, useAtalho } from "@/app/atalhos";
import { moduloAtivo, modulosVisiveis, rotaDoModulo, rotaInicial, type Modulo } from "@/app/modulos";
import { useAbas } from "@/app/navegacao";
import { cn } from "@/shared/lib/utils";
import { Avatar } from "@/app/Avatar";
import { MenuDoUsuario } from "@/app/MenuDoUsuario";
import type { EstadoSessao } from "@comum/tipos";

interface Props {
  estado: EstadoSessao;
  aoTrocarEmpresa: () => void;
  aoSair: () => void;
  desenvolvimento: boolean;
  children: ReactNode;
}

export function Layout({ estado, aoTrocarEmpresa, aoSair, desenvolvimento, children }: Props) {
  const { abas, ativaId, ativar, abrir, fechar, irParaModulo: trocarModulo } = useAbas();
  const rota = abas.find((a) => a.id === ativaId)?.rota ?? rotaInicial(estado.administrador);
  const [menuExpandido, setMenuExpandido] = useState(false);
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
  const empresa = estado.empresas.find((e) => e.id === estado.empresaAtivaId);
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
    <div className="flex h-full flex-col bg-moldura">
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

      <header data-busca={buscaMexendo ? "mexendo" : undefined} className={cn("arrastavel relative flex h-14 shrink-0 items-center gap-2 pr-3", mac ? "pl-24" : "pl-3")}>
        <button
          type="button"
          className="inline-flex size-9 items-center justify-center rounded-padrao text-suave hover:bg-realce hover:text-texto"
          aria-label="Mostrar ou ocultar os nomes do menu"
          aria-expanded={menuExpandido}
          onClick={() => setMenuExpandido((a) => !a)}
        >
          <IconeMenu />
        </button>
        <div className="flex items-center gap-2">
          <Mascote estado="acordada" className="size-8" />
          <Marca className="text-lg" />
        </div>

        <BuscaGlobal
          aberta={buscaAberta}
          aoAbrir={() => setBuscaAberta(true)}
          aoFechar={() => setBuscaAberta(false)}
          modulos={modulos}
          aoEscolher={(entrada) => (entrada.ehModulo ? void trocarModulo(entrada.rota) : void abrir(entrada.rota))}
        />

        <div className="ml-auto flex items-center gap-1">
          {estado.administrador ? (
            <span className="flex h-9 items-center px-2 text-sm font-medium text-suave">Administração da plataforma</span>
          ) : estado.empresas.length > 1 ? (
            <button
              type="button"
              className="flex h-9 items-center gap-2 rounded-padrao px-2 text-sm font-medium hover:bg-realce"
              aria-label={`Trocar empresa (atual: ${empresa?.nome ?? ""})`}
              title="Trocar de empresa"
              onClick={aoTrocarEmpresa}
            >
              <Avatar nome={empresa?.nome ?? ""} className="size-6 text-[0.65rem]" />
              <span className="max-w-48 truncate">{empresa?.nome}</span>
              <IconeSeta className="text-suave" />
            </button>
          ) : (
            <span className="flex h-9 items-center gap-2 px-2 text-sm font-medium" title="Empresa ativa">
              <Avatar nome={empresa?.nome ?? ""} className="size-6 text-[0.65rem]" />
              <span className="max-w-48 truncate">{empresa?.nome}</span>
            </span>
          )}
          <ToggleTema />
          <MenuDoUsuario nome={nomeDoUsuario} login={estado.usuarioLogin} aoSair={aoSair} />
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <nav aria-label="Módulos" // Recolhido ou expandido, só a largura muda (e os nomes aparecem ao lado): os ícones ficam exatamente onde estão.
        className={cn("flex shrink-0 flex-col justify-center py-1 transition-[width] duration-200 ease-out", menuExpandido ? "w-56" : "w-16")}>
          <ul className="flex flex-col gap-1">
            {modulos.map((modulo) => {
              const ativo = moduloAtivo(modulo, rota);
              return (
                <li key={modulo.id} data-modulo={modulo.id} className="pr-2">
                  <Button
                    variante="fantasma"
                    // Hover e ativo têm a mesma cara: uma faixa que parte da borda esquerda, na cor do módulo, com o ícone
                    // na mesma cor. Como são iguais, o fade de entrada nunca briga com o estado ativo.
                    className={cn(
                      // Mesma altura e mesmo recuo à esquerda nos dois modos (18 px centra o ícone de 20 px em 56 px).
                      "h-11 w-full justify-start gap-3 overflow-hidden whitespace-nowrap rounded-l-none rounded-r-full pl-4.5 pr-3 transition-[background-color,color] duration-200 ease-out",
                      "hover:bg-[color-mix(in_oklab,var(--modulo,var(--primaria))_16%,transparent)] hover:text-tinta hover:[&>span:first-child]:text-[var(--modulo-icone)]",
                      ativo ? "bg-[color-mix(in_oklab,var(--modulo,var(--primaria))_16%,transparent)] text-tinta [&>span:first-child]:text-[var(--modulo-icone)]" : "text-suave",
                    )}
                    aria-label={modulo.rotulo}
                    title={menuExpandido ? undefined : modulo.rotulo}
                    aria-current={ativo ? "page" : undefined}
                    motivoDesabilitado={modulo.disponivel ? undefined : "Este módulo ainda não foi desenvolvido."}
                    onClick={() => irParaModulo(modulo)}
                  >
                    <span className="inline-flex shrink-0">
                      <IconeDoModulo id={modulo.id} />
                    </span>
                    {/* Os nomes ficam sempre no lugar; recolhido, só ficam invisíveis (a largura do menu os recorta). */}
                    <span aria-hidden={!menuExpandido} className={cn("flex-1 truncate text-left transition-opacity duration-200", menuExpandido ? "opacity-100" : "opacity-0")}>
                      {modulo.rotulo}
                    </span>
                  </Button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-tl-2xl border border-b-0 border-r-0 border-borda bg-fundo">
          <BarraDeAbas abas={abas} ativaId={ativaId} ativar={ativar} fechar={fechar} />
          <main id="conteudo" ref={principal} tabIndex={-1} className="min-h-0 min-w-0 flex-1 outline-none">
            {children}
          </main>
        </div>
      </div>

    </div>
  );
}
