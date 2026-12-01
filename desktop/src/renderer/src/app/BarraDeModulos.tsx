import { IconeDoModulo } from "@/app/iconesDeModulo";
import { moduloAtivo, type Modulo } from "@/app/modulos";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/lib/utils";

interface Props {
  modulos: Modulo[];
  rota: string;
  aoEscolher: (modulo: Modulo) => void;
}

/**
 * Os módulos numa coluna à esquerda, dentro da janela, só ícones (o nome vai na dica e no rótulo). O módulo aberto é um círculo na cor
 * dele; os outros só ganham a cor ao passar o mouse.
 */
export function BarraDeModulos({ modulos, rota, aoEscolher }: Props) {
  return (
    <nav
      aria-label="Módulos"
      className="vidro-faixa w-[64px] shrink-0 overflow-y-auto border-r border-borda py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      <ul className="cascata flex flex-col items-center gap-1">
        {modulos.map((modulo) => {
          const ativo = moduloAtivo(modulo, rota);
          return (
            <li key={modulo.id} data-modulo={modulo.id}>
              <Button
                variante="fantasma"
                className={cn(
                  "size-[40px] rounded-full p-0 transition-[background-color,color,scale] duration-200 [&_svg]:size-5",
                  ativo
                    ? "bg-primaria text-primaria-texto shadow-md hover:bg-primaria"
                    : "text-suave hover:bg-[color-mix(in_oklab,var(--modulo,var(--primaria))_18%,transparent)] hover:text-[var(--modulo-icone,var(--primaria))]",
                )}
                aria-label={modulo.rotulo}
                title={modulo.rotulo}
                aria-current={ativo ? "page" : undefined}
                motivoDesabilitado={modulo.disponivel ? undefined : "Este módulo ainda não foi desenvolvido."}
                onClick={() => aoEscolher(modulo)}
              >
                <IconeDoModulo id={modulo.id} />
              </Button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
