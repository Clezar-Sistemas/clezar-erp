import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Combobox } from "@/shared/ui/combobox";
import { Dialogo } from "@/shared/ui/Dialogo";
import { useNotificar } from "@/shared/ui/Toasts";
import { CampoMoeda } from "@/shared/inputs/CampoMoeda";
import { centavosParaDecimal } from "@/shared/inputs/dinheiro";
import { useOpcoesDoCadastro } from "@/shared/form/useOpcoesDoCadastro";
import { carregarMeios } from "@/features/financeiro/meios/api";
import { podeSerParcelado } from "@/features/financeiro/meios/valores";
import {
  carregarClientesParaTitulo,
  carregarCondicoesParaTitulo,
  carregarFornecedoresParaTitulo,
  carregarRevendedoresParaTitulo,
  lancarContaAPagar,
  lancarContaAReceber,
  type BandeiraDeCartao,
  type LadoDoTitulo,
} from "./api";
import { Campo } from "@/shared/ui/Campo";
import { useCategoriasDaNatureza } from "./useCategoriasDaNatureza";
import { BANDEIRAS, hojeEmTexto } from "./valores";

type TipoDePessoa = "cliente" | "revendedor";

interface Props {
  lado: LadoDoTitulo;
  aberto: boolean;
  aoFechar: () => void;
  /** Depois de lançar: a lista se atualiza. */
  aoLancado: () => void;
}

const MAXIMO_DE_PARCELAS = 120;

/** Os campos só existem enquanto o diálogo está aberto: cada abertura começa do zero e só então busca as listas dos seletores. */
export function NovoTitulo(props: Props) {
  return props.aberto ? <FormularioDoTitulo {...props} /> : null;
}

