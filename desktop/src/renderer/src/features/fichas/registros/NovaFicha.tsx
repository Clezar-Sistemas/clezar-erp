import { useEffect, useMemo, useState } from "react";
import { Input } from "@/shared/ui/campos";
import { Combobox } from "@/shared/ui/combobox";
import { Campo } from "@/shared/ui/Campo";
import { useNotificar } from "@/shared/ui/Toasts";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { useOpcoesDoCadastro } from "@/shared/form/useOpcoesDoCadastro";
import { BuscaDeProdutos } from "@/shared/pdv/BuscaDeProdutos";
import { IconeAgenda, IconeCalendario, IconeDocumento, IconeNota, IconeProduto, IconeUsuario } from "@/shared/ui/icones";
import { BlocoLateral, Conferencia, LinhaDoResumo, TelaEmPassos } from "@/shared/pdv/TelaEmPassos";
import type { ProdutoParaPdv } from "@/shared/pdv/tipos";
import { avisosDeSaldoPorLinha } from "@/shared/pdv/saldo";
import { buscarProdutosParaFicha, carregarRevendedoresParaFicha, obterComissaoPadraoDoRevendedor, obterConfiguracaoParaFicha, editarFicha, registrarFicha, type ConfiguracaoDeVendas, type Ficha } from "./api";
import { CarrinhoDaFicha } from "./CarrinhoDaFicha";
import { adicionarAFicha, comissaoDoTexto, montarPedidoDeFicha, totalDaFicha, comAsDaFicha, linhasDaFicha, type LinhaDaFicha } from "./valores";

/** "aaaa-mm-dd" de hoje, no relógio do computador (o formato do campo de data). */
function hojeEmTexto(agora = new Date()): string {
  const dois = (n: number) => String(n).padStart(2, "0");
  return `${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}`;
}

/**
 * Enviar uma ficha ao revendedor: a busca de produtos e as quantidades por tamanho são as do PDV; o preço é o de atacado, copiado ao
 * enviar. O servidor é a palavra final: saldo e dados são conferidos lá.
 */
