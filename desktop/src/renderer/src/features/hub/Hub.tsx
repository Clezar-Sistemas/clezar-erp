import { IconeDoItemDeModulo, IconeDoModulo } from "@/app/iconesDeModulo";
import { FRENTES, type ItemDeModulo, type Modulo } from "@/app/modulos";
import { useNavegacao } from "@/app/navegacao";
import { cn } from "@/shared/lib/utils";

function IconeDoItem({ item }: { item: ItemDeModulo }) {
  return <IconeDoItemDeModulo icone={item.icone} />;
}

/** Tela inicial de um módulo: as telas dele nas quatro frentes (registros e consultas, operações, cadastros, relatórios). */
export function HubDoModulo({ modulo, aoAbrirDialogo }: { modulo: Modulo; aoAbrirDialogo?: (item: ItemDeModulo) => void }) {
  const { abrir } = useNavegacao();
  const abrirItem = (item: ItemDeModulo) => (item.dialogo && aoAbrirDialogo ? aoAbrirDialogo(item) : void abrir(item.id));
  const motivo = "Esta tela ainda não foi desenvolvida.";
  // Os relatórios ficam no módulo Relatórios: nos demais, a coluna vazia não aparece.
  const frentes = FRENTES.filter((f) => f.id !== "relatorios" || (modulo.frentes?.relatorios ?? []).length > 0);

  return (
    <div className="flex min-h-full flex-col overflow-x-hidden bg-[color-mix(in_oklab,var(--modulo)_9%,var(--fundo))]">
      <header className="flex shrink-0 items-center gap-3 px-3 py-2">
        <span className="inline-flex size-10 items-center justify-center rounded-xl bg-primaria text-primaria-texto shadow-sm [&_svg]:size-5">
          <IconeDoModulo id={modulo.id} />
        </span>
        <div>
          <h1 className="text-lg font-semibold leading-tight">{modulo.rotulo}</h1>
        </div>
      </header>

      <div className="grid flex-1 grid-cols-[repeat(auto-fit,minmax(240px,1fr))] items-stretch">
        {frentes.map((frente, posicao) => {
          const doModulo = modulo.frentes?.[frente.id] ?? [];
          // Todas as frentes seguem a ordem declarada em modulos.ts (nos cadastros, o principal vem primeiro).
          const itens = doModulo;
          const destaque = frente.id === "operacoes";
          return (
            <section
              key={frente.id}
              aria-labelledby={`frente-${frente.id}`}
              // O fundo da tela é fixo; as colunas entram deslizando da esquerda, uma depois da outra.
              style={{ animationDelay: `${posicao * 25}ms` }}
              className={cn("revelar flex min-h-0 flex-col", destaque && "rounded-t-3xl bg-cartao")}
            >
              <h2 id={`frente-${frente.id}`} className="flex h-11 shrink-0 items-center px-5 text-xs font-bold uppercase tracking-wide text-tinta">
                {frente.rotulo}
              </h2>
              <div className="flex-1 px-4 pb-5">
                {itens.length === 0 ? (
                  <p className="px-1 py-3 text-xs text-suave">{frente.id === "relatorios" ? "Em breve" : "Nenhuma opção disponível."}</p>
                ) : destaque ? (
                  <ul className="grid grid-cols-2 content-start gap-3">
                    {itens.map((item) => (
                      <li key={item.id} className="contents">
                        <button
                          type="button"
                          aria-disabled={!item.disponivel}
                          title={item.disponivel ? undefined : motivo}
                          className={cn(
                            "flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl bg-primaria p-3 text-center text-sm font-medium text-primaria-texto shadow-sm hover:shadow-md",
                            !item.disponivel && "cursor-not-allowed opacity-45 hover:shadow-sm",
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
