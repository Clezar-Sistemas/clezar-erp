import { memo, useDeferredValue, useState, type DragEvent, type ReactNode } from "react";
import { cn } from "@/shared/lib/utils";
import { MenuDeAcoes } from "@/shared/ui/MenuDeAcoes";
import { Elementos, FolhaDoCatalogo } from "../Desenho";
import { type Cartao, type Contexto, type Pagina } from "../modelo";
import { CARTAO, duplicarPagina, moverPaginaPara, novaPagina } from "./documento";
import { BotaoDeIcone, Icone } from "./icones";
import { PX_POR_MM } from "./canvas/useZoom";
import type { Editor } from "./useEditor";

/** A miniatura é a própria folha, reduzida. Só redesenha quando a página (ou o cartão) muda. */
const Miniatura = memo(function Miniatura({ pagina, cartao, contexto, largura }: { pagina: Pagina; cartao: Cartao; contexto: Contexto; largura: number }) {
  const { papel } = contexto;
  const escala = largura / (papel.largura * PX_POR_MM);
  const produtos = contexto.secao?.produtos ?? [];
  const quantos = pagina.area ? pagina.area.colunas * pagina.area.linhas : 0;
  return (
    <div aria-hidden="true" inert className="pointer-events-none overflow-hidden rounded-md" style={{ width: largura, height: papel.altura * PX_POR_MM * escala }}>
      <div style={{ transform: `scale(${escala})`, transformOrigin: "top left" }}>
        <FolhaDoCatalogo folha={{ pagina, contexto, produtos: produtos.length ? Array.from({ length: quantos }, (_, i) => produtos[i % produtos.length]!) : [] }} cartao={cartao} />
      </div>
    </div>
  );
});

function Etiqueta({ children, forte }: { children: ReactNode; forte?: boolean }) {
  return <span className={cn("flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[0.625rem] font-medium", forte ? "bg-info/15 text-info" : "bg-realce text-suave")}>{children}</span>;
}

