import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { CampoDeData } from "@/shared/inputs/CampoDeData";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Combobox, type OpcaoDaLista } from "@/shared/ui/combobox";
import { Dialogo } from "@/shared/ui/Dialogo";
import { IconeFechar, IconeMais } from "@/shared/ui/icones";
import { useNotificar } from "@/shared/ui/Toasts";
import { CampoMoeda } from "@/shared/inputs/CampoMoeda";
import { centavosParaDecimal, formatarCentavos } from "@/shared/inputs/dinheiro";
import { useOpcoesDoCadastro } from "@/shared/form/useOpcoesDoCadastro";
import { formatarData } from "@/shared/lib/formatos";
import { carregarCondicoesDePagamento } from "../condicoes/api";
import {
  carregarCategoriasDeDespesa,
  carregarContasParaCompra,
  carregarFornecedoresParaCompra,
  carregarMeiosParaCompra,
  registrarCompra,
} from "./api";
import { Campo } from "@/shared/ui/Campo";
import { ehAVista, itemEmBranco, previaDasParcelas, quantidadeDoItem, totaisDaCompra, totalDoItemEmCentavos, valorUnitarioDoItem, type ItemEmEdicao } from "./valores";
import { DicaDeAjuda } from "@/shared/ui/DicaDeAjuda";

interface Props {
  aberto: boolean;
  aoFechar: () => void;
  /** Depois de registrar: a lista se atualiza. */
  aoRegistrada: () => void;
}

const MAXIMO_DE_ITENS = 200;

/** "aaaa-mm-dd" de hoje, no relógio do computador (o formato do campo de data). */
function hojeEmTexto(agora = new Date()): string {
  const dois = (n: number) => String(n).padStart(2, "0");
  return `${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}`;
}

/** Os campos só existem enquanto o diálogo está aberto: cada abertura começa do zero e só então busca as listas dos seletores. */
export function NovaCompra(props: Props) {
  return props.aberto ? <FormularioDaCompra {...props} /> : null;
}

