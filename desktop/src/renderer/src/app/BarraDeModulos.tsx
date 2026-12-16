import type { ReactNode } from "react";
import { IconeDoModulo } from "@/app/iconesDeModulo";
import { moduloAtivo, type Modulo } from "@/app/modulos";
import { Button } from "@/shared/ui/button";
import { IconeEngrenagem } from "@/shared/ui/icones";
import { cn } from "@/shared/lib/utils";

interface Props {
  modulos: Modulo[];
  rota: string;
  aoEscolher: (modulo: Modulo) => void;
  /** Mostra o nome ao lado de cada ícone. */
  expandida: boolean;
  /** No lugar do ícone do Início; sem ela, vale a casa. */
  logoDaEmpresa?: string | null;
  /** Sem ele, a engrenagem não aparece (o administrador não tem configurações de empresa). */
  aoConfigurar?: () => void;
  /** Preso no pé, embaixo da engrenagem. */
  rodape?: ReactNode;
}

interface PropsDoBotao {
  rotulo: string;
  /** O texto ao lado do ícone, quando é mais curto que o rótulo. */
  texto?: string;
  ativo: boolean;
  expandida: boolean;
  motivoDesabilitado?: string;
  /** Sem a cor do módulo: o marcado e o passar do mouse são só um cinza (a logo da empresa já tem as cores dela). */
  neutro?: boolean;
  aoClicar: () => void;
  children: ReactNode;
}

/** A logo como veio, sem moldura (como as de banco). */
function LogoDaEmpresa({ url }: { url: string }) {
  return <img src={url} alt="" draggable={false} className="size-7 shrink-0 rounded-md object-contain" />;
}

function BotaoDaBarra({ rotulo, texto = rotulo, ativo, expandida, motivoDesabilitado, neutro, aoClicar, children }: PropsDoBotao) {
  return (
    <Button
      variante="fantasma"
      className={cn(
        // O mesmo encaixe nas duas larguras: o ícone fica preso à esquerda e não passeia enquanto a barra abre ou fecha.
        // Recolhida, o botão tem 40px (64 da barra, menos 1 de borda e 11,5 de cada lado) e o ícone, 17,5px (a letra base é 14px):
        // daí os 11,25px que o centralizam.
        "h-[40px] w-full justify-start gap-3 overflow-hidden rounded-full p-0 px-[11.25px] transition-[background-color,color,scale] duration-200 [&_svg]:size-5 [&_svg]:shrink-0",
        neutro
          ? cn("text-suave hover:bg-realce hover:text-texto", ativo && "bg-realce text-texto")
          : ativo
            ? "bg-primaria text-primaria-texto shadow-md hover:bg-primaria"
            : "text-suave hover:bg-[color-mix(in_oklab,var(--modulo,var(--primaria))_18%,transparent)] hover:text-[var(--modulo-icone,var(--primaria))]",
      )}
      aria-label={rotulo}
      title={expandida ? undefined : rotulo}
      aria-current={ativo ? "page" : undefined}
      motivoDesabilitado={motivoDesabilitado}
      onClick={aoClicar}
    >
      {/* A logo é maior que os ícones e sobra por igual dos dois lados: o centro dela é o mesmo deles. */}
      <span className="flex size-5 shrink-0 items-center justify-center">{children}</span>
      {expandida && <span className="truncate">{texto}</span>}
    </Button>
  );
}

/**
 * Os módulos numa coluna à esquerda, dentro da janela: recolhida, só ícones (o nome vai na dica e no rótulo); expandida, ícone e
 * nome. O Início leva a logo da empresa, e a engrenagem das configurações fica presa no pé. O que está aberto ganha a cor dele.
 */
export function BarraDeModulos({ modulos, rota, aoEscolher, expandida, logoDaEmpresa, aoConfigurar, rodape }: Props) {
  return (
    <nav aria-label="Módulos" className="vidro-faixa flex w-(--barra) shrink-0 flex-col items-center gap-1 border-r border-borda py-3 transition-[width] duration-200">
      <ul className="cascata flex min-h-0 w-full flex-1 flex-col gap-1 overflow-y-auto px-[11.5px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {modulos.map((modulo) => (
            <li key={modulo.id} data-modulo={modulo.id} className="w-full">
              <BotaoDaBarra
                rotulo={modulo.rotulo}
                expandida={expandida}
                neutro={modulo.id === "inicio" && Boolean(logoDaEmpresa)}
                ativo={moduloAtivo(modulo, rota)}
                motivoDesabilitado={modulo.disponivel ? undefined : "Este módulo ainda não foi desenvolvido."}
                aoClicar={() => aoEscolher(modulo)}
              >
                {modulo.id === "inicio" && logoDaEmpresa ? <LogoDaEmpresa url={logoDaEmpresa} /> : <IconeDoModulo id={modulo.id} />}
              </BotaoDaBarra>
            </li>
        ))}
      </ul>
      {aoConfigurar && (
        <div data-modulo="empresa" className="flex w-full shrink-0 px-[11.5px] pt-1">
          <BotaoDaBarra
            rotulo="Configurações da empresa"
            texto="Configurações"
            expandida={expandida}
            ativo={rota === "empresa" || rota.startsWith("empresa/")}
            aoClicar={aoConfigurar}
          >
            <IconeEngrenagem />
          </BotaoDaBarra>
        </div>
      )}
      {/* O aviso já nasce na largura final (196px, a da barra aberta): espremido durante a animação, o texto quebrava em várias
          linhas e empurrava Configurações para cima. Recolhido, o ícone (35px) fica preso no centro dos 40px. */}
      {rodape && <div className={cn("flex w-full shrink-0 overflow-hidden px-[11.5px] pt-1 empty:hidden [&>*]:shrink-0", expandida ? "[&>*]:w-[196px]" : "[&>*]:ml-[2.5px]")}>{rodape}</div>}
    </nav>
  );
}