/** A estrutura do catálogo: as folhas em miniatura, na ordem do PDF, e o cartão do produto. */
export function Paginas({ editor, contextoDe, largura }: { editor: Editor; contextoDe: (pagina?: Pagina) => Contexto; largura: number }) {
  const { superficie, atualizar, abrir } = editor;
  const documento = useDeferredValue(editor.documento);
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; novo?: boolean; id?: string } | null>(null);
  const miniatura = Math.max(60, largura - 40);
  const unica = documento.paginas.length === 1;

  function criar(tipo: Pagina["tipo"]) {
    const nova = novaPagina(tipo);
    atualizar((d) => ({ ...d, paginas: [...d.paginas, nova] }));
    abrir(nova.id);
  }

  function duplicar(id: string) {
    const resultado = duplicarPagina(editor.documento, id);
    atualizar(() => resultado.documento);
    abrir(resultado.id);
  }

  function excluir(id: string) {
    const resto = editor.documento.paginas.filter((p) => p.id !== id);
    if (resto.length === 0) return;
    atualizar((d) => ({ ...d, paginas: resto }));
    if (superficie === id) abrir(resto[0]!.id);
  }

  const cartaoNaTela = Math.min(miniatura / (documento.cartao.largura * PX_POR_MM), 1);

  return (
    <nav aria-label="Páginas do modelo" className="flex min-h-0 shrink flex-col overflow-hidden rounded-3xl border border-borda bg-cartao" style={{ width: largura }}>
      <div className="flex items-center justify-between py-1.5 pl-3 pr-1.5">
        <h2 className="text-xs font-semibold">Páginas</h2>
        <BotaoDeIcone nome="mais" rotulo="Adicionar página" aoClicar={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ x: r.left, y: r.bottom + 4, novo: true }); }} />
      </div>

      <ol className="flex min-h-0 flex-1 flex-col gap-2 overflow-auto px-2 pb-2">
        {documento.paginas.map((p, i) => (
          <li
            key={p.id}
            draggable
            onDragStart={(ev: DragEvent) => {
              ev.dataTransfer?.setData("text/plain", p.id);
              setArrastando(p.id);
            }}
            onDragOver={(ev) => ev.preventDefault()}
            onDrop={(ev) => {
              ev.preventDefault();
              if (arrastando) atualizar((d) => moverPaginaPara(d, arrastando, i));
              setArrastando(null);
            }}
            onDragEnd={() => setArrastando(null)}
            onContextMenu={(ev) => {
              ev.preventDefault();
              setMenu({ x: ev.clientX, y: ev.clientY, id: p.id });
            }}
            className="group relative"
          >
            <button
              type="button"
              aria-current={p.id === superficie || undefined}
              aria-label={p.nome || "Sem nome"}
              onClick={() => abrir(p.id)}
              className={cn("flex w-full cursor-pointer flex-col items-center gap-1.5 rounded-2xl p-2 transition-colors hover:bg-realce", p.id === superficie && "bg-realce")}
            >
              <span className={cn("rounded-md ring-1 ring-borda", p.id === superficie && "ring-2 ring-info")}>
                <Miniatura pagina={p} cartao={documento.cartao} contexto={contextoDe(p)} largura={miniatura} />
              </span>
              <span className="flex w-full items-center gap-1 text-xs">
                <span className="tabular-nums text-suave">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate text-left font-medium">{p.nome || "Sem nome"}</span>
              </span>
              <span className="flex w-full">
                {p.tipo === "produtos" ? (
                  <Etiqueta forte>
                    <Icone nome="repetir" tamanho={10} /> Produtos
                  </Etiqueta>
                ) : (
                  <Etiqueta>{p.antesDaCategoria ? `Antes de ${p.antesDaCategoria}` : "Fixa"}</Etiqueta>
                )}
              </span>
            </button>
            <span className="absolute right-3 top-3 flex rounded-full bg-cartao opacity-0 shadow-md group-focus-within:opacity-100 group-hover:opacity-100">
              <BotaoDeIcone nome="opcoes" tamanho={14} rotulo={`Opções da página ${p.nome}`} aoClicar={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ x: r.left, y: r.bottom + 4, id: p.id }); }} />
            </span>
          </li>
        ))}
      </ol>

      <div className="border-t border-borda p-2">
        <button
          type="button"
          aria-current={superficie === CARTAO || undefined}
          aria-label="Cartão do produto"
          onClick={() => abrir(CARTAO)}
          className={cn("flex w-full cursor-pointer flex-col items-center gap-1.5 rounded-2xl border border-dashed border-borda-forte p-2 hover:bg-realce", superficie === CARTAO && "bg-realce ring-2 ring-info")}
        >
          <span aria-hidden="true" className="pointer-events-none max-h-28 overflow-hidden rounded-md bg-[#ffffff]" style={{ width: documento.cartao.largura * PX_POR_MM * cartaoNaTela * 0.8, height: documento.cartao.altura * PX_POR_MM * cartaoNaTela * 0.8 }}>
            <span className="relative block" style={{ width: `${documento.cartao.largura}mm`, height: `${documento.cartao.altura}mm`, transform: `scale(${cartaoNaTela * 0.8})`, transformOrigin: "top left" }}>
              <Elementos elementos={documento.cartao.elementos} contexto={contextoDe()} />
            </span>
          </span>
          <span className="text-xs font-medium">Cartão do produto</span>
        </button>
      </div>

      {menu && (
        <MenuDeAcoes
          x={menu.x}
          y={menu.y}
          rotulo={menu.novo ? "Nova página" : "Opções da página"}
          aoFechar={() => setMenu(null)}
          itens={
            menu.novo
              ? [
                  { id: "fixa", rotulo: "Página fixa", icone: <Icone nome="mais" />, aoClicar: () => criar("fixa") },
                  { id: "produtos", rotulo: "Página de produtos", icone: <Icone nome="repetir" />, aoClicar: () => criar("produtos") },
                ]
              : [
                  { id: "duplicar", rotulo: "Duplicar página", icone: <Icone nome="duplicar" />, aoClicar: () => duplicar(menu.id!) },
                  { id: "subir", rotulo: "Mover para cima", icone: <Icone nome="paraFrente" />, aoClicar: () => atualizar((d) => moverPaginaPara(d, menu.id!, d.paginas.findIndex((p) => p.id === menu.id) - 1)) },
                  { id: "descer", rotulo: "Mover para baixo", icone: <Icone nome="paraTras" />, aoClicar: () => atualizar((d) => moverPaginaPara(d, menu.id!, d.paginas.findIndex((p) => p.id === menu.id) + 1)) },
                  { id: "excluir", rotulo: "Excluir página", icone: <Icone nome="lixeira" />, tom: "perigo", indisponivelPorque: unica ? "O modelo precisa de uma página." : undefined, aoClicar: () => excluir(menu.id!) },
                ]
          }
        />
      )}
    </nav>
  );
}
