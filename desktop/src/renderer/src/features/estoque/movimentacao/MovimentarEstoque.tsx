import { useEffect, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input, Label } from "@/shared/ui/campos";
import { DicaDeAjuda } from "@/shared/ui/DicaDeAjuda";
import { Dialogo } from "@/shared/ui/Dialogo";
import { Carregando } from "@/shared/ui/Estados";
import { useNotificar } from "@/shared/ui/Toasts";
import { obterProduto, type ProdutoCompleto } from "@/features/estoque/produtos/api";
import { movimentarEstoque, type TipoDeMovimentacao } from "./api";

type TipoLancavel = Exclude<TipoDeMovimentacao, "EstoqueInicial">;

const TIPOS: { valor: TipoLancavel; rotulo: string; ajuda: string }[] = [
  { valor: "Entrada", rotulo: "Entrada", ajuda: "Soma ao saldo (compra, devolução, produção)." },
  { valor: "Saida", rotulo: "Saída", ajuda: "Tira do saldo (perda, consumo, saída manual)." },
  { valor: "Ajuste", rotulo: "Ajuste", ajuda: "Corrige o saldo: use + para somar e - para tirar. Explique o motivo." },
];

/** A variação digitada: só dígitos (e o sinal, no ajuste). Vazio ou inválido vale zero. */
export function lerVariacao(texto: string, tipo: TipoLancavel): number {
  const limpo = texto.trim();
  if (limpo === "" || limpo === "-" || limpo === "+") return 0;
  const n = Number.parseInt(limpo, 10);
  if (Number.isNaN(n)) return 0;
  // Em entrada e saída a quantidade é sempre positiva (o tipo dá o sentido); só o ajuste tem sinal.
  return tipo === "Ajuste" ? n : Math.abs(n);
}

interface Props {
  /** O produto a movimentar; nulo fecha o diálogo. */
  produtoId: string | null;
  aoFechar: () => void;
  /** Depois de lançar: o produto com os saldos novos. */
  aoMovimentar?: (produto: ProdutoCompleto) => void;
}