function FormularioDaCompra({ aoFechar, aoRegistrada }: Props) {
  const notificar = useNotificar();
  const [fornecedorId, setFornecedorId] = useState("");
  const [data, setData] = useState(hojeEmTexto());
  const [documento, setDocumento] = useState("");
  const [condicaoId, setCondicaoId] = useState("");
  const [categoriaId, setCategoriaId] = useState("");
  const [itens, setItens] = useState<ItemEmEdicao[]>(() => [itemEmBranco()]);
  const [desconto, setDesconto] = useState(0);
  const [frete, setFrete] = useState(0);
  const [observacao, setObservacao] = useState("");
  const [pagarAgora, setPagarAgora] = useState(false);
  const [contaId, setContaId] = useState("");
  const [meioId, setMeioId] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [categorias, setCategorias] = useState<OpcaoDaLista[]>([]);

  const fornecedores = useOpcoesDoCadastro(carregarFornecedoresParaCompra, "", null, "compras/fornecedores", "os fornecedores");
  const condicoes = useOpcoesDoCadastro(carregarCondicoesDePagamento, "", null, "compras/condicoes-de-pagamento", "as condições de pagamento");
  const contas = useOpcoesDoCadastro(carregarContasParaCompra, "", null, "financeiro/contas", "as contas");
  const meios = useOpcoesDoCadastro(carregarMeiosParaCompra, "", null, "financeiro/meios-de-pagamento", "os meios de pagamento");

  useEffect(() => {
    let atual = true;
    carregarCategoriasDeDespesa()
      .then((c) => atual && setCategorias(c))
      .catch(() => atual && notificar({ tipo: "erro", texto: "Não foi possível carregar as categorias. Feche e abra a tela para tentar de novo." }));
    return () => {
      atual = false;
    };
  }, [notificar]);

  const condicao = condicoes.registros?.find((c) => c.id === condicaoId);
  const prazo = condicao
    ? { numeroDeParcelas: Number(condicao.numeroDeParcelas), primeiroVencimentoEmDias: Number(condicao.primeiroVencimentoEmDias), intervaloEmDias: Number(condicao.intervaloEmDias) }
    : null;
  const aVista = prazo !== null && ehAVista(prazo);
  const pagaNaHora = pagarAgora && aVista;

  const { subtotal, total } = useMemo(() => totaisDaCompra(itens, desconto, frete), [itens, desconto, frete]);
  const parcelas = useMemo(() => (prazo ? previaDasParcelas(total, prazo, data) : []), [prazo, total, data]);

  const preenchidos = itens.filter((i) => i.descricao.trim() !== "" || i.quantidade !== "" || i.valorUnitario !== "");
  const itemInvalido = preenchidos.findIndex((i) => i.descricao.trim() === "" || Number.isNaN(quantidadeDoItem(i.quantidade)) || Number.isNaN(valorUnitarioDoItem(i.valorUnitario)));

  const motivoDeNaoRegistrar = fornecedorId === "" ? "Escolha o fornecedor."
    : data === "" ? "Informe a data da compra."
    : preenchidos.length === 0 ? "Informe ao menos um item."
    : itemInvalido >= 0 ? `Confira o item ${itens.indexOf(preenchidos[itemInvalido]!) + 1}: descrição, quantidade (até 3 casas) e valor unitário (até 4).`
    : desconto > subtotal ? "O desconto passa do valor dos itens."
    : total <= 0 ? "O total da compra precisa ser maior que zero."
    : condicaoId === "" ? "Escolha a condição de pagamento."
    : categoriaId === "" ? "Escolha a categoria."
    : pagaNaHora && contaId === "" ? "Escolha de qual conta sai o pagamento."
    : undefined;

  async function registrar() {
    if (motivoDeNaoRegistrar || salvando) return;
    setSalvando(true);
    try {
      const resultado = await registrarCompra({
        fornecedorId,
        data,
        documentoDoFornecedor: documento.trim() || null,
        itens: preenchidos.map((i) => ({
          descricao: i.descricao.trim(),
          unidade: i.unidade.trim() || null,
          quantidade: quantidadeDoItem(i.quantidade),
          valorUnitario: valorUnitarioDoItem(i.valorUnitario),
        })),
        desconto: centavosParaDecimal(desconto),
        frete: centavosParaDecimal(frete),
        condicaoDePagamentoId: condicaoId,
        categoriaFinanceiraId: categoriaId,
        observacao: observacao.trim() || null,
        pagarAgora: pagaNaHora ? { contaBancariaId: contaId, meioDePagamentoId: meioId || null } : null,
      });
      if (resultado.ok) {
        const n = resultado.registro.parcelas.length;
        notificar({ tipo: "sucesso", texto: `${resultado.registro.referencia} registrada${pagaNaHora ? " e paga" : n > 1 ? ` em ${n} parcelas` : ""}.` });
        aoRegistrada();
        aoFechar();
        return;
      }
      const primeiroCampo = Object.values(resultado.campos ?? {})[0];
      notificar({ tipo: "erro", texto: primeiroCampo ?? resultado.erro ?? "Não foi possível registrar a compra." });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialogo aberto aoFechar={aoFechar} titulo="Nova compra" largura="max-w-4xl">
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void registrar();
        }}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Campo rotulo="Fornecedor" className="flex flex-col gap-1.5 sm:col-span-2">
            {(id) => <Combobox id={id} valor={fornecedorId} aoMudar={setFornecedorId} opcoes={fornecedores.opcoes} digitavel somenteDaLista vazioSemTexto />}
          </Campo>
          <Campo rotulo="Data da compra">{(id) => <CampoDeData id={id} value={data} onChange={(e) => setData(e.target.value)} />}</Campo>
          <Campo rotulo="Nota ou pedido do fornecedor (opcional)">{(id) => <Input id={id} maxLength={60} value={documento} onChange={(e) => setDocumento(e.target.value)} />}</Campo>
          <Campo rotulo="Condição de pagamento">
            {(id) => <Combobox id={id} valor={condicaoId} aoMudar={(v) => { setCondicaoId(v); setPagarAgora(false); }} opcoes={condicoes.opcoes} somenteDaLista vazioSemTexto />}
          </Campo>
          <Campo rotulo="Categoria">{(id) => <Combobox id={id} valor={categoriaId} aoMudar={setCategoriaId} opcoes={categorias} digitavel somenteDaLista vazioSemTexto />}</Campo>
        </div>

        <ItensDaCompra itens={itens} aoMudar={setItens} />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Campo rotulo="Desconto">{(id) => <CampoMoeda id={id} valor={desconto} aoMudar={setDesconto} />}</Campo>
          <Campo rotulo="Frete e outras despesas">{(id) => <CampoMoeda id={id} valor={frete} aoMudar={setFrete} />}</Campo>
          <dl className="flex flex-col justify-end gap-0.5 text-right">
            <dt className="text-xs text-suave">Total da compra</dt>
            <dd className="text-xl font-semibold tabular-nums">{formatarCentavos(Math.max(total, 0))}</dd>
          </dl>
        </div>

        {parcelas.length > 0 && (
          <section aria-label="Parcelas que serão geradas" className="rounded-padrao border border-borda px-3 py-2">
            <h3 className="mb-1 text-xs text-suave">{parcelas.length > 1 ? `${parcelas.length} parcelas serão geradas em contas a pagar` : "Uma conta a pagar será gerada"} (os vencimentos em fim de semana passam para segunda-feira)</h3>
            <ul className="flex flex-wrap gap-x-6 gap-y-1 text-sm tabular-nums">
              {parcelas.map((p) => (
                <li key={p.numero}>
                  {parcelas.length > 1 ? `${p.numero}/${parcelas.length} · ` : ""}
                  {formatarData(p.vencimento)} · {formatarCentavos(p.valor)}
                </li>
              ))}
            </ul>
          </section>
        )}

        {aVista && (
          <div className="flex flex-col gap-3 rounded-padrao border border-borda px-3 py-2">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={pagarAgora} onChange={(e) => setPagarAgora(e.target.checked)} />
              Já paguei: dar baixa na conta a pagar agora
            </label>
            {pagarAgora && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Campo rotulo="Conta de onde saiu o dinheiro">{(id) => <Combobox id={id} valor={contaId} aoMudar={setContaId} opcoes={contas.opcoes} somenteDaLista vazioSemTexto />}</Campo>
                <Campo rotulo="Meio de pagamento (opcional)">
                  {(id) => <Combobox id={id} valor={meioId} aoMudar={setMeioId} opcoes={[{ valor: "", rotulo: "Não definido" }, ...meios.opcoes]} somenteDaLista />}
                </Campo>
              </div>
            )}
          </div>
        )}

        <Campo rotulo="Observação (opcional)">{(id) => <Input id={id} maxLength={1000} value={observacao} onChange={(e) => setObservacao(e.target.value)} />}</Campo>

        <div className="flex justify-end gap-3">
          <Button type="button" variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" motivoDesabilitado={salvando ? "Registrando..." : motivoDeNaoRegistrar}>
            {salvando ? "Registrando..." : pagaNaHora ? "Registrar e pagar" : "Registrar compra"}
          </Button>
        </div>
      </form>
    </Dialogo>
  );
}

