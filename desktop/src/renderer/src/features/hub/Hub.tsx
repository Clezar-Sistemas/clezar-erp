import { IconeDoItemDeModulo, IconeDoModulo } from "@/app/iconesDeModulo";
import { FRENTES, type ItemDeModulo, type Modulo } from "@/app/modulos";
import { useOrdemDasColunas } from "@/app/ordemDasColunas";
import { useNavegacao } from "@/app/navegacao";
import { cn } from "@/shared/lib/utils";
import { useAtalho } from "@/app/atalhos";
import { useRef } from "react";

type Direcao = "cima" | "baixo" | "esquerda" | "direita";

/** Foca a opção mais próxima na direção pedida (ou a primeira, se nenhuma estiver focada). Devolve falso se não há para onde ir. */
function andarPelasOpcoes(raiz: HTMLElement | null, direcao: Direcao): void | false {
  const opcoes = Array.from(raiz?.querySelectorAll<HTMLButtonElement>("button[data-opcao-do-modulo]:not([aria-disabled=\"true\"])") ?? []);
  if (opcoes.length === 0) return false;
  const atual = opcoes.find((o) => o === document.activeElement);
  if (!atual) return void opcoes[0]!.focus();
  const de = atual.getBoundingClientRect();
  const centro = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
  const origem = centro(de);
  let melhor: { el: HTMLButtonElement; nota: number } | null = null;
  for (const o of opcoes) {
    if (o === atual) continue;
    const c = centro(o.getBoundingClientRect());
    const dx = c.x - origem.x;
    const dy = c.y - origem.y;
    const adiante = direcao === "baixo" ? dy : direcao === "cima" ? -dy : direcao === "direita" ? dx : -dx;
    const lado = direcao === "baixo" || direcao === "cima" ? Math.abs(dx) : Math.abs(dy);
    if (adiante <= 4) continue;
    // Para cima e para baixo, só dentro da mesma coluna: no fim dela a seta não salta para outra.
    if ((direcao === "baixo" || direcao === "cima") && lado > de.width * 0.75) continue;
    // Quem está mais alinhado vence: o desvio para o lado pesa mais que a distância.
    const nota = adiante + lado * 2.5;
    if (!melhor || nota < melhor.nota) melhor = { el: o, nota };
  }
  if (!melhor) return false;
  melhor.el.focus();
}

function useSetasDoModulo(raiz: React.RefObject<HTMLElement | null>) {
  useAtalho("lista.proxima", () => andarPelasOpcoes(raiz.current, "baixo"));
  useAtalho("lista.anterior", () => andarPelasOpcoes(raiz.current, "cima"));
  useAtalho("lista.esquerda", () => andarPelasOpcoes(raiz.current, "esquerda"));
  useAtalho("lista.direita", () => andarPelasOpcoes(raiz.current, "direita"));
}

function IconeDoItem({ item }: { item: ItemDeModulo }) {
  return <IconeDoItemDeModulo icone={item.icone} />;
}

/** Tela inicial de um módulo: as telas dele em três colunas (registros e consultas, operações e cadastros), na ordem que o usuário escolheu. */
export function HubDoModulo({ modulo, aoAbrirDialogo }: { modulo: Modulo; aoAbrirDialogo?: (item: ItemDeModulo) => void }) {
  const { abrir } = useNavegacao();
  const raiz = useRef<HTMLDivElement>(null);
  useSetasDoModulo(raiz);
  const abrirItem = (item: ItemDeModulo) => (item.dialogo && aoAbrirDialogo ? aoAbrirDialogo(item) : void abrir(item.id));
  const motivo = "Esta tela ainda não foi desenvolvida.";
  const ordem = useOrdemDasColunas();
  // Só o menu Relatórios tem relatórios (e não tem registros): eles ocupam o lugar de Registros e consultas.
  const relatorios = (modulo.frentes?.relatorios ?? []).length > 0 ? FRENTES.find((f) => f.id === "relatorios") : undefined;
  const colunas = ordem.colunas.map((c) => (c.id === "registros" && relatorios ? relatorios : c));

  return (
    <div ref={raiz} className="flex min-h-full flex-col overflow-x-hidden">
      <header className="flex shrink-0 items-center gap-3 px-3 py-2">
        <span className="inline-flex size-10 items-center justify-center rounded-xl bg-primaria text-primaria-texto shadow-sm [&_svg]:size-5">
          <IconeDoModulo id={modulo.id} />
        </span>
        <div>
          <h1 className="text-lg font-semibold leading-tight">{modulo.rotulo}</h1>
        </div>
      </header>

      <div className="grid flex-1 grid-cols-3 items-stretch gap-3 p-3 pt-0">
        {colunas.map((coluna, posicao) => {
          // Cada frente segue a ordem declarada em modulos.ts (nos cadastros, o principal vem primeiro).
          const itens = modulo.frentes?.[coluna.id] ?? [];
          const destaque = coluna.id === "operacoes";
          return (
            <section
              key={coluna.id}
              aria-labelledby={`frente-${coluna.id}`}
              // O fundo da tela é fixo; as colunas entram deslizando da esquerda, uma depois da outra.
              style={{ animationDelay: `${posicao * 25}ms` }}
              className={cn("revelar flex min-h-0 flex-col rounded-3xl border border-transparent", destaque && "vidro")}
            >
              <h2 id={`frente-${coluna.id}`} className="flex h-11 shrink-0 items-center px-5 text-xs font-bold uppercase tracking-wide text-tinta">
                {coluna.rotulo}
              </h2>
              <div className="flex-1 px-4 pb-5">
                {itens.length === 0 ? (
                  <p className="px-1 py-3 text-xs text-suave">Nenhuma opção disponível.</p>
                ) : destaque ? (
                  <ul className="cascata grid grid-cols-2 content-start gap-3">
                    {itens.map((item) => (
                      <li key={item.id} className="contents">
                        <button
                          type="button"
                          data-opcao-do-modulo=""
                          aria-disabled={!item.disponivel}
                          title={item.disponivel ? undefined : motivo}
                          className={cn(
                            "elevar flex min-h-28 flex-col items-center justify-center gap-2 rounded-3xl bg-primaria p-3 text-center text-sm font-medium text-primaria-texto shadow-md hover:shadow-xl",
                            !item.disponivel && "cursor-not-allowed opacity-45 hover:shadow-md",
                          )}
                          onClick={() => item.disponivel && abrirItem(item)}
                        >
                          <span className="inline-flex size-9 items-center justify-center rounded-xl bg-primaria-texto/20 [&_svg]:size-[18px]">
                            <IconeDoItem item={item} />
                          </span>
                          {item.rotulo}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <ul className="flex flex-col gap-1">
                    {itens.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          data-opcao-do-modulo=""
                          aria-disabled={!item.disponivel}
                          title={item.disponivel ? undefined : motivo}
                          className={cn(
                            "flex min-h-11 w-full items-center gap-3 rounded-xl px-2 text-left text-sm text-texto/80 hover:bg-cartao/70 hover:text-tinta",
                            !item.disponivel && "cursor-not-allowed opacity-45 hover:bg-transparent hover:text-texto/80",
                          )}
                          onClick={() => item.disponivel && abrirItem(item)}
                        >
                          <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-cartao text-tinta [&_svg]:size-4">
                            <IconeDoItem item={item} />
                          </span>
                          {item.rotulo}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
