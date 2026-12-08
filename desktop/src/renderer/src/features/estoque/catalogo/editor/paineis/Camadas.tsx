import { useState, type DragEvent, type ReactNode } from "react";
import { cn } from "@/shared/lib/utils";
import type { Elemento } from "../../modelo";
import { dadoAutomatico, moverCamadas, nomeDoElemento, removerElementos, type Lugar } from "../documento";
import { BotaoDeIcone, Icone, type NomeDoIcone } from "../icones";
import { AREA, type Editor } from "../useEditor";

function iconeDe(e: Elemento): NomeDoIcone {
  if (e.tipo === "forma") return e.forma === "elipse" ? "circulo" : (e.forma ?? "retangulo");
  if (e.tipo === "linha") return e.pontaFinal || e.pontaInicial ? "seta" : "linha";
  if (e.tipo === "desenho") return "lapis";
  if (e.tipo === "imagem") return e.origem === "logo" ? "logo" : e.origem === "foto" ? "foto" : "imagem";
  if (e.tipo === "botao") return "whatsapp";
  return e.tipo;
}

/** Uma linha da lista: um elemento solto ou um grupo (com os seus, do mais à frente para o mais ao fundo). */
type Item = { grupo?: { id: string; nome: string }; elementos: Elemento[] };

function itensDe(elementos: Elemento[]): Item[] {
  const itens: Item[] = [];
  for (const e of [...elementos].reverse()) {
    const anterior = itens.at(-1);
    if (e.grupo && anterior?.grupo?.id === e.grupo) anterior.elementos.push(e);
    else itens.push({ grupo: e.grupo ? { id: e.grupo, nome: e.grupoNome ?? "Grupo" } : undefined, elementos: [e] });
  }
  return itens;
}

