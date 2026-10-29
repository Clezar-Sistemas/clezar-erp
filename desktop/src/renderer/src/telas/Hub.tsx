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
    <div className="flex min-h-full flex-col gap-6 bg-[color-mix(in_oklab,var(--modulo)_9%,var(--fundo))] p-6">
      <header className="revelar flex items-center gap-4">
        <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-primaria text-primaria-texto [&_svg]:size-6">
          <IconeDoModulo id={modulo.id} />
        </span>
        <div>
          <h1 className="text-2xl font-semibold">{modulo.rotulo}</h1>
          <p className="text-sm text-suave">Escolha uma operação ou registro para abrir em uma nova aba</p>
        </div>
      </header>

      <div className="grid flex-1 grid-cols-[repeat(auto-fit,minmax(15rem,1fr))] gap-4">
        {FRENTES.map((frente, posicao) => {
          const itens = modulo.frentes?.[frente.id] ?? [];
          const destaque = frente.id === "operacoes";
          return (
            <section
              key={frente.id}
              aria-labelledby={`frente-${frente.id}`}
              // O fundo da tela é fixo; só os blocos entram, da esquerda para a direita, um depois do outro.
              style={{ animationDelay: `${(posicao + 1) * 40}ms` }}
              className={cn("revelar rounded-3xl p-4", destaque && "bg-cartao shadow-cartao")}
            >
              <h2 id={`frente-${frente.id}`} className="mb-3 px-1 text-xs font-bold uppercase tracking-wider text-primaria">
                {frente.rotulo}
              </h2>
              {itens.length === 0 ? (
                <p className="px-1 text-sm text-suave">Em breve</p>
              ) : destaque ? (
                <ul className="grid grid-cols-2 gap-3">
                  {itens.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        aria-disabled={!item.disponivel}
                        title={item.disponivel ? undefined : motivo}
                        className={cn(
                          "flex min-h-28 w-full flex-col items-center justify-center gap-2 rounded-2xl bg-primaria p-3 text-center text-sm font-medium text-primaria-texto hover:brightness-110",
                          !item.disponivel && "cursor-not-allowed opacity-45 hover:brightness-100",
                        )}
                        onClick={() => item.disponivel && void abrir(item.id)}
                      >
                        <span className="inline-flex size-10 items-center justify-center rounded-xl bg-primaria-texto/20">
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
                        className={cn("flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-realce", !item.disponivel && "cursor-not-allowed opacity-45 hover:bg-transparent")}
                        onClick={() => item.disponivel && void abrir(item.id)}
                      >
                        <span className="inline-flex size-9 items-center justify-center rounded-xl bg-primaria/10 text-primaria">
                          <IconeDoItem item={item} />
                        </span>
                        {item.rotulo}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
