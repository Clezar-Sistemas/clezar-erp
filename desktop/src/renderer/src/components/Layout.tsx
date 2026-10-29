import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialogo } from "@/components/Dialogo";
import { IconeFechar, IconeSeta, IconeMenu } from "@/components/icones";
import { IconeDoModulo } from "@/components/iconesDeModulo";
import { Marca, Mascote } from "@/components/Mascote";
import { ToggleTema } from "@/components/ToggleTema";
import { ehMac, rotuloDeTeclas, useAtalho, useListaDeAtalhos } from "@/lib/atalhos";
import { moduloAtivo, moduloDaRota, modulosVisiveis, rotaDoModulo, type Modulo } from "@/lib/modulos";
import { tituloDaAba, useAbas } from "@/lib/navegacao";
import { cn } from "@/lib/utils";
import type { EstadoSessao } from "@shared/tipos";

interface Props {
  estado: EstadoSessao;
  aoTrocarEmpresa: () => void;
  aoSair: () => void;
  desenvolvimento: boolean;
  children: ReactNode;
}

function iniciais(nome: string): string {
  const partes = nome.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (partes.length === 0) return "?";
  return ((partes[0]![0] ?? "") + (partes.length > 1 ? (partes[partes.length - 1]![0] ?? "") : "")).toUpperCase();
}

function Avatar({ nome, className }: { nome: string; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-fundo-suave text-xs font-semibold text-texto", className)}>
      {iniciais(nome)}
    </span>
  );
}

