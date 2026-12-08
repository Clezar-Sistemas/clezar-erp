import { useState } from "react";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Dialogo } from "@/shared/ui/Dialogo";
import { MenuDeAcoes } from "@/shared/ui/MenuDeAcoes";
import type { Zoom } from "./canvas/useZoom";
import { BotaoDeIcone, Icone, tecla } from "./icones";
import type { Editor } from "./useEditor";
import type { useSalvarModelo } from "./useSalvarModelo";

export interface Vista {
  paginas: boolean;
  painel: boolean;
  grudar: boolean;
  margens: boolean;
}

const ATALHOS: [string, string][] = [
  [tecla("mod", "S"), "Salvar"],
  [`${tecla("mod", "Z")} / ${tecla("mod", "shift", "Z")}`, "Desfazer e refazer"],
  [`${tecla("mod", "C")} / ${tecla("mod", "V")} / ${tecla("mod", "X")}`, "Copiar, colar e recortar"],
  [tecla("mod", "D"), "Duplicar"],
  [tecla("mod", "A"), "Selecionar tudo"],
  ["Delete", "Excluir"],
  ["Setas / Shift + setas", "Mover 1 mm / 10 mm"],
  [`${tecla("mod", "G")} / ${tecla("mod", "shift", "G")}`, "Agrupar e desagrupar"],
  [`${tecla("mod", "]")} / ${tecla("mod", "[")}`, "Subir e descer uma camada"],
  ["Roda do mouse", "Aproximar e afastar"],
  ["Espaço + arrastar", "Arrastar a folha"],
  [`${tecla("mod", "0")} / ${tecla("mod", "1")}`, "Ajustar à tela / tamanho real"],
  ["Alt ao arrastar", "Soltar das guias"],
  ["Shift ao redimensionar", "Manter a proporção"],
  ["V H T R O L A B P", "Ferramentas"],
];

interface Props {
  editor: Pick<Editor, "desfazer" | "refazer" | "podeDesfazer" | "podeRefazer">;
  modelo: ReturnType<typeof useSalvarModelo>;
  zoom: Zoom;
  vista: Vista;
  aoMudarVista: (vista: Vista) => void;
}

export function BarraSuperior({ editor, modelo, zoom, vista, aoMudarVista }: Props) {
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [ajuda, setAjuda] = useState(false);
  const estado = modelo.salvando ? "Salvando..." : modelo.sujo ? "Alterações não salvas" : modelo.id ? "Salvo" : "Modelo novo";
  const marcado = (v: boolean) => (v ? "✓ " : "   ");

  return (
    <header className="flex min-w-0 shrink-0 items-center gap-2 rounded-full border border-borda bg-cartao px-2 py-1.5">
      <BotaoDeIcone nome="voltar" rotulo="Voltar para Modelos de catálogo" aoClicar={modelo.voltar} />
      <input
        aria-label="Nome do modelo"
        value={modelo.nome}
        maxLength={100}
        onChange={(e) => modelo.setNome(e.target.value)}
        className={cn("h-8 w-48 min-w-24 shrink rounded-full border border-transparent px-3 text-sm font-semibold hover:border-borda focus-visible:border-foco focus-visible:bg-campo focus-visible:outline-none", modelo.nome ? "bg-transparent" : "bg-campo")}
      />
      {!modelo.nome && <span aria-hidden="true" className="-ml-1 whitespace-nowrap text-xs text-suave">← dê um nome</span>}
      <span role="status" className="hidden items-center gap-1.5 whitespace-nowrap text-xs text-suave md:flex">
        <span aria-hidden="true" className={cn("size-2 rounded-full", modelo.salvando ? "animate-pulse bg-info" : modelo.sujo ? "bg-acao-amarelo" : "bg-acao-verde")} />
        {estado}
      </span>

      <div className="ml-auto flex items-center gap-0.5">
        <BotaoDeIcone nome="desfazer" rotulo="Desfazer" atalho={tecla("mod", "Z")} desabilitado={!editor.podeDesfazer} aoClicar={editor.desfazer} />
        <BotaoDeIcone nome="refazer" rotulo="Refazer" atalho={tecla("mod", "shift", "Z")} desabilitado={!editor.podeRefazer} aoClicar={editor.refazer} />
      </div>
      <div role="group" aria-label="Zoom" className="flex items-center gap-0.5 rounded-full bg-campo px-1">
        <BotaoDeIcone nome="menos" rotulo="Afastar" atalho={tecla("mod", "-")} aoClicar={() => zoom.aproximar(1 / 1.2)} />
        <button type="button" title={`Tamanho real (${tecla("mod", "1")})`} aria-label="Tamanho real" onClick={zoom.tamanhoReal} className="w-12 cursor-pointer text-center text-xs font-medium tabular-nums">
          {Math.round(zoom.zoom * 100)}%
        </button>
        <BotaoDeIcone nome="mais" rotulo="Aproximar" atalho={tecla("mod", "+")} aoClicar={() => zoom.aproximar(1.2)} />
        <BotaoDeIcone nome="ajustar" rotulo="Ajustar à tela" atalho={tecla("mod", "0")} aoClicar={zoom.ajustar} />
      </div>
      <BotaoDeIcone nome="painel" rotulo="Mostrar páginas" ativo={vista.paginas} aoClicar={() => aoMudarVista({ ...vista, paginas: !vista.paginas })} />
      <BotaoDeIcone nome="opcoes" rotulo="Mais opções" aoClicar={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ x: r.right - 220, y: r.bottom + 6 }); }} />
      <Button tamanho="pequeno" className="h-9 px-5" aria-label="Salvar modelo" title={`Salvar (${tecla("mod", "S")})`} onClick={() => void modelo.salvar()} motivoDesabilitado={modelo.salvando ? "Salvando..." : !modelo.sujo && modelo.id ? "Nenhuma alteração para salvar." : undefined} dica="fim">
        {modelo.salvando ? "Salvando..." : "Salvar"}
      </Button>

      {menu && (
        <MenuDeAcoes
          x={menu.x}
          y={menu.y}
          rotulo="Mais opções"
          aoFechar={() => setMenu(null)}
          itens={[
            { id: "grudar", rotulo: `${marcado(vista.grudar)}Grudar nas guias`, aoClicar: () => aoMudarVista({ ...vista, grudar: !vista.grudar }) },
            { id: "margens", rotulo: `${marcado(vista.margens)}Mostrar margens`, aoClicar: () => aoMudarVista({ ...vista, margens: !vista.margens }) },
            { id: "painel", rotulo: `${marcado(vista.painel)}Painel de propriedades`, aoClicar: () => aoMudarVista({ ...vista, painel: !vista.painel }) },
            { id: "duplicar", rotulo: "Duplicar modelo", icone: <Icone nome="duplicar" tamanho={15} />, indisponivelPorque: modelo.id ? undefined : "Salve o modelo primeiro.", aoClicar: modelo.duplicarModelo },
            { id: "atalhos", rotulo: "Atalhos de teclado", icone: <Icone nome="teclado" tamanho={15} />, aoClicar: () => setAjuda(true) },
          ]}
        />
      )}
      <Dialogo aberto={ajuda} aoFechar={() => setAjuda(false)} titulo="Atalhos de teclado">
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm">
          {ATALHOS.map(([teclas, oque]) => (
            <div key={oque} className="contents">
              <dt className="font-medium">{teclas}</dt>
              <dd className="text-suave">{oque}</dd>
            </div>
          ))}
        </dl>
      </Dialogo>
    </header>
  );
}
