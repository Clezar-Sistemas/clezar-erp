import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialogo } from "@/components/Dialogo";
import { ehMac, rotuloDeTeclas, useAtalho, useListaDeAtalhos } from "@/lib/atalhos";
import { moduloAtivo, modulosVisiveis, rotaDoModulo } from "@/lib/modulos";
import { useNavegacao } from "@/lib/navegacao";
import { useTema, type PreferenciaDeTema } from "@/design/tema";
import { cn } from "@/lib/utils";
import type { EstadoSessao } from "@shared/tipos";

interface Props {
  estado: EstadoSessao;
  aoTrocarEmpresa: () => void;
  aoSair: () => void;
  desenvolvimento: boolean;
  children: ReactNode;
}

export function Layout({ estado, aoTrocarEmpresa, aoSair, desenvolvimento, children }: Props) {
  const { rota, navegar } = useNavegacao();
  const { preferencia, escolher } = useTema();
  const [menuAberto, setMenuAberto] = useState(true);
  const [ajudaAberta, setAjudaAberta] = useState(false);
  const principal = useRef<HTMLElement>(null);
  const modulos = modulosVisiveis(desenvolvimento);
  const empresa = estado.empresas.find((e) => e.id === estado.empresaAtivaId);
  const mac = ehMac();

  useAtalho({ teclas: "mod+b", descricao: "Mostrar ou ocultar o menu", acao: () => setMenuAberto((a) => !a), emCampos: true });
  useAtalho({ teclas: "f1", descricao: "Ver os atalhos de teclado", acao: () => setAjudaAberta(true), emCampos: true });
  useAtalho({ teclas: "mod+/", descricao: "Ver os atalhos de teclado", acao: () => setAjudaAberta(true), emCampos: true });
  for (const [indice, modulo] of modulos.slice(0, 9).entries()) {
    // Os atalhos ficam registrados mesmo para módulos indisponíveis, mas só os disponíveis navegam.
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useAtalho({
      teclas: `mod+${indice + 1}`,
      descricao: `Ir para ${modulo.rotulo}`,
      acao: () => modulo.disponivel && void navegar(rotaDoModulo(modulo)),
      emCampos: true,
    });
  }

  // Ao trocar de tela, o foco vai para o conteúdo (teclado e leitores de tela).
  useEffect(() => principal.current?.focus(), [rota]);

  return (
    <div className="flex h-full flex-col">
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

      <header className="flex items-center gap-3 border-b border-borda bg-cartao px-4 py-2">
        <Button variante="fantasma" tamanho="pequeno" aria-label="Alternar menu" aria-expanded={menuAberto} onClick={() => setMenuAberto((a) => !a)}>
          ☰
        </Button>
        <strong className="truncate" title="Empresa ativa">
          {empresa?.nome ?? "ClezarERP"}
        </strong>
        {estado.empresas.length > 1 && (
          <Button variante="contorno" tamanho="pequeno" onClick={aoTrocarEmpresa}>
            Trocar empresa
          </Button>
        )}
        <div className="ml-auto flex items-center gap-3 text-sm">
          <label className="flex items-center gap-1 text-suave">
            Tema
            <select
              className="rounded-padrao border border-borda-forte bg-cartao px-1 py-0.5 text-texto"
              value={preferencia}
              onChange={(e) => escolher(e.target.value as PreferenciaDeTema)}
            >
              <option value="sistema">Sistema</option>
              <option value="claro">Claro</option>
              <option value="escuro">Escuro</option>
            </select>
          </label>
          <span className="text-suave" title={estado.usuarioLogin}>
            {estado.usuarioNome || estado.usuarioLogin}
          </span>
          <Button variante="fantasma" tamanho="pequeno" onClick={aoSair}>
            Sair
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {menuAberto && (
          <nav aria-label="Módulos" className="w-56 shrink-0 overflow-x-hidden overflow-y-auto border-r border-borda bg-fundo-suave p-2">
            <ul className="flex flex-col gap-1">
              {modulos.slice(0, 9).map((modulo, indice) => (
                <li key={modulo.id}>
                  <Button
                    variante={moduloAtivo(modulo, rota) ? "primaria" : "fantasma"}
                    className="w-full justify-between"
                    aria-current={rota === modulo.id ? "page" : undefined}
                    motivoDesabilitado={modulo.disponivel ? undefined : "Este módulo ainda não foi desenvolvido."}
                    onClick={() => void navegar(rotaDoModulo(modulo))}
                  >
                    <span>{modulo.rotulo}</span>
                    <kbd className={cn("text-xs", moduloAtivo(modulo, rota) ? "" : "text-suave")}>{rotuloDeTeclas(`mod+${indice + 1}`, mac)}</kbd>
                  </Button>
                  {modulo.itens && moduloAtivo(modulo, rota) && (
                    <ul className="mt-1 ml-3 flex flex-col gap-0.5 border-l border-borda pl-2">
                      {modulo.itens.map((item) => (
                        <li key={item.id}>
                          <Button
                            variante={rota === item.id || rota.startsWith(`${item.id}/`) ? "contorno" : "fantasma"}
                            tamanho="pequeno"
                            className="w-full justify-start"
                            aria-current={rota === item.id ? "page" : undefined}
                            motivoDesabilitado={item.disponivel ? undefined : "Esta tela ainda não foi desenvolvida."}
                            onClick={() => void navegar(item.id)}
                          >
                            {item.rotulo}
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
              {modulos.slice(9).map((modulo) => (
                <li key={modulo.id} className="mt-2 border-t border-borda pt-2">
                  <Button
                    variante={rota === modulo.id ? "primaria" : "fantasma"}
                    className="w-full justify-start"
                    aria-current={rota === modulo.id ? "page" : undefined}
                    onClick={() => void navegar(modulo.id)}
                  >
                    {modulo.rotulo}
                  </Button>
                </li>
              ))}
            </ul>
          </nav>
        )}
        <main id="conteudo" ref={principal} tabIndex={-1} className="min-w-0 flex-1 overflow-auto p-6 outline-none">
          {children}
        </main>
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
