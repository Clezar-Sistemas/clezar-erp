import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Popover } from "@/shared/ui/Popover";
import { IconeAgrupar, IconeArrastar, IconeAtualizar, IconeColunas, IconeExportar, IconeLixeira, IconeOlho, IconeRestaurar, IconeSalvar } from "@/shared/ui/icones";
import { cn } from "@/shared/lib/utils";
import {
  LARGURA_MAXIMA,
  LARGURA_MINIMA,
  alternarColuna,
  configInicial,
  definirLargura,
  gravarVisoes,
  larguraDaColuna,
  lerVisoes,
  moverColuna,
  ordemCompleta,
  removerVisao,
  reordenar,
  salvarVisao,
  type ColunaGrid,
  type ConfigGrid,
  type Visao,
} from "./logica";

/** Largura da coluna em px: digitar vale ao sair do campo ou com Enter (digitando "1" a caminho de "120" não pode virar 60 no meio). */
export function CampoLargura({ titulo, valor, aoMudar }: { titulo: string; valor: number; aoMudar: (px: number) => void }) {
  const [texto, setTexto] = useState(String(valor));
  useEffect(() => setTexto(String(valor)), [valor]);
  const confirmar = () => {
    const px = Number(texto);
    if (Number.isFinite(px) && texto.trim() !== "") aoMudar(px);
    else setTexto(String(valor));
  };
  return (
    <span className="flex shrink-0 items-center gap-1 text-xs text-suave">
      <input
        type="number"
        inputMode="numeric"
        min={LARGURA_MINIMA}
        max={LARGURA_MAXIMA}
        aria-label={`Largura de ${titulo} em pixels`}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        onBlur={confirmar}
        onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), confirmar())}
        className="h-8 w-16 rounded-full border border-borda bg-fundo-suave px-2 text-center text-sm tabular-nums text-suave focus-visible:border-foco focus-visible:text-texto focus-visible:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
      px
    </span>
  );
}

type Painel = "agrupar" | "visoes" | "colunas";

const BOTAO = "inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-suave hover:bg-realce hover:text-texto aria-expanded:bg-realce aria-expanded:text-texto disabled:cursor-default";

interface Props<T> {
  /** Identifica a grid para guardar as visões salvas. */
  chave: string;
  colunas: ColunaGrid<T>[];
  config: ConfigGrid;
  mudarConfig: (novo: (c: ConfigGrid) => ConfigGrid) => void;
  /** A coluna que agrupa as linhas agora. */
  grupo?: ColunaGrid<T>;
  aoAgrupar: (id: string | null) => void;
  /** O que uma visão nova guarda (a configuração mais a ordenação e os filtros de agora). */
  configAtual: () => ConfigGrid;
  aoAplicarVisao: (visao: Visao) => void;
  carregando: boolean;
  aoAtualizar: () => void;
  /** Abre a lista (com a busca e os filtros de agora) na pré-visualização de impressão. */
  aoExportar: () => void;
}