/** A pilha de camadas da página: em cima o que está à frente. Arraste para mudar a profundidade. */
export function Camadas({ editor }: { editor: Editor }) {
  const { documento, superficie, elementos, selecao, atualizar } = editor;
  const [arrastando, setArrastando] = useState<string[]>([]);
  const [sobre, setSobre] = useState<{ chave: string; lugar: Lugar } | null>(null);
  const [renomeando, setRenomeando] = useState<string | null>(null);
  const [fechados, setFechados] = useState<string[]>([]);
  const temCartoes = documento.paginas.find((p) => p.id === superficie)?.tipo === "produtos";

  const largar = () => {
    setArrastando([]);
    setSobre(null);
  };

  /** Liga arrastar e soltar a uma linha; `alvo` diz onde cai o que for solto acima ou abaixo dela. */
  const arrasto = (chave: string, ids: string[], alvo: (lugar: Lugar) => string) => ({
    draggable: renomeando === null,
    onDragStart: (ev: DragEvent) => {
      ev.stopPropagation();
      ev.dataTransfer?.setData("text/plain", chave);
      setArrastando(ids.every((i) => selecao.includes(i)) ? selecao.filter((i) => i !== AREA) : ids);
    },
    onDragOver: (ev: DragEvent) => {
      ev.preventDefault();
      const caixa = ev.currentTarget.getBoundingClientRect();
      setSobre({ chave, lugar: ev.clientY < caixa.top + caixa.height / 2 ? "acima" : "abaixo" });
    },
    onDrop: (ev: DragEvent) => {
      ev.preventDefault();
      ev.stopPropagation();
      const lugar = sobre?.chave === chave ? sobre.lugar : "acima";
      if (arrastando.length > 0) atualizar((d) => moverCamadas(d, superficie, arrastando, alvo(lugar), lugar));
      largar();
    },
    onDragEnd: largar,
  });

  const marca = (chave: string) => (sobre?.chave === chave && arrastando.length > 0 ? (sobre.lugar === "acima" ? "shadow-[inset_0_2px_0_var(--foco)]" : "shadow-[inset_0_-2px_0_var(--foco)]") : "");

  const nome = (chave: string, atual: string, gravar: (v: string) => void) =>
    renomeando === chave ? (
      <input
        autoFocus
        aria-label="Nome da camada"
        defaultValue={atual}
        className="h-6 min-w-0 flex-1 rounded-md border border-foco bg-campo px-1 text-xs outline-none"
        onFocus={(e) => e.target.select()}
        onBlur={(e) => {
          const novo = e.target.value.trim();
          if (novo && novo !== atual) gravar(novo);
          setRenomeando(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") setRenomeando(null);
        }}
      />
    ) : (
      <span className="min-w-0 flex-1 truncate">{atual}</span>
    );

  const botoes = (ids: string[], membros: Elemento[]) => {
    const oculto = membros.every((e) => e.oculto);
    const bloqueado = membros.every((e) => e.bloqueado);
    const quem = membros.length === 1 ? nomeDoElemento(membros[0]!) : "o grupo";
    const discreto = (ligado: boolean) => cn("flex", !ligado && "opacity-0 group-focus-within:opacity-100 group-hover:opacity-100");
    return (
      <span className="flex shrink-0 items-center" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
        <span className={discreto(false)}>
          <BotaoDeIcone nome="lixeira" tamanho={13} rotulo={`Excluir ${quem}`} desabilitado={bloqueado} aoClicar={() => atualizar((d) => removerElementos(d, superficie, ids))} />
        </span>
        <span className={discreto(bloqueado)}>
          <BotaoDeIcone nome={bloqueado ? "cadeado" : "cadeadoAberto"} tamanho={13} rotulo={`${bloqueado ? "Desbloquear" : "Bloquear"} ${quem}`} aoClicar={() => editor.mudar(ids, { bloqueado: bloqueado ? undefined : true })} />
        </span>
        <span className={discreto(oculto)}>
          <BotaoDeIcone nome={oculto ? "olhoFechado" : "olho"} tamanho={13} rotulo={`${oculto ? "Mostrar" : "Ocultar"} ${quem}`} aoClicar={() => editor.mudar(ids, { oculto: oculto ? undefined : true })} />
        </span>
      </span>
    );
  };

  const LINHA = "group flex h-9 cursor-pointer items-center gap-2 rounded-xl pr-1 text-xs hover:bg-realce";

  const elemento = (e: Elemento, dentro: boolean) => (
    <li
      key={e.id}
      role="option"
      aria-selected={selecao.includes(e.id)}
      aria-label={nomeDoElemento(e)}
      className={cn(LINHA, dentro ? "pl-7" : "pl-2", selecao.includes(e.id) && "bg-realce font-medium", e.oculto && "text-suave", marca(e.id))}
      {...arrasto(e.id, [e.id], () => e.id)}
      onClick={(ev) => {
        if (ev.shiftKey || ev.metaKey || ev.ctrlKey) editor.selecionar(selecao.includes(e.id) ? selecao.filter((i) => i !== e.id) : [...selecao.filter((i) => i !== AREA), e.id]);
        else editor.selecionar([e.id]);
      }}
      onDoubleClick={() => setRenomeando(e.id)}
    >
      <span className="shrink-0 text-suave">
        <Icone nome={iconeDe(e)} tamanho={14} />
      </span>
      {nome(e.id, nomeDoElemento(e), (v) => editor.mudar([e.id], { nome: v }))}
      {dadoAutomatico(e) && (
        <span className="shrink-0 text-acao-amarelo" title="Preenchido automaticamente">
          <Icone nome="raio" tamanho={11} />
        </span>
      )}
      {botoes([e.id], [e])}
    </li>
  );

  const lista = (itens: Item[]): ReactNode =>
    itens.map((item) => {
      if (!item.grupo) return elemento(item.elementos[0]!, false);
      const { id, nome: nomeDoGrupo } = item.grupo;
      const ids = item.elementos.map((e) => e.id);
      const aberto = !fechados.includes(id);
      return (
        <li key={id} role="presentation">
          <div
            role="option"
            aria-selected={ids.every((i) => selecao.includes(i))}
            aria-label={nomeDoGrupo}
            className={cn(LINHA, "pl-1", ids.every((i) => selecao.includes(i)) && "bg-realce font-medium", marca(id))}
            // Soltar no cabeçalho põe fora do grupo: à frente do primeiro ou atrás do último.
            {...arrasto(id, ids, (lugar) => (lugar === "acima" ? ids[0]! : ids.at(-1)!))}
            onClick={() => editor.selecionar(ids)}
            onDoubleClick={() => setRenomeando(id)}
          >
            <button type="button" aria-label={aberto ? "Recolher grupo" : "Abrir grupo"} aria-expanded={aberto} className={cn("flex size-5 shrink-0 cursor-pointer items-center justify-center text-suave", aberto && "[&_svg]:rotate-90")} onClick={(ev) => { ev.stopPropagation(); setFechados(aberto ? [...fechados, id] : fechados.filter((f) => f !== id)); }}>
              <Icone nome="abrir" tamanho={12} />
            </button>
            {nome(id, nomeDoGrupo, (v) => editor.mudar(ids, { grupoNome: v }))}
            {botoes(ids, item.elementos)}
          </div>
          {aberto && <ul role="group">{item.elementos.map((e) => elemento(e, true))}</ul>}
        </li>
      );
    });

  if (elementos.length === 0 && !temCartoes) return <p className="p-3 text-xs text-suave">Nada nesta página ainda. Escolha uma ferramenta à esquerda e desenhe.</p>;

  return (
    <ul role="listbox" aria-label="Camadas" aria-multiselectable="true" className="flex flex-col gap-0.5 p-2">
      {temCartoes ? (
        <>
          {lista(itensDe(elementos.filter((e) => e.sobreCartoes)))}
          <li
            role="option"
            aria-selected={selecao.includes(AREA)}
            aria-label="Cartões dos produtos"
            className={cn(LINHA, "border border-dashed border-borda-forte pl-2", selecao.includes(AREA) && "bg-realce font-medium", marca(AREA))}
            onClick={() => editor.selecionar([AREA])}
            onDragOver={(ev) => {
              ev.preventDefault();
              const caixa = ev.currentTarget.getBoundingClientRect();
              setSobre({ chave: AREA, lugar: ev.clientY < caixa.top + caixa.height / 2 ? "acima" : "abaixo" });
            }}
            onDrop={(ev) => {
              ev.preventDefault();
              // Soltar acima dos cartões desenha por cima deles; abaixo, por baixo.
              if (arrastando.length > 0) editor.mudar(arrastando, { sobreCartoes: sobre?.lugar === "abaixo" ? undefined : true });
              largar();
            }}
          >
            <span className="text-suave">
              <Icone nome="repetir" tamanho={14} />
            </span>
            <span className="flex-1 truncate">Cartões dos produtos</span>
          </li>
          {lista(itensDe(elementos.filter((e) => !e.sobreCartoes)))}
        </>
      ) : (
        lista(itensDe(elementos))
      )}
    </ul>
  );
}