const COLUNAS = ["descricao", "unidade", "quantidade", "valorUnitario"] as const;

/**
 * A grade de itens. Enter anda para o campo seguinte (e, no último da última linha, abre uma linha nova), como nas quantidades por
 * tamanho do estoque. A linha vazia que sobra no fim é ignorada ao registrar.
 */
function ItensDaCompra({ itens, aoMudar }: { itens: ItemEmEdicao[]; aoMudar: (itens: ItemEmEdicao[]) => void }) {
  const raiz = useRef<HTMLTableElement>(null);
  const focarAoCriar = useRef(false);

  // Depois de criar uma linha por Enter, o foco vai para a descrição dela.
  useEffect(() => {
    if (!focarAoCriar.current) return;
    focarAoCriar.current = false;
    const campos = raiz.current?.querySelectorAll<HTMLInputElement>("[data-celula]");
    campos?.[campos.length - COLUNAS.length]?.focus();
  }, [itens.length]);

  function aoApertarEnter(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const campos = Array.from(raiz.current?.querySelectorAll<HTMLInputElement>("[data-celula]") ?? []);
    const posicao = campos.indexOf(e.currentTarget);
    const proximo = campos[posicao + 1];
    if (proximo) {
      proximo.focus();
      proximo.select();
    } else if (itens.length < MAXIMO_DE_ITENS) {
      focarAoCriar.current = true;
      aoMudar([...itens, itemEmBranco()]);
    }
  }

  function alterar(chave: string, campo: (typeof COLUNAS)[number], valor: string) {
    aoMudar(itens.map((i) => (i.chave === chave ? { ...i, [campo]: valor } : i)));
  }

  function remover(chave: string) {
    const restantes = itens.filter((i) => i.chave !== chave);
    aoMudar(restantes.length > 0 ? restantes : [itemEmBranco()]);
  }

  return (
    <section aria-label="Itens da compra" className="flex flex-col gap-2">
      <div className="max-h-72 overflow-auto rounded-padrao border border-borda">
        <table ref={raiz} className="w-full border-collapse text-sm">
          <thead className="sticky top-0 bg-fundo text-left text-xs text-suave">
            <tr>
              <th scope="col" className="px-2 py-1.5 font-normal">Item</th>
              <th scope="col" className="w-20 px-2 py-1.5 font-normal">Unidade</th>
              <th scope="col" className="w-28 px-2 py-1.5 text-right font-normal">Quantidade</th>
              <th scope="col" className="w-32 px-2 py-1.5 text-right font-normal">Valor unitário</th>
              <th scope="col" className="w-28 px-2 py-1.5 text-right font-normal">Total</th>
              <th scope="col" className="w-10 px-2 py-1.5"><span className="sr-only">Remover</span></th>
            </tr>
          </thead>
          <tbody>
            {itens.map((item, indice) => {
              const q = quantidadeDoItem(item.quantidade);
              const v = valorUnitarioDoItem(item.valorUnitario);
              const total = Number.isNaN(q) || Number.isNaN(v) ? null : totalDoItemEmCentavos(q, v);
              const rotulo = `item ${indice + 1}`;
              return (
                <tr key={item.chave} className="border-t border-borda">
                  <td className="px-1.5 py-1">
                    <Input data-celula data-foco-inicial={indice === 0 ? true : undefined} aria-label={`Descrição do ${rotulo}`} maxLength={200} value={item.descricao} onKeyDown={aoApertarEnter} onChange={(e) => alterar(item.chave, "descricao", e.target.value)} />
                  </td>
                  <td className="px-1.5 py-1">
                    <Input data-celula aria-label={`Unidade do ${rotulo}`} maxLength={10} value={item.unidade} onKeyDown={aoApertarEnter} onChange={(e) => alterar(item.chave, "unidade", e.target.value)} />
                  </td>
                  <td className="px-1.5 py-1">
                    <Input data-celula aria-label={`Quantidade do ${rotulo}`} inputMode="decimal" autoComplete="off" className="text-right tabular-nums" value={item.quantidade} onFocus={(e) => e.currentTarget.select()} onKeyDown={aoApertarEnter} onChange={(e) => alterar(item.chave, "quantidade", e.target.value.replace(/[^\d,.]/g, ""))} />
                  </td>
                  <td className="px-1.5 py-1">
                    <Input data-celula aria-label={`Valor unitário do ${rotulo}`} inputMode="decimal" autoComplete="off" className="text-right tabular-nums" value={item.valorUnitario} onFocus={(e) => e.currentTarget.select()} onKeyDown={aoApertarEnter} onChange={(e) => alterar(item.chave, "valorUnitario", e.target.value.replace(/[^\d,.]/g, ""))} />
                  </td>
                  <td className="px-2 py-1 text-right tabular-nums">{total === null ? "—" : formatarCentavos(total)}</td>
                  <td className="px-1 py-1 text-center">
                    <Button type="button" variante="fantasma" tamanho="pequeno" aria-label={`Remover o ${rotulo}`} onClick={() => remover(item.chave)}>
                      <IconeFechar className="size-4" />
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between">
        <Button type="button" variante="contorno" tamanho="pequeno" motivoDesabilitado={itens.length >= MAXIMO_DE_ITENS ? `No máximo ${MAXIMO_DE_ITENS} itens.` : undefined} onClick={() => aoMudar([...itens, itemEmBranco()])}>
          <IconeMais className="mr-1 size-4" /> Adicionar item
        </Button>
        <DicaDeAjuda texto="Enter passa para o próximo campo; no último, abre outra linha." />
      </div>
    </section>
  );
}