/** Os ícones do fim da barra: atualizar, agrupar, visualizações salvas e colunas. */
export function OpcoesDaGrid<T>({ chave, colunas, config, mudarConfig, grupo, aoAgrupar, configAtual, aoAplicarVisao, carregando, aoAtualizar, aoExportar }: Props<T>) {
  const [painel, setPainel] = useState<Painel | null>(null);
  // O ícone gira enquanto consulta e, mesmo que a resposta chegue antes, termina a volta que começou.
  const [girando, setGirando] = useState(false);
  useEffect(() => {
    if (carregando) setGirando(true);
  }, [carregando]);
  const [visoes, setVisoes] = useState<Visao[]>(() => lerVisoes(chave));
  const [nomeDaVisao, setNomeDaVisao] = useState("");
  const [arrastando, setArrastando] = useState<string | null>(null);
  const agrupaveis = colunas.filter((c) => c.agrupavel && c.ordenavel);
  const ordemTodas = ordemCompleta(colunas, config);
  const fechar = () => setPainel(null);

  function guardar(novas: Visao[]) {
    setVisoes(novas);
    gravarVisoes(chave, novas);
  }

  const botao = (rotulo: string, dica: string, icone: ReactNode, nome: Painel) => (
    <button type="button" className={BOTAO} aria-label={rotulo} aria-expanded={painel === nome} title={dica} onClick={() => setPainel((p) => (p === nome ? null : nome))}>
      {icone}
    </button>
  );

  return (
    <>
      <button type="button" className={BOTAO} aria-label="Atualizar" title="Consultar de novo com os filtros atuais" disabled={carregando} onClick={aoAtualizar}>
        <IconeAtualizar
          width={18}
          height={18}
          className={cn(girando && "animate-spin motion-reduce:animate-none")}
          onAnimationIteration={() => {
            if (!carregando) setGirando(false);
          }}
        />
      </button>
      <button type="button" className={BOTAO} aria-label="Imprimir ou exportar" title="Imprimir, PDF, Excel ou CSV" onClick={aoExportar}>
        <IconeExportar width={18} height={18} />
      </button>
      {agrupaveis.length > 0 && (
        <Popover aberto={painel === "agrupar"} aoFechar={fechar} titulo="Agrupar por" gatilho={botao("Agrupar", grupo ? `Agrupado por ${grupo.titulo}` : "Agrupar linhas", <IconeAgrupar width={18} height={18} className={cn(grupo && "text-primaria")} />, "agrupar")}>
          <ul className="flex flex-col" role="radiogroup" aria-label="Agrupar por">
            {[{ id: null as string | null, titulo: "Sem agrupamento" }, ...agrupaveis].map((opcao) => (
              <li key={opcao.id ?? "nenhum"} className="border-b border-borda last:border-b-0">
                <button
                  type="button"
                  role="radio"
                  aria-checked={(grupo?.id ?? null) === opcao.id}
                  className="flex w-full cursor-pointer items-center gap-3 py-2.5 text-left text-sm"
                  onClick={() => {
                    aoAgrupar(opcao.id);
                    fechar();
                  }}
                >
                  <span aria-hidden="true" className={cn("inline-flex size-5 shrink-0 items-center justify-center rounded-full border border-borda-forte", (grupo?.id ?? null) === opcao.id && "border-marca bg-marca")}>
                    {(grupo?.id ?? null) === opcao.id && <span className="size-2 rounded-full bg-primaria-texto" />}
                  </span>
                  {opcao.titulo}
                </button>
              </li>
            ))}
          </ul>
        </Popover>
      )}
      <Popover
        aberto={painel === "visoes"}
        aoFechar={fechar}
        titulo="Visualizações salvas"
        gatilho={botao("Visualizações", "Visualizações salvas", <IconeOlho width={18} height={18} />, "visoes")}
        rodape={
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              guardar(salvarVisao(visoes, nomeDaVisao, configAtual()));
              setNomeDaVisao("");
            }}
          >
            <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-suave">
              Nome da visualização
              <Input value={nomeDaVisao} onChange={(e) => setNomeDaVisao(e.target.value)} />
            </label>
            <Button type="submit" aria-label="Salvar visualização" className="shrink-0 px-3" motivoDesabilitado={nomeDaVisao.trim() ? undefined : "Dê um nome à visualização."} dica="fim">
              <IconeSalvar width={18} height={18} />
            </Button>
          </form>
        }
      >
        {visoes.length === 0 ? (
          <p className="py-2 text-sm text-suave">Nenhuma visualização salva.</p>
        ) : (
          <ul className="flex flex-col">
            {visoes.map((visao) => (
              <li key={visao.nome} className="flex items-center gap-1 border-b border-borda last:border-b-0">
                <button type="button" className="min-w-0 flex-1 cursor-pointer truncate rounded-padrao px-1 py-2.5 text-left text-sm hover:text-tinta" onClick={() => (aoAplicarVisao(visao), fechar())}>
                  {visao.nome}
                </button>
                <button
                  type="button"
                  aria-label={`Excluir a visualização ${visao.nome}`}
                  title="Excluir"
                  className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-suave hover:text-perigo"
                  onClick={() => guardar(removerVisao(visoes, visao.nome))}
                >
                  <IconeLixeira width={16} height={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Popover>
      <Popover
        aberto={painel === "colunas"}
        aoFechar={fechar}
        titulo="Configurar colunas"
        gatilho={botao("Colunas", "Colunas", <IconeColunas width={18} height={18} />, "colunas")}
        rodape={
          <div className="flex gap-2">
            <Button
              variante="contorno"
              className="flex-1 gap-2 px-2 [&_svg]:size-4"
              onClick={() => {
                const padrao = configInicial(colunas);
                mudarConfig((c) => ({ ...c, ordemColunas: padrao.ordemColunas, ocultas: padrao.ocultas, larguras: {} }));
              }}
            >
              <IconeRestaurar />
              Restaurar padrão
            </Button>
            <Button className="flex-1 gap-2 px-2 [&_svg]:size-4" onClick={fechar}>
              <IconeSalvar />
              Concluir
            </Button>
          </div>
        }
      >
        <ul className="flex flex-col">
          {ordemTodas.map((id, indice) => {
            const coluna = colunas.find((c) => c.id === id)!;
            return (
              <li
                key={id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = "move";
                  setArrastando(id);
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (arrastando && arrastando !== id) mudarConfig((c) => ({ ...c, ordemColunas: reordenar(ordemTodas, arrastando, indice) }));
                  setArrastando(null);
                }}
                onDragEnd={() => setArrastando(null)}
                className={cn("flex items-center gap-2 border-b border-borda last:border-b-0", arrastando === id && "opacity-40")}
              >
                <button
                  type="button"
                  aria-label={`Mover ${coluna.titulo} (setas para cima e para baixo)`}
                  title="Arraste para mudar a ordem"
                  className="inline-flex size-7 shrink-0 cursor-grab items-center justify-center rounded-padrao text-suave hover:text-texto active:cursor-grabbing"
                  onKeyDown={(e) => {
                    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                      e.preventDefault();
                      mudarConfig((c) => ({ ...c, ordemColunas: moverColuna(ordemTodas, id, e.key === "ArrowUp" ? -1 : 1) }));
                    }
                  }}
                >
                  <IconeArrastar />
                </button>
                <label className="flex flex-1 cursor-pointer items-center gap-3 py-2.5 text-sm">
                  <input type="checkbox" className="peer sr-only" checked={!config.ocultas.includes(id)} onChange={() => mudarConfig((c) => ({ ...c, ocultas: alternarColuna(c.ocultas, id, ordemTodas) }))} />
                  <span
                    aria-hidden="true"
                    className="inline-flex size-5 shrink-0 items-center justify-center rounded-full border border-borda-forte text-transparent transition-colors peer-checked:border-marca peer-checked:bg-marca peer-checked:text-primaria-texto peer-focus-visible:shadow-[0_0_0_2px_var(--cartao),0_0_0_4px_var(--foco)]"
                  >
                    <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m5 12.5 4.5 4.5L19 7.5" />
                    </svg>
                  </span>
                  {coluna.titulo}
                </label>
                <CampoLargura titulo={coluna.titulo} valor={larguraDaColuna(coluna, config)} aoMudar={(px) => mudarConfig((c) => definirLargura(c, id, px))} />
              </li>
            );
          })}
        </ul>
      </Popover>
    </>
  );
}
