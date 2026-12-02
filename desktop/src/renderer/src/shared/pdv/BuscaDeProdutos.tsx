import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/shared/ui/button";
import { Combobox } from "@/shared/ui/combobox";
import { Input, Label } from "@/shared/ui/campos";
import { IconeBusca, IconeMais } from "@/shared/ui/icones";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { cn } from "@/shared/lib/utils";
import { MiniaturaDoProduto } from "./MiniaturaDoProduto";
import type { ProdutoParaPdv } from "./tipos";

interface Props {
  /** O preço mostrado ao lado do produto escolhido. */
  tipoDePreco: "Varejo" | "Atacado";
  /** Só `destacarTamanhosSemEstoque` importa aqui. */
  destacarSemSaldo?: boolean;
  /** Busca os produtos por referência ou nome (a API é de cada feature; este componente só mostra). */
  buscar: (busca: string, sinal: AbortSignal) => Promise<ProdutoParaPdv[]>;
  aoAdicionar: (produto: ProdutoParaPdv, quantidades: Record<string, number>) => void;
}

const emReais = (valor: number | string) => formatarCentavos(Math.round(Number(valor) * 100));
const MAXIMO = 99_999;

/**
 * A linha de lançar um item: Produto (busca), Tamanho e Quantidade, mais o botão de adicionar. Enter no produto escolhe o primeiro
 * resultado e leva ao tamanho; escolhido o tamanho, o foco vai à quantidade; Enter na quantidade adiciona o item e volta à busca.
 * A grade de itens não aparece aqui: só o que está sendo lançado.
 */
