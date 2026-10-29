import { IconeDoModulo } from "@/components/iconesDeModulo";
import { IconeCaixa, IconeDocumento, IconeFichas, IconeMais, IconeCadastros } from "@/components/icones";
import { FRENTES, type ItemDeModulo, type Modulo } from "@/lib/modulos";
import { useNavegacao } from "@/lib/navegacao";
import { cn } from "@/lib/utils";

const ICONES = { mais: IconeMais, caixa: IconeCaixa, prancheta: IconeFichas, documento: IconeDocumento, pessoas: IconeCadastros };

function IconeDoItem({ item }: { item: ItemDeModulo }) {
  const Icone = ICONES[item.icone ?? "documento"];
  return <Icone />;
}

/** Tela inicial de um módulo: as telas dele nas quatro frentes (cadastros, operações, registros e consultas, relatórios). */
export function HubDoModulo({ modulo }: { modulo: Modulo }) {
  const { abrir } = useNavegacao();
  const motivo = "Esta tela ainda não foi desenvolvida.";

  return (
    <div className="flex min-h-full flex-col overflow-x-hidden bg-[color-mix(in_oklab,var(--modulo)_9%,var(--fundo))]">
      <header className="flex shrink-0 items-center gap-3 px-6 py-4">
        <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-primaria text-primaria-texto shadow-sm [&_svg]:size-5">
          <IconeDoModulo id={modulo.id} />
        </span>
        <div>
          <h1 className="text-lg font-semibold leading-tight">{modulo.rotulo}</h1>
          <p className="text-xs text-suave">Escolha uma operação ou registro para abrir em uma nova aba</p>
        </div>
      </header>

      <div className="grid flex-1 grid-cols-[repeat(auto-fit,minmax(240px,1fr))] items-stretch">
        {FRENTES.map((frente, posicao) => {
          const itens = modulo.frentes?.[frente.id] ?? [];
          const destaque = frente.id === "operacoes";
          return (
            <section
              key={frente.id}
              aria-labelledby={`frente-${frente.id}`}
              // O fundo da tela é fixo; as colunas entram deslizando da esquerda, uma depois da outra.
              style={{ animationDelay: `${posicao * 110}ms` }}
              className={cn("revelar flex min-h-0 flex-col", destaque && "rounded-t-3xl bg-cartao")}
            >
              <h2 id={`frente-${frente.id}`} className="flex h-11 shrink-0 items-center px-5 text-xs font-bold uppercase tracking-wide text-primaria">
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
                          onClick={() => item.disponivel && void abrir(item.id)}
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
                            "flex min-h-11 w-full items-center gap-3 rounded-xl px-2 text-left text-sm text-texto/80 hover:bg-cartao/70 hover:text-primaria",
                            !item.disponivel && "cursor-not-allowed opacity-45 hover:bg-transparent hover:text-texto/80",
                          )}
                          onClick={() => item.disponivel && void abrir(item.id)}
                        >
                          <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-cartao text-primaria [&_svg]:size-4">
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