/** Lança entrada, saída ou ajuste de vários tamanhos de um produto de uma vez. */
export function MovimentarEstoque({ produtoId, aoFechar, aoMovimentar }: Props) {
  const notificar = useNotificar();
  const [produto, setProduto] = useState<ProdutoCompleto | null>(null);
  const [falhouAoCarregar, setFalhouAoCarregar] = useState(false);
  const [tipo, setTipo] = useState<TipoLancavel>("Entrada");
  const [observacao, setObservacao] = useState("");
  const [quantidades, setQuantidades] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    setProduto(null);
    setFalhouAoCarregar(false);
    setTipo("Entrada");
    setObservacao("");
    setQuantidades({});
    setErro(null);
    if (!produtoId) return;
    let atual = true;
    obterProduto(produtoId)
      .then(({ registro }) => {
        if (!atual) return;
        if (registro) setProduto(registro);
        else setFalhouAoCarregar(true);
      })
      .catch(() => atual && setFalhouAoCarregar(true));
    return () => {
      atual = false;
    };
  }, [produtoId]);

  const skus = produto?.skus ?? [];
  const itens = skus.map((s) => ({ skuId: s.id, quantidade: lerVariacao(quantidades[s.id] ?? "", tipo) })).filter((i) => i.quantidade !== 0);
  const faltaMotivo = tipo === "Ajuste" && observacao.trim() === "";
  const motivoDeNaoLancar = itens.length === 0 ? "Informe a quantidade de ao menos um tamanho." : faltaMotivo ? "Explique o motivo do ajuste." : undefined;

  async function lancar() {
    if (!produto || motivoDeNaoLancar || salvando) return;
    setSalvando(true);
    setErro(null);
    try {
      const resultado = await movimentarEstoque({ produtoId: produto.id, tipo, observacao: observacao.trim() === "" ? null : observacao.trim(), itens });
      if (resultado.ok) {
        notificar({ tipo: "sucesso", texto: "Estoque atualizado." });
        if (resultado.registro) aoMovimentar?.(resultado.registro);
        aoFechar();
        return;
      }
      setErro(resultado.campos?.itens ?? resultado.campos?.observacao ?? resultado.erro ?? "Não foi possível lançar a movimentação.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialogo aberto={produtoId !== null} aoFechar={aoFechar} titulo={produto ? `Movimentar estoque · ${produto.referencia}` : "Movimentar estoque"} largura="max-w-xl">
      {falhouAoCarregar ? (
        <p role="alert" className="text-sm text-perigo">Não foi possível carregar o produto.</p>
      ) : !produto ? (
        <Carregando rotulo="Carregando produto" linhas={2} />
      ) : (
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void lancar();
          }}
        >
          <p className="text-sm text-suave">{produto.nome}</p>

          <div role="group" aria-label="Tipo de movimentação" className="flex items-center gap-2">
            {TIPOS.map((t) => (
              <Button key={t.valor} type="button" variante={tipo === t.valor ? "primaria" : "fantasma"} aria-pressed={tipo === t.valor} onClick={() => setTipo(t.valor)}>
                {t.rotulo}
              </Button>
            ))}
            <DicaDeAjuda texto={TIPOS.find((t) => t.valor === tipo)!.ajuda} />
          </div>

          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-suave">
                <th className="py-1 font-medium">Tamanho</th>
                <th className="py-1 text-right font-medium">Saldo</th>
                <th className="w-28 py-1 text-right font-medium">{tipo === "Ajuste" ? "Variação" : "Quantidade"}</th>
                <th className="py-1 text-right font-medium">Fica</th>
              </tr>
            </thead>
            <tbody>
              {skus.map((s, i) => {
                const variacao = lerVariacao(quantidades[s.id] ?? "", tipo);
                const depois = Number(s.saldo) + (tipo === "Saida" ? -variacao : variacao);
                return (
                  <tr key={s.id} className="border-t border-borda">
                    <td className="py-1.5 font-medium">{s.tamanho}</td>
                    <td className="py-1.5 text-right tabular-nums">{s.saldo}</td>
                    <td className="py-1.5 text-right">
                      <Input
                        aria-label={`Quantidade do tamanho ${s.tamanho}`}
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder="0"
                        data-foco-inicial={i === 0 ? "" : undefined}
                        className="h-9 text-right tabular-nums"
                        value={quantidades[s.id] ?? ""}
                        onFocus={(e) => e.currentTarget.select()}
                        // Entrada e saída: só dígitos. Ajuste: aceita o sinal no começo.
                        onChange={(e) => setQuantidades((q) => ({ ...q, [s.id]: e.target.value.replace(tipo === "Ajuste" ? /(?!^[+-])\D/g : /\D/g, "") }))}
                      />
                    </td>
                    <td className={depois < 0 ? "py-1.5 text-right tabular-nums text-perigo" : "py-1.5 text-right tabular-nums"}>{variacao === 0 ? "" : depois}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="observacao-da-movimentacao" className="text-[0.8rem] text-suave">
              {tipo === "Ajuste" ? "Motivo" : "Observação (opcional)"}
            </Label>
            <Input id="observacao-da-movimentacao" maxLength={200} value={observacao} onChange={(e) => setObservacao(e.target.value)} placeholder={tipo === "Ajuste" ? "Ex.: contagem de inventário" : "Ex.: compra do fornecedor X"} />
          </div>

          {erro && (
            <p role="alert" className="rounded-padrao border border-perigo bg-perigo-suave px-3 py-2 text-sm text-perigo">
              {erro}
            </p>
          )}

          <div className="flex justify-end gap-3">
            <Button type="button" variante="fantasma" onClick={aoFechar}>
              Cancelar
            </Button>
            <Button type="submit" motivoDesabilitado={salvando ? "Lançando..." : motivoDeNaoLancar}>
              {salvando ? "Lançando..." : "Lançar"}
            </Button>
          </div>
        </form>
      )}
    </Dialogo>
  );
}
