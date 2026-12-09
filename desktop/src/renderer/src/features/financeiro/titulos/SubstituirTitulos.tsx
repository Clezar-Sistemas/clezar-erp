import { useMemo, useState } from "react";
import { CampoDeData } from "@/shared/inputs/CampoDeData";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Combobox } from "@/shared/ui/combobox";
import { Dialogo } from "@/shared/ui/Dialogo";
import { Campo } from "@/shared/ui/Campo";
import { IconeFechar, IconeMais } from "@/shared/ui/icones";
import { useNotificar } from "@/shared/ui/Toasts";
import { CampoMoeda } from "@/shared/inputs/CampoMoeda";
import { centavosParaDecimal } from "@/shared/inputs/dinheiro";
import { formatarData } from "@/shared/lib/formatos";
import { useOpcoesDoCadastro } from "@/shared/form/useOpcoesDoCadastro";
import { cn } from "@/shared/lib/utils";
import { carregarOperadoras } from "@/features/financeiro/operadoras/api";
import { substituirTitulos, type ContaAReceber } from "./api";
import { centavosDoValor, devedorDoTitulo, dividirEmParcelas, hojeEmTexto, reais, type NovoDaSubstituicao } from "./valores";

interface Props {
  /** Os títulos escolhidos para trocar; nulo fecha o diálogo. */
  titulos: ContaAReceber[] | null;
  aoFechar: () => void;
  /** Depois de substituir: a lista se atualiza e a seleção se limpa. */
  aoSubstituido: () => void;
}

/** Os campos só existem enquanto há títulos escolhidos: cada substituição começa do zero. */
export function SubstituirTitulos(props: Props) {
  return props.titulos ? <FormularioDaSubstituicao {...props} titulos={props.titulos} /> : null;
}

interface LinhaNova extends NovoDaSubstituicao {
  chave: string;
}

const nova = (n: NovoDaSubstituicao): LinhaNova => ({ ...n, chave: crypto.randomUUID() });

/**
 * Troca os títulos escolhidos (todos da mesma pessoa) por um ou mais títulos novos. Os trocados ficam como Substituído, sem baixa nem lançamento
 * no extrato. Se os novos somam mais que o saldo, a diferença é juros; se somam menos, é desconto. Com uma operadora escolhida, ela passa a dever
 * os títulos novos (o cliente deixa de dever).
 */