export function BuscaDeProdutos({ tipoDePreco, destacarSemSaldo = true, buscar, aoAdicionar }: Props) {
  const [busca, setBusca] = useState("");
  const [produtos, setProdutos] = useState<ProdutoParaPdv[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [aberta, setAberta] = useState(false);
  const [ativo, setAtivo] = useState(0);
  const [escolhido, setEscolhido] = useState<ProdutoParaPdv | null>(null);
  const [tamanho, setTamanho] = useState("");
  const [quantidade, setQuantidade] = useState("1");
  const entrada = useRef<HTMLInputElement>(null);
  const campoDeQuantidade = useRef<HTMLInputElement>(null);
  const idDoTamanho = useRef(`tamanho-${Math.random().toString(36).slice(2)}`).current;

  // Busca com pausa; resposta de uma digitação antiga nunca sobrescreve a mais nova.
  useEffect(() => {
    const controle = new AbortController();
    setFalhou(false);
    const espera = setTimeout(() => {
      buscar(busca, controle.signal)
        .then((p) => {
          if (controle.signal.aborted) return;
          setProdutos(p);
          setAtivo(0);
        })
        .catch(() => !controle.signal.aborted && (setProdutos([]), setFalhou(true)));
    }, busca === "" ? 0 : 250);
    return () => {
      clearTimeout(espera);
      controle.abort();
    };
  }, [busca, buscar]);

  function escolher(produto: ProdutoParaPdv) {
    setEscolhido(produto);
    setBusca(`${produto.referencia} · ${produto.nome}`);
    setAberta(false);
    // Produto de um tamanho só (ou único): já vem escolhido, e o foco vai direto à quantidade.
    const unico = produto.tamanhos.length === 1 ? produto.tamanhos[0]!.tamanho : "";
    setTamanho(unico);
    setQuantidade("1");
    requestAnimationFrame(() => (unico ? campoDeQuantidade.current : document.getElementById(idDoTamanho))?.focus());
  }

  const quantidadeNumerica = Math.min(MAXIMO, Number.parseInt(quantidade, 10) || 0);
  const motivoDeNaoAdicionar = !escolhido ? "Escolha o produto." : tamanho === "" ? "Escolha o tamanho." : quantidadeNumerica <= 0 ? "Informe a quantidade." : undefined;

  function adicionar() {
    if (!escolhido || motivoDeNaoAdicionar) return;
    aoAdicionar(escolhido, { [tamanho]: quantidadeNumerica });
    setEscolhido(null);
    setBusca("");
    setTamanho("");
    setQuantidade("1");
    entrada.current?.focus();
  }

  function aoApertar(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") setAberta(false);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      // Com a lista fechada, a seta abre e mostra os produtos (sem texto, os primeiros).
      if (!aberta) return setAberta(true);
      const total = produtos?.length ?? 0;
      if (total > 0) setAtivo((i) => (e.key === "ArrowDown" ? (i + 1) % total : (i - 1 + total) % total));
    }
    if (e.key === "Enter" && aberta && produtos?.[ativo]) {
      e.preventDefault();
      escolher(produtos[ativo]);
    }
  }

  const opcoesDeTamanho =
    escolhido?.tamanhos.map((t) => {
      const saldo = Number(t.saldo);
      return {
        valor: t.tamanho,
        rotulo: t.tamanho,
        conteudo: (
          <span className="flex w-full items-center justify-between gap-3">
            {t.tamanho}
            <span className={cn("text-xs tabular-nums", saldo <= 0 ? (destacarSemSaldo ? "text-perigo" : "text-suave") : "text-suave")}>{saldo <= 0 ? "sem saldo" : `${saldo} pç`}</span>
          </span>
        ),
      };
    }) ?? [];

  return (
    <section aria-label="Lançar item" className="flex flex-col gap-2">
      <div className="grid grid-cols-[minmax(0,1fr)_9rem_6rem_auto] items-end gap-3 max-sm:grid-cols-2">
        <div className="relative flex flex-col gap-1.5 max-sm:col-span-2">
          <Label htmlFor={`${idDoTamanho}-produto`} className="text-xs font-bold uppercase tracking-wide text-suave">Produto</Label>
          <div className="relative">
            {escolhido ? (
              <MiniaturaDoProduto url={escolhido.imagemUrl} className="pointer-events-none absolute left-2 top-1/2 z-[1] size-8 -translate-y-1/2 rounded-lg" />
            ) : (
              <IconeBusca className="pointer-events-none absolute left-3.5 top-1/2 z-[1] size-[1.125rem] -translate-y-1/2 text-suave" />
            )}
            <Input
              id={`${idDoTamanho}-produto`}
              ref={entrada}
              data-foco-inicial
              aria-label="Buscar produto"
              aria-expanded={aberta}
              autoComplete="off"
              className={escolhido ? "pl-12 pr-36" : "pl-11"}
              value={busca}
              // Clicar no campo não lista nada: a lista abre quando a pessoa começa a digitar.
              onFocus={(e) => {
                if (escolhido) e.currentTarget.select();
              }}
              onBlur={() => setAberta(false)}
              onChange={(e) => {
                setBusca(e.target.value);
                setEscolhido(null);
                setTamanho("");
                setAberta(true);
              }}
              onKeyDown={aoApertar}
            />
            {escolhido && (
              <span className="pointer-events-none absolute right-3 top-1/2 z-[1] flex -translate-y-1/2 items-baseline gap-1 rounded-full bg-[color-mix(in_oklab,var(--primaria)_14%,transparent)] px-2.5 py-0.5 text-xs font-medium tabular-nums text-tinta">
                {emReais(tipoDePreco === "Atacado" ? escolhido.precoAtacado : escolhido.precoVarejo)}
                <span className="font-normal text-suave">a peça</span>
              </span>
            )}
          </div>
          {aberta && (
            <div className="absolute inset-x-0 top-full z-20 mt-1.5 max-h-80 overflow-auto rounded-2xl border border-borda bg-cartao p-1.5 shadow-cartao" onMouseDown={(e) => e.preventDefault()}>
              {produtos === null ? (
                <p className="px-3 py-2 text-sm text-suave">Buscando produtos...</p>
              ) : falhou ? (
                <p className="px-3 py-2 text-sm text-perigo">Não foi possível buscar os produtos.</p>
              ) : produtos.length === 0 ? (
                <p className="px-3 py-2 text-sm text-suave">Nenhum produto encontrado.</p>
              ) : (
                <ul>
                  {produtos.map((p, indice) => {
                    const total = p.tamanhos.reduce((soma, t) => soma + Number(t.saldo), 0);
                    const preco = emReais(tipoDePreco === "Atacado" ? p.precoAtacado : p.precoVarejo);
                    return (
                      <li key={p.produtoId}>
                        <button type="button" aria-label={`${p.referencia} · ${p.nome}, ${preco}, ${total <= 0 ? "sem saldo" : `${total} peças`}`} onClick={() => escolher(p)} onMouseEnter={() => setAtivo(indice)} ref={indice === ativo ? (el) => el?.scrollIntoView?.({ block: "nearest" }) : undefined} className={cn("flex w-full items-center gap-3 rounded-xl p-2 text-left text-sm transition-colors", indice === ativo && "bg-realce")}>
                          <MiniaturaDoProduto url={p.imagemUrl} className="size-12" />
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate font-medium">{p.nome}</span>
                            <span className="truncate text-xs text-suave">
                              {p.referencia} · {p.tamanhos.map((t) => t.tamanho).join(" ")}
                            </span>
                          </span>
                          <span className="flex shrink-0 flex-col items-end">
                            <span className="font-medium tabular-nums">{preco}</span>
                            <span className={cn("text-xs tabular-nums", total <= 0 ? "text-perigo" : "text-suave")}>{total <= 0 ? "sem saldo" : `${total} pç`}</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor={idDoTamanho} className="text-xs font-bold uppercase tracking-wide text-suave">Tamanho</Label>
          <Combobox
            id={idDoTamanho}
            valor={tamanho}
            aoMudar={(v) => {
              setTamanho(v);
              requestAnimationFrame(() => campoDeQuantidade.current?.focus());
            }}
            opcoes={opcoesDeTamanho}
            desabilitado={!escolhido}
            somenteDaLista
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${idDoTamanho}-quantidade`} className="text-xs font-bold uppercase tracking-wide text-suave">Qtd.</Label>
          <Input
            id={`${idDoTamanho}-quantidade`}
            ref={campoDeQuantidade}
            inputMode="numeric"
            autoComplete="off"
            className="text-right tabular-nums"
            value={quantidade}
            disabled={!escolhido}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => setQuantidade(e.target.value.replace(/\D/g, "").slice(0, 5))}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                adicionar();
              }
            }}
          />
        </div>

        <Button type="button" className="size-[2.875rem] rounded-xl px-0" aria-label="Adicionar item" lado="acima" motivoDesabilitado={motivoDeNaoAdicionar} onClick={adicionar}>
          <IconeMais />
        </Button>
      </div>

    </section>
  );
}