export function Layout({ estado, aoTrocarEmpresa, aoSair, desenvolvimento, children }: Props) {
  const { abas, ativaId, ativar, fechar, circular, irParaModulo: trocarModulo } = useAbas();
  const rota = abas.find((a) => a.id === ativaId)?.rota ?? "inicio";
  const [menuExpandido, setMenuExpandido] = useState(false);
  const [ajudaAberta, setAjudaAberta] = useState(false);
  const [usuarioAberto, setUsuarioAberto] = useState(false);
  const principal = useRef<HTMLElement>(null);
  const areaDoUsuario = useRef<HTMLDivElement>(null);
  const modulos = modulosVisiveis(desenvolvimento);
  const empresa = estado.empresas.find((e) => e.id === estado.empresaAtivaId);
  const nomeDoUsuario = estado.usuarioNome || estado.usuarioLogin;
  const mac = ehMac();

  useAtalho({ teclas: "mod+b", descricao: "Mostrar ou ocultar os nomes do menu", acao: () => setMenuExpandido((a) => !a), emCampos: true });
  useAtalho({ teclas: "mod+shift+x", descricao: "Fechar a aba atual", acao: () => void fechar(ativaId), emCampos: true });
  useAtalho({ teclas: "mod+shift+arrowright", descricao: "Ir para a próxima aba", acao: () => circular(1), emCampos: false });
  useAtalho({ teclas: "mod+shift+arrowleft", descricao: "Ir para a aba anterior", acao: () => circular(-1), emCampos: false });
  useAtalho({ teclas: "f1", descricao: "Ver os atalhos de teclado", acao: () => setAjudaAberta(true), emCampos: true });
  useAtalho({ teclas: "mod+/", descricao: "Ver os atalhos de teclado", acao: () => setAjudaAberta(true), emCampos: true });
  for (const [indice, modulo] of modulos.slice(0, 9).entries()) {
    // Os atalhos ficam registrados mesmo para módulos indisponíveis, mas só os disponíveis navegam.
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useAtalho({
      teclas: `mod+${indice + 1}`,
      descricao: `Ir para ${modulo.rotulo}`,
      acao: () => modulo.disponivel && void irParaModulo(modulo),
      emCampos: true,
    });
  }

  // A primeira aba é sempre a do módulo atual: trocar de módulo muda ela, e as outras abas ficam como estão.
  function irParaModulo(modulo: Modulo) {
    void trocarModulo(rotaDoModulo(modulo));
  }

  // Ao trocar de aba ou de tela, o foco vai para o conteúdo (teclado e leitores de tela).
  useEffect(() => principal.current?.focus(), [rota, ativaId]);

  // O menu do usuário fecha com Esc ou clicando fora.
  useEffect(() => {
    if (!usuarioAberto) return;
    const fora = (e: MouseEvent) => {
      if (!areaDoUsuario.current?.contains(e.target as Node)) setUsuarioAberto(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setUsuarioAberto(false);
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [usuarioAberto]);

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

      <header className={cn("arrastavel flex h-14 shrink-0 items-center gap-2 pr-3", mac ? "pl-24" : "pl-3")}>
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

        <div className="ml-auto flex items-center gap-1">
          {estado.empresas.length > 1 ? (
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
          <div ref={areaDoUsuario} className="relative">
            <button
              type="button"
              className="rounded-full hover:ring-2 hover:ring-borda"
              aria-label={`Conta de ${nomeDoUsuario}`}
              aria-haspopup="menu"
              aria-expanded={usuarioAberto}
              onClick={() => setUsuarioAberto((a) => !a)}
            >
              <Avatar nome={nomeDoUsuario} className="size-9" />
            </button>
            {usuarioAberto && (
              <div role="menu" className="absolute right-0 top-full z-30 mt-2 w-60 rounded-padrao border border-borda bg-cartao p-2 shadow-cartao">
                <div className="px-2 py-1.5">
                  <p className="truncate text-sm font-medium">{nomeDoUsuario}</p>
                  <p className="truncate text-xs text-suave">{estado.usuarioLogin}</p>
                </div>
                <button
                  type="button"
                  role="menuitem"
                  className="mt-1 w-full rounded-padrao px-2 py-2 text-left text-sm hover:bg-realce"
                  onClick={() => {
                    setUsuarioAberto(false);
                    aoSair();
                  }}
                >
                  Sair
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <nav aria-label="Módulos" className={cn("flex shrink-0 flex-col justify-center py-1", menuExpandido ? "w-56 overflow-y-auto" : "w-16 overflow-visible")}>
          <ul className="flex flex-col gap-1">
            {modulos.map((modulo, indice) => {
              const ativo = moduloAtivo(modulo, rota);
              return (
                <li key={modulo.id} data-modulo={modulo.id} className="pr-2">
                  <Button
                    variante="fantasma"
                    // Hover e ativo têm a mesma cara: uma faixa que parte da borda esquerda, na cor do módulo, com o ícone
                    // na mesma cor. Como são iguais, o fade de entrada nunca briga com o estado ativo.
                    className={cn(
                      "w-full gap-3 rounded-l-none rounded-r-full px-0 transition-[background-color,color] duration-200 ease-out",
                      menuExpandido ? "justify-start pl-5 pr-3" : "h-11",
                      "hover:bg-[color-mix(in_oklab,var(--modulo,var(--primaria))_16%,transparent)] hover:text-primaria",
                      ativo ? "bg-[color-mix(in_oklab,var(--modulo,var(--primaria))_16%,transparent)] text-primaria" : "text-suave",
                    )}
                    aria-label={menuExpandido ? undefined : modulo.rotulo}
                    title={menuExpandido ? undefined : modulo.rotulo}
                    aria-current={ativo ? "page" : undefined}
                    motivoDesabilitado={modulo.disponivel ? undefined : "Este módulo ainda não foi desenvolvido."}
                    onClick={() => irParaModulo(modulo)}
                  >
                    <IconeDoModulo id={modulo.id} />
                    {menuExpandido && (
                      <>
                        <span className="flex-1 truncate text-left">{modulo.rotulo}</span>
                        {indice < 9 && <kbd className="text-xs opacity-70">{rotuloDeTeclas(`mod+${indice + 1}`, mac)}</kbd>}
                      </>
                    )}
                  </Button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-tl-2xl border border-b-0 border-r-0 border-borda bg-fundo">
          <div role="tablist" aria-label="Abas abertas" className="flex shrink-0 items-end gap-1 overflow-x-auto overflow-y-hidden bg-cartao px-4 pt-2 shadow-[inset_0_-1px_0_var(--borda)]">
            {abas.map((aba) => {
              const ativa = aba.id === ativaId;
              const titulo = tituloDaAba(aba);
              const fixa = aba.id === abas[0]?.id;
              return (
                <div
                  key={aba.id}
                  data-modulo={moduloDaRota(aba.rota)?.id}
                  data-ativa={ativa}
                  data-hub={moduloDaRota(aba.rota)?.id === aba.rota && !!moduloDaRota(aba.rota)?.frentes}
                  className={cn(
                    "aba group flex max-w-56 shrink-0 items-center rounded-t-xl border border-b-0",
                    ativa ? "border-borda text-primaria" : "border-transparent text-suave hover:bg-realce hover:text-texto",
                  )}
                  // Botão do meio fecha a aba, como em navegadores.
                  onAuxClick={(e) => e.button === 1 && !fixa && void fechar(aba.id)}
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={ativa}
                    className={cn("flex h-9 min-w-0 items-center gap-2 rounded-t-padrao pl-3 text-sm font-medium", fixa ? "pr-3" : "pr-1")}
                    title={titulo}
                    onClick={() => ativar(aba.id)}
                  >
                    {fixa && <IconeDoModulo id={moduloDaRota(aba.rota)?.id ?? "inicio"} />}
                    <span className="truncate">{titulo}</span>
                  </button>
                  {ativa && (
                    // Cantos côncavos: a aba ativa "escorre" para dentro da tela, sem linha entre as duas.
                    <>
                      <span aria-hidden="true" className="aba-curva aba-curva-e" />
                      <span aria-hidden="true" className="aba-curva aba-curva-d" />
                    </>
                  )}
                  {!fixa && (
                    <button
                      type="button"
                      className="mr-1 inline-flex size-6 items-center justify-center rounded-padrao text-suave hover:bg-realce hover:text-texto"
                      aria-label={`Fechar ${titulo}`}
                      onClick={() => void fechar(aba.id)}
                    >
                      <IconeFechar />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <main id="conteudo" ref={principal} tabIndex={-1} className="min-h-0 min-w-0 flex-1 outline-none">
            {children}
          </main>
        </div>
      </div>

      <AjudaDeAtalhos aberta={ajudaAberta} aoFechar={() => setAjudaAberta(false)} />
    </div>
  );
}

function AjudaDeAtalhos({ aberta, aoFechar }: { aberta: boolean; aoFechar: () => void }) {
  const lista = useListaDeAtalhos();
  const mac = ehMac();
  // Mesma descrição em duas combinações (F1 e mod+/) vira uma linha só.
  const agrupados = [...Map.groupBy(lista, (a) => a.descricao)];
  return (
    <Dialogo aberto={aberta} aoFechar={aoFechar} titulo="Atalhos de teclado">
      <ul className="flex flex-col gap-1 text-sm">
        {agrupados.map(([descricao, atalhos]) => (
          <li key={descricao} className="flex justify-between gap-4">
            <span>{descricao}</span>
            <kbd className="text-suave">{atalhos.map((a) => rotuloDeTeclas(a.teclas, mac)).join("  ou  ")}</kbd>
          </li>
        ))}
      </ul>
      <div className="mt-6 flex justify-end">
        <Button variante="contorno" onClick={aoFechar}>
          Fechar
        </Button>
      </div>
    </Dialogo>
  );
}
