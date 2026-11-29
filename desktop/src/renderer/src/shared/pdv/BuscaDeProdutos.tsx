import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/shared/ui/button";
import { Combobox } from "@/shared/ui/combobox";
import { Input, Label } from "@/shared/ui/campos";
import { IconeBusca, IconeMais } from "@/shared/ui/icones";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { cn } from "@/shared/lib/utils";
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
        .then((p) => !controle.signal.aborted && setProdutos(p))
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
    if (e.key === "Enter" && aberta && produtos?.[0]) {
      e.preventDefault();
      escolher(produtos[0]);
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
            <IconeBusca className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-suave" />
            <Input
              id={`${idDoTamanho}-produto`}
              ref={entrada}
              data-foco-inicial
              aria-label="Buscar produto"
              aria-expanded={aberta}
              autoComplete="off"
              className="pl-9"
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
          </div>
          {aberta && busca.trim() !== "" && (
            <div className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-auto rounded-padrao border border-borda bg-cartao p-1 shadow-cartao" onMouseDown={(e) => e.preventDefault()}>
              {produtos === null ? (
                <p className="px-3 py-2 text-sm text-suave">Buscando produtos...</p>
              ) : falhou ? (
                <p className="px-3 py-2 text-sm text-perigo">Não foi possível buscar os produtos.</p>
              ) : produtos.length === 0 ? (
                <p className="px-3 py-2 text-sm text-suave">Nenhum produto encontrado.</p>
              ) : (
                <ul>
                  {produtos.map((p) => {
                    const total = p.tamanhos.reduce((soma, t) => soma + Number(t.saldo), 0);
                    return (
                      <li key={p.produtoId}>
                        <button type="button" onClick={() => escolher(p)} className="flex w-full items-center justify-between gap-2 rounded-padrao px-3 py-2 text-left text-sm hover:bg-realce">
                          <span className="min-w-0 truncate">
                            <span className="font-medium">{p.referencia}</span> · {p.nome}
                          </span>
                          <span className={cn("shrink-0 text-xs tabular-nums", total <= 0 ? "text-perigo" : "text-suave")}>{total <= 0 ? "sem saldo" : `${total} pç`}</span>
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

        <Button type="button" className="size-10 px-0" aria-label="Adicionar item" lado="acima" motivoDesabilitado={motivoDeNaoAdicionar} onClick={adicionar}>
          <IconeMais />
        </Button>
      </div>

      {escolhido && <p className="text-xs text-suave">{escolhido.referencia} · {escolhido.nome} — {emReais(tipoDePreco === "Atacado" ? escolhido.precoAtacado : escolhido.precoVarejo)} a peça.</p>}
    </section>
  );
}