export function NovaFicha({ aoRegistrada, aoCancelar, revendedorInicial, editando }: { aoRegistrada: (ficha: Ficha) => void; aoCancelar?: () => void; revendedorInicial?: string; /** Corrige esta ficha em vez de enviar outra. */ editando?: Ficha }) {
  const notificar = useNotificar();
  const [configuracao, setConfiguracao] = useState<ConfiguracaoDeVendas | null>(null);
  const [revendedorId, setRevendedorId] = useState(editando?.revendedorId ?? revendedorInicial ?? "");
  const [data, setData] = useState(editando?.dataDeEnvio ?? hojeEmTexto());
  const [prazo, setPrazo] = useState(editando?.prazoDeAcerto ?? "");
  const [comissao, setComissao] = useState(editando ? String(Number(editando.comissaoPercentual)).replace(".", ",") : "0");
  const [observacao, setObservacao] = useState(editando?.observacao ?? "");
  const [carrinho, setCarrinho] = useState<LinhaDaFicha[]>(() => (editando ? linhasDaFicha(editando) : []));
  const [salvando, setSalvando] = useState(false);

  const revendedores = useOpcoesDoCadastro(carregarRevendedoresParaFicha, editando?.revendedorId ?? "", editando?.revendedor, "fichas/revendedores", "os revendedores");

  useEffect(() => {
    let atual = true;
    void obterConfiguracaoParaFicha().then((c) => atual && setConfiguracao(c));
    return () => {
      atual = false;
    };
  }, []);

  // Ao escolher o revendedor, a comissão já vem com o padrão dele (se tiver); continua editável.
  useEffect(() => {
    // Na edição, a comissão combinada na ficha fica; só trocar de revendedor traz o padrão do outro.
    if (!revendedorId || revendedorId === editando?.revendedorId) return;
    let atual = true;
    void obterComissaoPadraoDoRevendedor(revendedorId).then((padrao) => {
      if (atual && padrao !== null) setComissao(String(padrao).replace(".", ","));
    });
    return () => {
      atual = false;
    };
  }, [revendedorId, editando]);

  const { pecas, valor } = useMemo(() => totalDaFicha(carrinho), [carrinho]);

  /** Troca o carrinho e, se alguma peça passou do saldo, avisa por toast (quando a empresa quer o aviso). */
  function trocarCarrinho(novo: LinhaDaFicha[]) {
    if (configuracao?.avisarVendaSemEstoque ?? true) for (const { chave, texto } of avisosDeSaldoPorLinha(carrinho, novo, configuracao?.permitirVendaSemEstoque ?? false, configuracao?.identificacaoNoAviso ?? undefined)) notificar({ tipo: "aviso", texto, chave });
    setCarrinho(novo);
  }

  const motivoDeNaoEnviar = revendedorId === "" ? "Escolha o revendedor que vai receber a ficha."
    : data === "" ? "Informe a data de envio."
    : prazo !== "" && prazo < data ? "O prazo de acerto não pode ser antes da data de envio."
    : Number.isNaN(comissaoDoTexto(comissao)) ? "A comissão deve ficar entre 0% e 100%, com no máximo 2 casas decimais."
    : carrinho.length === 0 ? "Adicione pelo menos uma peça à ficha."
    : carrinho.some((l) => l.quantidade <= 0) ? "Uma das peças está com quantidade zero. Informe a quantidade ou remova a peça."
    : undefined;

  async function enviar() {
    if (motivoDeNaoEnviar || salvando) return;
    setSalvando(true);
    try {
      const pedido = montarPedidoDeFicha({ revendedorId, dataDeEnvio: data, prazoDeAcerto: prazo, comissao, carrinho, observacao });
      const resultado = editando ? await editarFicha(editando.id, { ...pedido, versao: editando.versao }) : await registrarFicha(pedido);
      if (resultado.ok) {
        notificar({ tipo: "sucesso", texto: `${resultado.registro.referencia} ${editando ? "alterada" : "enviada"}.` });
        aoRegistrada(resultado.registro);
        return;
      }
      const primeiroCampo = Object.values(resultado.campos ?? {})[0];
      notificar({ tipo: "erro", texto: primeiroCampo ?? resultado.erro ?? "Não foi possível salvar a ficha." });
    } finally {
      setSalvando(false);
    }
  }

  const principal = (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_12rem]">
        <Campo rotulo="Revendedor" icone={<IconeUsuario />}>
          {(id) => <Combobox id={id} valor={revendedorId} aoMudar={setRevendedorId} opcoes={revendedores.opcoes} digitavel somenteDaLista vazioSemTexto />}
        </Campo>
        <Campo rotulo="Data de envio" icone={<IconeCalendario />}>{(id) => <Input id={id} type="date" value={data} onChange={(e) => setData(e.target.value)} />}</Campo>
        <Campo rotulo="Prazo de acerto (opcional)" icone={<IconeAgenda />}>{(id) => <Input id={id} type="date" value={prazo} onChange={(e) => setPrazo(e.target.value)} />}</Campo>
      </div>

      <BuscaDeProdutos tipoDePreco="Atacado" destacarSemSaldo={configuracao?.destacarTamanhosSemEstoque ?? true} buscar={buscarProdutosParaFicha} aoAdicionar={(produto: ProdutoParaPdv, quantidades) => trocarCarrinho(adicionarAFicha(carrinho, editando ? comAsDaFicha(produto, editando) : produto, quantidades))} />

      <CarrinhoDaFicha linhas={carrinho} aoMudar={trocarCarrinho} destacarSemSaldo={configuracao?.destacarTamanhosSemEstoque ?? true} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Campo rotulo="Comissão do revendedor (%)">
          {(id) => <Input id={id} inputMode="decimal" autoComplete="off" className="text-right tabular-nums" value={comissao} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setComissao(e.target.value.replace(/[^\d,.]/g, "").slice(0, 6))} />}
        </Campo>
        <Campo rotulo="Observação (opcional)" icone={<IconeNota />} className="flex flex-col gap-1.5 sm:col-span-2">{(id) => <Input id={id} maxLength={1000} value={observacao} onChange={(e) => setObservacao(e.target.value)} />}</Campo>
      </div>
    </>
  );

  const resumo = (
    <Conferencia
      dados={[
        { rotulo: "Revendedor", valor: revendedores.opcoes.find((o) => o.valor === revendedorId)?.rotulo ?? "—" },
        { rotulo: "Data de envio", valor: data.split("-").reverse().join("/") },
        { rotulo: "Prazo de acerto", valor: prazo ? prazo.split("-").reverse().join("/") : "—" },
        { rotulo: "Comissão", valor: `${comissao || "0"}%` },
        { rotulo: "Observação", valor: observacao || "—" },
      ]}
      itens={carrinho.map((l) => ({ chave: l.chave, descricao: `${l.referencia} · ${l.nome} · ${l.tamanho}`, quantidade: l.quantidade, total: formatarCentavos(l.quantidade * l.preco) }))}
    />
  );

  const lateral = (
    <BlocoLateral titulo="Resumo" icone={<IconeNota />}>
      <dl className="flex flex-col gap-1.5">
        <LinhaDoResumo rotulo="Peças" valor={pecas} />
        <LinhaDoResumo rotulo="Valor no atacado" valor={formatarCentavos(valor)} forte />
      </dl>
    </BlocoLateral>
  );

  return (
    <TelaEmPassos
      titulo={editando ? "Editar ficha" : "Nova ficha"}
      passos={[
        { id: "principal", rotulo: "Principal", icone: <IconeProduto />, conteudo: principal },
        { id: "resumo", rotulo: "Resumo", icone: <IconeDocumento />, conteudo: resumo },
      ]}
      lateral={lateral}
      rotuloDoRegistrar={editando ? "Salvar alterações" : "Enviar ficha"}
      rotuloRegistrando={editando ? "Salvando..." : "Enviando..."}
      motivoDeNaoRegistrar={motivoDeNaoEnviar}
      salvando={salvando}
      alterado={carrinho.length > 0}
      aoRegistrar={() => void enviar()}
      aoCancelar={aoCancelar}
    />
  );
}
