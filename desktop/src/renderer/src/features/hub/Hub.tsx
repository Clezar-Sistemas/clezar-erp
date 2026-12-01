import { IconeDoItemDeModulo, IconeDoModulo } from "@/app/iconesDeModulo";
import { FRENTES, type ItemDeModulo, type Modulo } from "@/app/modulos";
import { useOrdemDasColunas } from "@/app/ordemDasColunas";
import { useNavegacao } from "@/app/navegacao";
import { cn } from "@/shared/lib/utils";

function IconeDoItem({ item }: { item: ItemDeModulo }) {
  return <IconeDoItemDeModulo icone={item.icone} />;
}

/** Tela inicial de um módulo: as telas dele em três colunas (registros e consultas, operações e cadastros), na ordem que o usuário escolheu. */
export function HubDoModulo({ modulo, aoAbrirDialogo }: { modulo: Modulo; aoAbrirDialogo?: (item: ItemDeModulo) => void }) {
  const { abrir } = useNavegacao();
  const abrirItem = (item: ItemDeModulo) => (item.dialogo && aoAbrirDialogo ? aoAbrirDialogo(item) : void abrir(item.id));
  const motivo = "Esta tela ainda não foi desenvolvida.";
  const ordem = useOrdemDasColunas();
  // Só o menu Relatórios tem relatórios (e não tem registros): eles ocupam o lugar de Registros e consultas.
  const relatorios = (modulo.frentes?.relatorios ?? []).length > 0 ? FRENTES.find((f) => f.id === "relatorios") : undefined;
  const colunas = ordem.colunas.map((c) => (c.id === "registros" && relatorios ? relatorios : c));

  return (
    <div className="flex min-h-full flex-col overflow-x-hidden">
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
