import { useId, useState } from "react";
import { CampoDeData } from "@/shared/inputs/CampoDeData";
import { Combobox } from "@/shared/ui/combobox";
import { Popover } from "@/shared/ui/Popover";
import { IconeFiltro } from "@/shared/ui/icones";
import { Input } from "@/shared/ui/campos";
import { cn } from "@/shared/lib/utils";
import { periodoDe, valorDePeriodo, type ColunaGrid } from "./logica";

/**
 * O botão "Filtros" da barra e o painel com tudo o que não é a busca nem a situação. O painel abre por cima da lista e os
 * filtros aplicados viram só um número no botão, num espaço já reservado: nada muda de lugar na tela.
 */
export function PainelDeFiltros<T>({ colunas, filtros, aoMudar, aoLimpar }: { colunas: ColunaGrid<T>[]; filtros: Record<string, string>; aoMudar: (coluna: string, valor: string) => void; aoLimpar: () => void }) {
  const [aberto, setAberto] = useState(false);
  const aplicados = colunas.filter((c) => filtros[c.id]).length;
  return (
    <Popover
      aberto={aberto}
      aoFechar={() => setAberto(false)}
      titulo="Filtros"
      alinhar="esquerda"
      semRolagem
      gatilho={
        <button
          type="button"
          className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium text-suave hover:bg-realce hover:text-texto aria-expanded:bg-realce aria-expanded:text-texto"
          aria-label={aplicados > 0 ? `Filtros (${aplicados} ${aplicados === 1 ? "aplicado" : "aplicados"})` : "Filtros"}
          aria-expanded={aberto}
          onClick={() => setAberto((a) => !a)}
        >
          <IconeFiltro width={16} height={16} />
          Filtros
          <span aria-hidden="true" className="w-3 text-left tabular-nums text-texto">
            {aplicados || ""}
          </span>
        </button>
      }
      rodape={
        <button type="button" className="cursor-pointer text-xs text-suave hover:text-texto" onClick={aoLimpar}>
          Limpar filtros
        </button>
      }
    >
      <div className="flex flex-col gap-3">
        {colunas.map((coluna) => (
          <FiltroDaColuna key={coluna.id} coluna={coluna} valor={filtros[coluna.id] ?? ""} filtros={filtros} aoMudar={(v) => aoMudar(coluna.id, v)} />
        ))}
      </div>
    </Popover>
  );
}

function FiltroDaColuna<T>({ coluna, valor, filtros, aoMudar }: { coluna: ColunaGrid<T>; valor: string; filtros: Record<string, string>; aoMudar: (valor: string) => void }) {
  const id = useId();
  if (!coluna.filtro) return null;
  const pilula = "h-8 min-w-0 flex-1 rounded-full border-transparent bg-campo px-3 text-xs shadow-none";
  const rotulo = "text-xs text-suave";

  if (coluna.filtro.tipo === "alternancia") {
    return (
      <div role="group" aria-label={coluna.titulo} className="flex flex-col gap-1">
        <span className={rotulo}>{coluna.titulo}</span>
        <div className="flex flex-wrap gap-1.5">
          {coluna.filtro.opcoes.map((o) => {
            const ligado = valor === o.valor;
            return (
              <button
                key={o.valor}
                type="button"
                aria-pressed={ligado}
                className={cn(
                  "h-8 cursor-pointer rounded-full px-3 text-xs font-medium",
                  ligado
                    ? o.tom === "perigo"
                      ? "bg-perigo-suave text-perigo ring-1 ring-perigo"
                      : o.tom === "alerta"
                        ? "bg-alerta-suave text-alerta ring-1 ring-alerta"
                        : "bg-fundo-suave text-texto ring-1 ring-borda-forte"
                    : "bg-fundo-suave text-suave hover:text-texto",
                )}
                onClick={() => aoMudar(ligado ? "" : o.valor)}
              >
                {o.rotulo}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (coluna.filtro.tipo === "periodo") {
    const { de, ate } = periodoDe(valor);
    return (
      <div role="group" aria-label={coluna.titulo} className="flex flex-col gap-1">
        <span className={rotulo}>{coluna.titulo}</span>
        <div className="flex items-center gap-1.5">
          <CampoDeData aria-label={`${coluna.titulo}: de`} value={de} max={ate || undefined} onChange={(e) => aoMudar(valorDePeriodo(e.target.value, ate))} className={pilula} />
          <span className={rotulo}>até</span>
          <CampoDeData aria-label={`${coluna.titulo}: até`} value={ate} min={de || undefined} onChange={(e) => aoMudar(valorDePeriodo(de, e.target.value))} className={pilula} />
        </div>
      </div>
    );
  }

  // Filtro que depende de outro fica desabilitado até o outro ser escolhido.
  const bloqueado = !!coluna.filtro.dependeDe && !filtros[coluna.filtro.dependeDe];
  return (
    // A lista do Combobox fica dentro deste bloco: o rótulo é só o título (um <label> em volta reabriria a lista ao escolher uma opção).
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className={rotulo}>
        {coluna.titulo}
      </label>
      <span title={bloqueado ? "Escolha antes o filtro anterior" : undefined} className="block">
        <Combobox
          id={id}
          compacto
          desabilitado={bloqueado}
          valor={valor}
          aoMudar={aoMudar}
          opcoes={[{ valor: "", rotulo: "Todos" }, ...(typeof coluna.filtro.opcoes === "function" ? coluna.filtro.opcoes(filtros) : coluna.filtro.opcoes)]}
        />
      </span>
    </div>
  );
}
