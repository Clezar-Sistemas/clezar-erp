import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/shared/ui/button";
import { Combobox } from "@/shared/ui/combobox";
import { Input, Label } from "@/shared/ui/campos";
import { DicaDeAjuda } from "@/shared/ui/DicaDeAjuda";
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
  /** Deixa lançar peça fora do cadastro: com o produto em branco, basta o tamanho (sugeridos aqui, ou outro digitado) e a quantidade. */
  semProduto?: { tamanhos: string[]; aoAdicionar: (tamanho: string, quantidade: number) => void };
}

const emReais = (valor: number | string) => formatarCentavos(Math.round(Number(valor) * 100));
const MAXIMO = 99_999;
/** As colunas da lista de resultados: referência, descrição, preço e estoque. */
const COLUNAS_DA_LISTA = "grid grid-cols-[5.5rem_minmax(0,1fr)_6rem_5rem] items-center gap-3";

/**
 * A linha de lançar um item: Produto (busca), Tamanho e Quantidade, mais o botão de adicionar. Enter no produto escolhe o primeiro
 * resultado e leva ao tamanho; escolhido o tamanho, o foco vai à quantidade; Enter na quantidade adiciona o item e volta à busca.
 * A grade de itens não aparece aqui: só o que está sendo lançado.
 */
