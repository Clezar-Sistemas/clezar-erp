import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Input } from "@/shared/ui/campos";
import { Carregando } from "@/shared/ui/Estados";
import { CampoQuantidadePorTamanho } from "@/shared/inputs/CampoQuantidadePorTamanho";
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

/**
 * A busca do PDV: digita-se a referência ou o nome, Enter escolhe o primeiro, as quantidades por tamanho se digitam com Enter e, no
 * último tamanho, o produto entra no carrinho e o foco volta à busca. Os tamanhos sem saldo ficam destacados conforme a configuração.
 */
export function BuscaDeProdutos({ tipoDePreco, destacarSemSaldo = true, buscar, aoAdicionar }: Props) {
  const [busca, setBusca] = useState("");
  const [produtos, setProdutos] = useState<ProdutoParaPdv[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [escolhido, setEscolhido] = useState<ProdutoParaPdv | null>(null);
  const [quantidades, setQuantidades] = useState<Record<string, number>>({});
  const entrada = useRef<HTMLInputElement>(null);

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
    setQuantidades({});
  }

  function concluir() {
    if (!escolhido) return;
    if (Object.values(quantidades).some((q) => q > 0)) aoAdicionar(escolhido, quantidades);
    setEscolhido(null);
    setQuantidades({});
    setBusca("");
    entrada.current?.focus();
  }

  function aoApertar(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && produtos?.[0]) {
      e.preventDefault();
      escolher(produtos[0]);
    }
  }

  const destacar = destacarSemSaldo;

  return (
    <section aria-label="Buscar produtos" className="flex flex-col gap-3">
      <Input ref={entrada} data-foco-inicial aria-label="Buscar produto" placeholder="Referência ou nome do produto (Enter escolhe o primeiro)" value={busca} onChange={(e) => { setBusca(e.target.value); setEscolhido(null); }} onKeyDown={aoApertar} />

      {escolhido && (
        <div className="flex flex-col gap-2 rounded-padrao border border-borda bg-cartao p-3">
          <p className="text-sm font-medium">
            {escolhido.referencia} · {escolhido.nome} <span className="font-normal text-suave">({emReais(tipoDePreco === "Atacado" ? escolhido.precoAtacado : escolhido.precoVarejo)})</span>
          </p>
          <CampoQuantidadePorTamanho
            rotulo={`Quantidades de ${escolhido.referencia}`}
            tamanhos={escolhido.tamanhos.map((t) => t.tamanho)}
            valores={quantidades}
            aoMudar={(tamanho, quantidade) => setQuantidades((q) => ({ ...q, [tamanho]: quantidade }))}
            aoConcluir={concluir}
            autoFoco
            compacto
          />
          <p className="text-xs text-suave">
            Saldo:{" "}
            {escolhido.tamanhos.map((t) => (
              <span key={t.skuId} className={cn("mr-2", destacar && Number(t.saldo) <= 0 && "font-medium text-perigo")}>
                {t.tamanho} {Number(t.saldo)}
              </span>
            ))}
            · Enter no último tamanho põe no carrinho.
          </p>
        </div>
      )}

      {produtos === null ? (
        <Carregando rotulo="Buscando produtos" linhas={2} />
      ) : falhou ? (
        <p className="text-sm text-perigo">Não foi possível buscar os produtos.</p>
      ) : produtos.length === 0 ? (
        <p className="text-sm text-suave">Nenhum produto encontrado.</p>
      ) : (
        <ul className="grid max-h-56 grid-cols-1 gap-1.5 overflow-auto sm:grid-cols-2">
          {produtos.map((p) => {
            const total = p.tamanhos.reduce((soma, t) => soma + Number(t.saldo), 0);
            return (
              <li key={p.produtoId}>
                <button type="button" onClick={() => escolher(p)} className={cn("flex w-full items-center justify-between gap-2 rounded-padrao border border-borda px-3 py-2 text-left text-sm hover:bg-realce", escolhido?.produtoId === p.produtoId && "border-primaria")}>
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
    </section>
  );
}
