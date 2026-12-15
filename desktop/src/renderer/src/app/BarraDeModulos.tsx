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
        "h-[40px] rounded-full p-0 transition-[background-color,color,scale] duration-200 [&_svg]:size-5 [&_svg]:shrink-0",
        expandida ? "w-full justify-start gap-3 px-[10px]" : "w-[40px]",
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
      {children}
      {expandida && <span className="truncate">{texto}</span>}
    </Button>
  );
}

/**
 * Os módulos numa coluna à esquerda, dentro da janela: recolhida, só ícones (o nome vai na dica e no rótulo); expandida, ícone e
 * nome. O Início leva a logo da empresa, e a engrenagem das configurações fica presa no pé. O que está aberto ganha a cor dele.
 */
export function BarraDeModulos({ modulos, rota, aoEscolher, expandida, logoDaEmpresa, aoConfigurar, rodape }: Props) {
  const largura = expandida ? "w-full px-3" : "";

  return (
    <nav aria-label="Módulos" className="vidro-faixa flex w-(--barra) shrink-0 flex-col items-center gap-1 border-r border-borda py-3 transition-[width] duration-200">
      <ul className={cn("cascata flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", largura)}>
        {modulos.map((modulo) => (
            <li key={modulo.id} data-modulo={modulo.id} className={expandida ? "w-full" : undefined}>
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
        <div data-modulo="empresa" className={cn("flex shrink-0 pt-1", largura)}>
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
      {rodape && <div className={cn("flex shrink-0 justify-center pt-1 empty:hidden", largura)}>{rodape}</div>}
    </nav>
  );
}