export function BuscaDeProdutos({ tipoDePreco, destacarSemSaldo = true, buscar, aoAdicionar, semProduto }: Props) {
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
  // Texto digitado sem escolher um produto não vira peça fora do cadastro por engano: só com o campo em branco.
  const foraDoCadastro = semProduto !== undefined && !escolhido && busca.trim() === "";
  const motivoDeNaoAdicionar = !escolhido && !foraDoCadastro ? "Escolha o produto." : tamanho.trim() === "" ? "Escolha o tamanho." : quantidadeNumerica <= 0 ? "Informe a quantidade." : undefined;

  function adicionar() {
    if (motivoDeNaoAdicionar) return;
    if (escolhido) aoAdicionar(escolhido, { [tamanho]: quantidadeNumerica });
    else semProduto?.aoAdicionar(tamanho.trim(), quantidadeNumerica);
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

  /** O produto sob o cursor (ou o primeiro): a foto grande e os dados dele aparecem ao lado da lista. */
  const destaque = produtos?.[ativo] ?? null;

  const opcoesDeTamanho = foraDoCadastro
    ? semProduto.tamanhos.map((t) => ({ valor: t, rotulo: t }))
    : (escolhido?.tamanhos.map((t) => {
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
    }) ?? []);

  return (
    <section aria-label="Lançar item" className="flex flex-col gap-2">
      <div className="grid grid-cols-[minmax(0,1fr)_9rem_6rem_auto] items-end gap-3 max-sm:grid-cols-2">
        <div className="relative flex flex-col gap-1.5 max-sm:col-span-2">
          <span className="flex items-center gap-1.5">
            <Label htmlFor={`${idDoTamanho}-produto`} className="text-xs font-bold uppercase tracking-wide text-suave">Produto</Label>
            {semProduto && <DicaDeAjuda texto="Peça fora do cadastro? Deixe o produto em branco." />}
          </span>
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
              data-busca-de-produto=""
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
            <div className="absolute left-0 top-full z-20 mt-1.5 w-[min(56rem,calc(100vw-4rem))] overflow-hidden rounded-2xl border border-borda bg-cartao shadow-cartao" onMouseDown={(e) => e.preventDefault()}>
              {produtos === null ? (
                <p className="px-4 py-3 text-sm text-suave">Buscando produtos...</p>
              ) : falhou ? (
                <p className="px-4 py-3 text-sm text-perigo">Não foi possível buscar os produtos.</p>
              ) : produtos.length === 0 ? (
                <p className="px-4 py-3 text-sm text-suave">Nenhum produto encontrado.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_17rem]">
                  <div className="max-h-96 overflow-auto">
                    <div aria-hidden="true" className={cn(COLUNAS_DA_LISTA, "sticky top-0 z-[1] border-b border-borda bg-cartao px-3 py-2 text-xs text-suave")}>
                      <span>Ref.</span>
                      <span>Descrição</span>
                      <span className="text-right">Preço</span>
                      <span className="text-right">Estoque</span>
                    </div>
                    <ul>
                      {produtos.map((p, indice) => {
                        const total = p.tamanhos.reduce((soma, t) => soma + Number(t.saldo), 0);
                        const preco = emReais(tipoDePreco === "Atacado" ? p.precoAtacado : p.precoVarejo);
                        return (
                          <li key={p.produtoId}>
                            <button type="button" aria-label={`${p.referencia} · ${p.nome}, ${preco}, ${total <= 0 ? "sem saldo" : `${total} peças`}`} onClick={() => escolher(p)} onMouseEnter={() => setAtivo(indice)} ref={indice === ativo ? (el) => el?.scrollIntoView?.({ block: "nearest" }) : undefined} className={cn(COLUNAS_DA_LISTA, "w-full border-b border-borda px-3 py-2.5 text-left text-sm transition-colors last:border-b-0", indice === ativo && "bg-realce")}>
                              <span className="truncate font-medium tabular-nums">{p.referencia}</span>
                              <span className="flex min-w-0 flex-col">
                                <span className="truncate">{p.nome}</span>
                                <span className="truncate text-xs text-suave">{p.tamanhos.map((t) => t.tamanho).join(" · ")}</span>
                              </span>
                              <span className="text-right font-medium tabular-nums">{preco}</span>
                              <span className={cn("text-right text-xs tabular-nums", total <= 0 ? "text-perigo" : "text-suave")}>{total <= 0 ? "sem saldo" : `${total} pç`}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                  {destaque && (
                    <aside aria-label="Produto em destaque" className="hidden flex-col gap-3 border-l border-borda p-4 sm:flex">
                      <MiniaturaDoProduto url={destaque.imagemUrl} className="aspect-square w-full rounded-2xl" />
                      <div className="flex flex-col gap-0.5">
                        <p className="text-sm font-medium leading-snug">{destaque.nome}</p>
                        <p className="text-xs text-suave">Ref. {destaque.referencia}</p>
                      </div>
                      <dl className="grid grid-cols-2 gap-2 text-xs">
                        <div className={cn("rounded-xl border border-borda p-2", tipoDePreco === "Varejo" && "border-primaria")}>
                          <dt className="text-suave">Varejo</dt>
                          <dd className="text-sm font-semibold tabular-nums">{emReais(destaque.precoVarejo)}</dd>
                        </div>
                        <div className={cn("rounded-xl border border-borda p-2", tipoDePreco === "Atacado" && "border-primaria")}>
                          <dt className="text-suave">Atacado</dt>
                          <dd className="text-sm font-semibold tabular-nums">{emReais(destaque.precoAtacado)}</dd>
                        </div>
                      </dl>
                      <ul aria-label="Saldo por tamanho" className="flex flex-wrap gap-1.5">
                        {destaque.tamanhos.map((t) => {
                          const saldo = Number(t.saldo);
                          return (
                            <li key={t.skuId} className={cn("rounded-full border px-2.5 py-0.5 text-xs tabular-nums", saldo <= 0 ? (destacarSemSaldo ? "border-perigo text-perigo" : "border-borda text-suave") : "border-borda text-texto")}>
                              {t.tamanho} <span className="text-suave">· {saldo <= 0 ? "0" : saldo}</span>
                            </li>
                          );
                        })}
                      </ul>
                    </aside>
                  )}
                </div>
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
              // Fora do cadastro o tamanho pode ser digitado (um 52, por exemplo): o foco fica onde está.
              if (!foraDoCadastro) requestAnimationFrame(() => campoDeQuantidade.current?.focus());
            }}
            opcoes={opcoesDeTamanho}
            desabilitado={!escolhido && !foraDoCadastro}
            digitavel={foraDoCadastro}
            somenteDaLista={!foraDoCadastro}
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
            disabled={!escolhido && !foraDoCadastro}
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
