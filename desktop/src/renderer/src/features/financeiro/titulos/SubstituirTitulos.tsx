import { useMemo, useState } from "react";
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
  const [partes, setPartes] = useState("2");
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

  function dividir() {
    const n = Math.min(60, Math.max(1, Number.parseInt(partes, 10) || 1));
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

  return (
    <Dialogo aberto aoFechar={aoFechar} titulo="Substituir títulos" largura="max-w-3xl">
      <form
        className="flex flex-col gap-5"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void substituir();
        }}
      >
        <section aria-label="Títulos que saem" className="flex flex-col gap-2">
          <h3 className="text-[0.8125rem] font-medium text-suave">
            Saem {titulos.length} título(s) de {pessoa}
          </h3>
          <ul className="flex max-h-40 flex-col gap-1 overflow-auto rounded-2xl border border-borda p-2 text-sm">
            {titulos.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 rounded-xl px-2 py-1">
                <span>
                  {t.referencia} · vence {formatarData(t.vencimento)}
                  {Number(t.totalDeParcelas) > 1 ? ` · parcela ${t.parcela}/${t.totalDeParcelas}` : ""}
                </span>
                <span className="tabular-nums">{reais(t.saldo)}</span>
              </li>
            ))}
          </ul>
          <p className="flex justify-between text-sm">
            <span className="text-suave">Saldo que passa para os novos</span>
            <strong className="tabular-nums">{reais(saldo / 100)}</strong>
          </p>
        </section>

        <section aria-label="Títulos que entram" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h3 className="text-[0.8125rem] font-medium text-suave">Entram {linhas.length} título(s)</h3>
            <div className="flex items-end gap-2">
              <Campo rotulo="Dividir em" className="flex w-24 flex-col gap-1.5">
                {(id) => <Input id={id} inputMode="numeric" autoComplete="off" className="text-right tabular-nums" value={partes} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setPartes(e.target.value.replace(/\D/g, "").slice(0, 2))} />}
              </Campo>
              <Button type="button" variante="contorno" onClick={dividir}>
                Dividir igualmente
              </Button>
            </div>
          </div>
          <ul className="flex flex-col gap-2">
            {linhas.map((l, i) => (
              <li key={l.chave} className="flex flex-wrap items-end gap-3 rounded-2xl border border-borda p-3">
                <span className="flex h-[2.875rem] w-6 items-center text-sm text-suave tabular-nums">{i + 1}</span>
                <Campo rotulo="Valor" className="flex min-w-36 flex-1 flex-col gap-1.5">
                  {(id) => <CampoMoeda id={id} aria-label={`Valor do título novo ${i + 1}`} valor={l.valor} aoMudar={(valor) => setLinhas((c) => c.map((x) => (x.chave === l.chave ? { ...x, valor } : x)))} />}
                </Campo>
                <Campo rotulo="Vencimento" className="flex min-w-44 flex-1 flex-col gap-1.5">
                  {(id) => <Input id={id} type="date" aria-label={`Vencimento do título novo ${i + 1}`} value={l.vencimento} onChange={(e) => setLinhas((c) => c.map((x) => (x.chave === l.chave ? { ...x, vencimento: e.target.value } : x)))} />}
                </Campo>
                <Button type="button" variante="fantasma" className="size-[2.875rem] px-0" aria-label={`Remover o título novo ${i + 1}`} disabled={linhas.length === 1} onClick={() => setLinhas((c) => c.filter((x) => x.chave !== l.chave))}>
                  <IconeFechar className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
          <div>
            <Button type="button" variante="contorno" className="gap-2" onClick={() => setLinhas((c) => [...c, nova({ valor: 0, vencimento: c[c.length - 1]?.vencimento ?? primeiroVencimento })])}>
              <IconeMais className="size-4" />
              Adicionar título
            </Button>
          </div>
        </section>

        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Quem passa a dever" ajuda="Vazio: continua sendo a mesma pessoa. Com uma operadora, ela passa a dever os títulos novos e o cliente deixa de dever.">
            {(id) => <Combobox id={id} valor={operadoraId} aoMudar={setOperadoraId} opcoes={[{ valor: "", rotulo: `${pessoa} (a mesma pessoa)` }, ...operadoras.opcoes]} somenteDaLista />}
          </Campo>
          <Campo rotulo="Observação (opcional)">{(id) => <Input id={id} maxLength={500} value={observacao} onChange={(e) => setObservacao(e.target.value)} />}</Campo>
        </div>

        <p className="flex flex-wrap items-baseline justify-between gap-2 rounded-2xl bg-fundo-suave px-4 py-3 text-sm" aria-live="polite">
          <span>
            Novos somam <strong className="tabular-nums">{reais(totalNovo / 100)}</strong>
          </span>
          <span className={cn("tabular-nums", diferenca === 0 ? "text-suave" : diferenca > 0 ? "text-alerta" : "text-sucesso")}>
            {diferenca === 0 ? "Sem diferença" : diferenca > 0 ? `Juros de ${reais(diferenca / 100)}` : `Desconto de ${reais(-diferenca / 100)}`}
          </span>
        </p>

        <div className="flex justify-end gap-3">
          <Button type="button" variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" motivoDesabilitado={salvando ? "Substituindo..." : motivoDeNaoSubstituir}>
            {salvando ? "Substituindo..." : "Substituir"}
          </Button>
        </div>
      </form>
    </Dialogo>
  );
}
