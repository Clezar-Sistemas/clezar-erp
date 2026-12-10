import { useState, type ReactNode } from "react";
import { GaleriaDeFotos } from "@/shared/ui/GaleriaDeFotos";
import { IconeFechar } from "@/shared/ui/icones";
import { cn } from "@/shared/lib/utils";
import { carregarFotosDoProduto } from "./fotos";
import { MiniaturaDoProduto } from "./MiniaturaDoProduto";

interface Props {
  imagemUrl?: string | null;
  /** Com a foto e o produto, clicar na foto abre todas as fotos dele. */
  produtoId?: string;
  nome: string;
  referencia: string;
  tamanho: string;
  /** Como o item se chama para leitores de tela e nos rótulos dos botões ("R1 P"). */
  rotuloAcessivel: string;
  quantidade: number;
  aoMudarQuantidade: (quantidade: number) => void;
  /** A quantidade passou do saldo: a pílula da quantidade fica com a borda vermelha (o aviso em si vai por toast). */
  semSaldo?: boolean;
  /** Campos e valores do meio do cartão (preço, desconto...), antes do total. */
  children?: ReactNode;
  total: ReactNode;
  totalNegativo?: boolean;
  aoRemover: () => void;
  /** Uma linha própria embaixo do cartão (a observação da peça). */
  rodape?: ReactNode;
}

const MAXIMO = 99_999;

/**
 * Um item do carrinho (venda, encomenda, ficha) como cartão: a foto, o nome com a referência e o tamanho em chips, a quantidade com
 * − e +, o que mais se edita, o total e o botão de remover. Os rótulos acessíveis são os mesmos da antiga tabela.
 */
export function ItemDoCarrinho({ imagemUrl = null, produtoId, nome, referencia, tamanho, rotuloAcessivel, quantidade, aoMudarQuantidade, semSaldo, children, total, totalNegativo, aoRemover, rodape }: Props) {
  const [vendoFotos, setVendoFotos] = useState(false);
  const mudar = (q: number) => aoMudarQuantidade(Math.max(0, Math.min(MAXIMO, q)));
  const botao = "inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full bg-realce text-base leading-none transition-colors hover:bg-borda-forte focus-visible:outline-2 focus-visible:outline-foco";
  return (
    <li className="surgir flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border border-borda bg-cartao p-3 transition-colors hover:border-borda-forte">
      {imagemUrl && produtoId ? (
        <>
          <button type="button" aria-label={`Ver as fotos de ${referencia}`} title="Ver as fotos" className="shrink-0 cursor-zoom-in self-center rounded-2xl transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-foco" onClick={() => setVendoFotos(true)}>
            <MiniaturaDoProduto url={imagemUrl} className="size-20 rounded-2xl" />
          </button>
          {vendoFotos && <GaleriaDeFotos produtoId={produtoId} referencia={referencia} fotoInicial={imagemUrl} carregarFotos={carregarFotosDoProduto} aoFechar={() => setVendoFotos(false)} />}
        </>
      ) : (
        <MiniaturaDoProduto url={imagemUrl} className="size-20 self-center rounded-2xl" />
      )}
      <span className="min-w-40 flex-1 self-center truncate text-lg font-medium">{nome}</span>
      <div className="flex flex-col gap-1 text-[0.6875rem] text-suave">
        Referência
        <span className="flex h-9 items-center text-sm text-texto">
          <span className="rounded-full bg-fundo-suave px-2.5 py-1">{referencia}</span>
        </span>
      </div>
      <div className="flex flex-col gap-1 text-[0.6875rem] text-suave">
        Tamanho
        <span className="flex h-9 items-center text-sm">
          <span className="rounded-full bg-[color-mix(in_oklab,var(--primaria)_14%,transparent)] px-2.5 py-1 font-medium text-tinta">{tamanho}</span>
        </span>
      </div>
      <div className="flex flex-col gap-1 text-[0.6875rem] text-suave">
        Quantidade
        <div className={cn("flex h-9 items-center gap-1 rounded-full border bg-campo p-1", semSaldo ? "border-perigo" : "border-borda-campo")}>
          <button type="button" className={botao} aria-label={`Diminuir ${rotuloAcessivel}`} onClick={() => mudar(quantidade - 1)}>
            −
          </button>
          <input
            data-compacto=""
            aria-label={`Quantidade de ${rotuloAcessivel}`}
            inputMode="numeric"
            autoComplete="off"
            className="h-6 w-11 bg-transparent text-center text-sm tabular-nums focus-visible:outline-none"
            value={String(quantidade)}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => mudar(Number.parseInt(e.target.value.replace(/\D/g, ""), 10) || 0)}
          />
          <button type="button" className={botao} aria-label={`Aumentar ${rotuloAcessivel}`} onClick={() => mudar(quantidade + 1)}>
            +
          </button>
        </div>
      </div>
      {children}
      <div className="flex w-28 flex-col items-end gap-1 text-[0.6875rem] text-suave">
        Total
        <span className={cn("flex h-9 items-center text-base font-medium tabular-nums text-texto", totalNegativo && "text-perigo")}>{total}</span>
      </div>
      <button type="button" className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-suave transition-colors hover:bg-realce hover:text-perigo focus-visible:outline-2 focus-visible:outline-foco" aria-label={`Remover ${rotuloAcessivel}`} title="Remover" onClick={aoRemover}>
        <IconeFechar className="size-4" />
      </button>
      {rodape && <div className="basis-full">{rodape}</div>}
    </li>
  );
}

/** Um campo pequeno com rótulo em cima, para o meio do cartão (preço, desconto). */
export function CampoDoItem({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <label className="flex w-32 flex-col gap-1 text-[0.6875rem] text-suave [&_input]:h-9 [&_input]:rounded-xl [&_input]:text-sm [&_input]:text-texto">
      {rotulo}
      {children}
    </label>
  );
}