function FormularioDoTitulo({ lado, aoFechar, aoLancado }: Props) {
  const notificar = useNotificar();
  const receber = lado === "receber";
  const [tipoDePessoa, setTipoDePessoa] = useState<TipoDePessoa>("cliente");
  const [pessoaId, setPessoaId] = useState("");
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState(0);
  const [parcelas, setParcelas] = useState("1");
  const [emissao, setEmissao] = useState(hojeEmTexto());
  const [vencimento, setVencimento] = useState(receber ? "" : hojeEmTexto());
  const [meioId, setMeioId] = useState("");
  const [bandeira, setBandeira] = useState<BandeiraDeCartao>("Qualquer");
  const [condicaoId, setCondicaoId] = useState("");
  const [categoriaId, setCategoriaId] = useState("");
  const [observacao, setObservacao] = useState("");
  const [salvando, setSalvando] = useState(false);

  const clientes = useOpcoesDoCadastro(carregarClientesParaTitulo, "", null, "cadastros/clientes", "os clientes");
  const revendedores = useOpcoesDoCadastro(carregarRevendedoresParaTitulo, "", null, "fichas/revendedores", "os revendedores");
  const fornecedores = useOpcoesDoCadastro(carregarFornecedoresParaTitulo, "", null, "compras/fornecedores", "os fornecedores");
  const condicoes = useOpcoesDoCadastro(carregarCondicoesParaTitulo, "", null, "compras/condicoes-de-pagamento", "as condições de pagamento");
  const meios = useOpcoesDoCadastro(carregarMeios, "", null, "financeiro/meios-de-pagamento", "os meios de pagamento");
  const categorias = useCategoriasDaNatureza(lado);

  const meio = meios.registros?.find((m) => m.id === meioId);
  // A venda parcelada só vale para meio que aceita parcelas; os outros são sempre à vista e a pergunta nem aparece.
  const parcelavel = receber ? (meio ? meio.aceitaParcelas && podeSerParcelado(meio.tipo) : false) : condicaoId === "";
  const comBandeira = meio?.tipo === "CartaoDeCredito" || meio?.tipo === "CartaoDeDebito";
  const quantidade = parcelavel ? Number.parseInt(parcelas, 10) : 1;

  const motivoDeNaoLancar = receber && pessoaId === "" ? `Escolha o ${tipoDePessoa === "cliente" ? "cliente" : "revendedor"}.`
    : descricao.trim() === "" ? "Informe a descrição."
    : valor <= 0 ? "Informe o valor."
    : !receber && categoriaId === "" ? "Escolha a categoria."
    : !(quantidade >= 1 && quantidade <= MAXIMO_DE_PARCELAS) ? `Informe de 1 a ${MAXIMO_DE_PARCELAS} parcelas.`
    : emissao === "" ? "Informe a data."
    : !receber && condicaoId === "" && vencimento === "" ? "Informe o vencimento."
    : undefined;

  async function lancar() {
    if (motivoDeNaoLancar || salvando) return;
    setSalvando(true);
    try {
      const comum = { descricao: descricao.trim(), valor: centavosParaDecimal(valor), emissao, categoriaFinanceiraId: categoriaId || null, observacao: observacao.trim() || null };
      const resultado = receber
        ? await lancarContaAReceber({
            ...comum,
            clienteId: tipoDePessoa === "cliente" ? pessoaId : null,
            revendedorId: tipoDePessoa === "revendedor" ? pessoaId : null,
            parcelas: quantidade,
            primeiroVencimento: vencimento || null,
            meioDePagamentoId: meioId || null,
            bandeira: comBandeira ? bandeira : null,
            // Conta lançada à mão vale o que foi digitado: a taxa só é repassada na venda.
            repassarTaxaAoCliente: false,
          })
        : await lancarContaAPagar({
            ...comum,
            categoriaFinanceiraId: categoriaId,
            fornecedorId: pessoaId || null,
            parcelas: condicaoId ? null : quantidade,
            primeiroVencimento: condicaoId ? null : vencimento,
            condicaoDePagamentoId: condicaoId || null,
          });
      if (resultado.ok) {
        const n = resultado.registro.length;
        notificar({ tipo: "sucesso", texto: n > 1 ? `${n} parcelas lançadas.` : "Título lançado." });
        aoLancado();
        aoFechar();
        return;
      }
      const primeiroCampo = Object.values(resultado.campos ?? {})[0];
      notificar({ tipo: "erro", texto: primeiroCampo ?? resultado.erro ?? "Não foi possível lançar o título." });
    } finally {
      setSalvando(false);
    }
  }

  const pessoas = receber ? (tipoDePessoa === "cliente" ? clientes.opcoes : revendedores.opcoes) : fornecedores.opcoes;

  return (
    <Dialogo aberto aoFechar={aoFechar} titulo={receber ? "Nova conta a receber" : "Nova conta a pagar"} largura="max-w-xl">
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void lancar();
        }}
      >
        {receber && (
          <div role="group" aria-label="Quem vai pagar" className="flex items-center gap-2">
            {(["cliente", "revendedor"] as const).map((t) => (
              <Button
                key={t}
                type="button"
                variante={tipoDePessoa === t ? "primaria" : "fantasma"}
                aria-pressed={tipoDePessoa === t}
                onClick={() => {
                  setTipoDePessoa(t);
                  setPessoaId("");
                }}
              >
                {t === "cliente" ? "Cliente" : "Revendedor"}
              </Button>
            ))}
          </div>
        )}

        <Campo rotulo={receber ? (tipoDePessoa === "cliente" ? "Cliente" : "Revendedor") : "Fornecedor (opcional)"}>
          {(id) => <Combobox id={id} valor={pessoaId} aoMudar={setPessoaId} opcoes={pessoas} digitavel somenteDaLista vazioSemTexto />}
        </Campo>

        <Campo rotulo="Descrição">{(id) => <Input id={id} data-foco-inicial maxLength={200} value={descricao} onChange={(e) => setDescricao(e.target.value)} />}</Campo>

        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Valor total">{(id) => <CampoMoeda id={id} valor={valor} aoMudar={setValor} />}</Campo>
          <Campo rotulo="Data de emissão">{(id) => <Input id={id} type="date" value={emissao} onChange={(e) => setEmissao(e.target.value)} />}</Campo>
        </div>

        {receber && (
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Meio de pagamento">
              {(id) => <Combobox id={id} valor={meioId} aoMudar={(v) => { setMeioId(v); setParcelas("1"); }} opcoes={[{ valor: "", rotulo: "Não definido" }, ...meios.opcoes]} somenteDaLista />}
            </Campo>
            {comBandeira && (
              <Campo rotulo="Bandeira">{(id) => <Combobox id={id} valor={bandeira} aoMudar={(v) => setBandeira(v as BandeiraDeCartao)} opcoes={BANDEIRAS.map((b) => ({ valor: b.valor, rotulo: b.rotulo }))} somenteDaLista />}</Campo>
            )}
          </div>
        )}

        {!receber && (
          <Campo rotulo="Condição de pagamento (opcional)">
            {(id) => <Combobox id={id} valor={condicaoId} aoMudar={setCondicaoId} opcoes={[{ valor: "", rotulo: "Sem condição (informar parcelas e vencimento)" }, ...condicoes.opcoes]} somenteDaLista />}
          </Campo>
        )}

        <div className="grid grid-cols-2 gap-3">
          {parcelavel && (
            <Campo rotulo="Parcelas">
              {(id) => <Input id={id} inputMode="numeric" autoComplete="off" className="text-right tabular-nums" value={parcelas} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setParcelas(e.target.value.replace(/\D/g, "").slice(0, 3))} />}
            </Campo>
          )}
          {!(!receber && condicaoId) && (
            <Campo rotulo={receber ? "Primeiro vencimento (opcional)" : parcelavel && quantidade > 1 ? "Primeiro vencimento" : "Vencimento"}>
              {(id) => <Input id={id} type="date" value={vencimento} onChange={(e) => setVencimento(e.target.value)} />}
            </Campo>
          )}
        </div>
        {receber && vencimento === "" && <p className="-mt-2 text-xs text-suave">Sem data, o vencimento sai do prazo do meio de pagamento (em dias úteis).</p>}

        <Campo rotulo={receber ? "Categoria (opcional)" : "Categoria"}>
          {(id) => <Combobox id={id} valor={categoriaId} aoMudar={setCategoriaId} opcoes={receber ? [{ valor: "", rotulo: "Sem categoria" }, ...categorias.opcoes] : categorias.opcoes} digitavel somenteDaLista vazioSemTexto />}
        </Campo>

        <Campo rotulo="Observação (opcional)">{(id) => <Input id={id} maxLength={1000} value={observacao} onChange={(e) => setObservacao(e.target.value)} />}</Campo>

        <div className="flex justify-end gap-3">
          <Button type="button" variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" motivoDesabilitado={salvando ? "Lançando..." : motivoDeNaoLancar}>
            {salvando ? "Lançando..." : quantidade > 1 ? `Lançar ${quantidade} parcelas` : "Lançar"}
          </Button>
        </div>
      </form>
    </Dialogo>
  );
}