function FormularioDaSubstituicao({ titulos, aoFechar, aoSubstituido }: Props & { titulos: ContaAReceber[] }) {
  const notificar = useNotificar();
  const saldo = titulos.reduce((soma, t) => soma + centavosDoValor(t.saldo), 0);
  const primeiroVencimento = useMemo(() => [...titulos].map((t) => t.vencimento).sort()[0]!, [titulos]);
  const [linhas, setLinhas] = useState<LinhaNova[]>(() => [nova({ valor: saldo, vencimento: primeiroVencimento })]);
  // O que a pessoa está digitando em "Parcelas"; nulo, o campo mostra quantos títulos há.
  const [quantidade, setQuantidade] = useState<string | null>(null);
  const [operadoraId, setOperadoraId] = useState("");
  const [observacao, setObservacao] = useState("");
  const [salvando, setSalvando] = useState(false);
  const operadoras = useOpcoesDoCadastro(carregarOperadoras, "", null, "financeiro/operadoras", "as operadoras");

  const totalNovo = linhas.reduce((soma, l) => soma + l.valor, 0);
  const diferenca = totalNovo - saldo;
  const mesmaPessoa = new Set(titulos.map(devedorDoTitulo)).size === 1;
  const pessoa = titulos[0]!.pessoa;

  const motivoDeNaoSubstituir = !mesmaPessoa ? "Os títulos escolhidos precisam ser da mesma pessoa."
    : linhas.length === 0 ? "Informe pelo menos um título novo."
    : linhas.some((l) => l.valor <= 0) ? "Todo título novo precisa de valor maior que zero."
    : linhas.some((l) => l.vencimento === "") ? "Informe o vencimento de todos os títulos novos."
    : undefined;

  /** Divide o saldo em n títulos iguais, mês a mês a partir do primeiro vencimento que está na tela. */
  function dividir(n: number) {
    setLinhas(dividirEmParcelas(saldo, n, linhas[0]?.vencimento || primeiroVencimento).map(nova));
  }

  async function substituir() {
    if (motivoDeNaoSubstituir || salvando) return;
    setSalvando(true);
    try {
      const resultado = await substituirTitulos({
        data: hojeEmTexto(),
        titulosIds: titulos.map((t) => t.id),
        novos: linhas.map((l) => ({ valor: centavosParaDecimal(l.valor), vencimento: l.vencimento, descricao: null })),
        operadoraId: operadoraId === "" ? null : operadoraId,
        observacao: observacao.trim() || null,
      });
      if (!resultado.ok) {
        notificar({ tipo: "erro", texto: Object.values(resultado.campos ?? {})[0] ?? resultado.erro ?? "Não foi possível substituir os títulos." });
        return;
      }
      notificar({ tipo: "sucesso", texto: `${resultado.registro.referencia}: ${titulos.length} título(s) trocado(s) por ${linhas.length}.` });
      aoSubstituido();
      aoFechar();
    } finally {
      setSalvando(false);
    }
  }

  // Altura fixa nas duas listas: a janela não muda de tamanho com a quantidade de títulos (a lista rola).
  const coluna = "flex min-w-0 flex-col rounded-2xl border border-borda";
  const cabecalho = "flex h-14 shrink-0 items-center justify-between gap-2 border-b border-borda px-4";
  const rodapeDaColuna = "flex h-12 shrink-0 items-center justify-between border-t border-borda px-4 text-sm";

  return (
    <Dialogo aberto aoFechar={aoFechar} titulo="Substituir títulos" largura="max-w-4xl">
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void substituir();
        }}
      >
        <p className="truncate text-sm text-suave">{mesmaPessoa ? pessoa : "Pessoas diferentes"}</p>

        <div className="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <section aria-label="Antes" className={cn(coluna, "bg-fundo-suave")}>
            <div className={cabecalho}>
              <h3 className="text-sm font-medium">Antes</h3>
              <span className="text-xs text-suave">{titulos.length} título(s)</span>
            </div>
            <ul className="h-72 overflow-auto p-2 text-sm">
              {titulos.map((t) => (
                <li key={t.id} className="flex h-11 items-center justify-between gap-3 px-2">
                  <span className="min-w-0 truncate">
                    {t.referencia} <span className="text-suave">· {formatarData(t.vencimento)}</span>
                  </span>
                  <span className="shrink-0 tabular-nums">{reais(t.saldo)}</span>
                </li>
              ))}
            </ul>
            <p className={rodapeDaColuna}>
              <span className="text-suave">Total</span>
              <strong className="tabular-nums">{reais(saldo / 100)}</strong>
            </p>
          </section>

          <section aria-label="Depois" className={coluna}>
            <div className={cabecalho}>
              <h3 className="text-sm font-medium">Depois</h3>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-2 text-xs text-suave">
                  Parcelas
                  <Input
                    data-compacto=""
                    inputMode="numeric"
                    autoComplete="off"
                    className="h-9 w-16 rounded-xl text-center tabular-nums"
                    value={quantidade ?? String(linhas.length)}
                    onFocus={(e) => e.currentTarget.select()}
                    onBlur={() => setQuantidade(null)}
                    onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                    onChange={(e) => {
                      const texto = e.target.value.replace(/\D/g, "").slice(0, 2);
                      setQuantidade(texto);
                      const n = Number(texto);
                      if (n >= 1 && n <= 60) dividir(n);
                    }}
                  />
                </label>
                <Button
                  type="button"
                  variante="contorno"
                  tamanho="pequeno"
                  className="gap-1.5"
                  onClick={() => {
                    setQuantidade(null);
                    setLinhas((c) => [...c, nova({ valor: 0, vencimento: c[c.length - 1]?.vencimento ?? primeiroVencimento })]);
                  }}
                >
                  <IconeMais className="size-4" />
                  Adicionar título
                </Button>
              </div>
            </div>
            <ul className="h-72 overflow-auto p-2">
              {linhas.map((l, i) => (
                <li key={l.chave} className="grid h-14 grid-cols-[1.5rem_minmax(0,1fr)_minmax(0,1fr)_2.25rem] items-center gap-2 px-1">
                  <span className="text-sm tabular-nums text-suave">{i + 1}</span>
                  <CampoMoeda aria-label={`Valor do título novo ${i + 1}`} valor={l.valor} aoMudar={(valor) => setLinhas((c) => c.map((x) => (x.chave === l.chave ? { ...x, valor } : x)))} />
                  <CampoDeData aria-label={`Vencimento do título novo ${i + 1}`} value={l.vencimento} onChange={(e) => setLinhas((c) => c.map((x) => (x.chave === l.chave ? { ...x, vencimento: e.target.value } : x)))} />
                  <Button
                    type="button"
                    variante="fantasma"
                    className="size-9 px-0 text-suave"
                    aria-label={`Remover o título novo ${i + 1}`}
                    title="Remover"
                    disabled={linhas.length === 1}
                    onClick={() => {
                      setQuantidade(null);
                      setLinhas((c) => c.filter((x) => x.chave !== l.chave));
                    }}
                  >
                    <IconeFechar className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>
            <p className={rodapeDaColuna} aria-live="polite">
              <span className="text-suave">Total</span>
              <span className="flex items-center gap-2">
                {diferenca !== 0 && (
                  <span className={cn("rounded-full bg-fundo-suave px-2.5 py-0.5 text-xs font-medium tabular-nums", diferenca > 0 ? "text-alerta" : "text-sucesso")}>
                    {diferenca > 0 ? `Juros ${reais(diferenca / 100)}` : `Desconto ${reais(-diferenca / 100)}`}
                  </span>
                )}
                <strong className="tabular-nums">{reais(totalNovo / 100)}</strong>
              </span>
            </p>
          </section>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Cobrar de" ajuda="Com uma operadora, ela passa a dever os novos títulos no lugar do cliente.">
            {(id) => <Combobox id={id} valor={operadoraId} aoMudar={setOperadoraId} opcoes={[{ valor: "", rotulo: pessoa }, ...operadoras.opcoes]} somenteDaLista vazioSemTexto={false} abrirParaCima />}
          </Campo>
          <Campo rotulo="Observação">{(id) => <Input id={id} maxLength={500} value={observacao} onChange={(e) => setObservacao(e.target.value)} />}</Campo>
        </div>

        <div className="flex justify-end gap-3">
          <Button type="button" variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" lado="acima" dica="fim" motivoDesabilitado={salvando ? "Substituindo..." : motivoDeNaoSubstituir}>
            {salvando ? "Substituindo..." : "Substituir"}
          </Button>
        </div>
      </form>
    </Dialogo>
  );
}
