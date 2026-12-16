import { useEffect, useMemo, useState } from "react";
import { hojeEmTexto } from "@/shared/lib/datas";
import { CampoDeData } from "@/shared/inputs/CampoDeData";
import { AreaDeTexto } from "@/shared/ui/campos";
import { Combobox } from "@/shared/ui/combobox";
import { Campo } from "@/shared/ui/Campo";
import { useNotificar } from "@/shared/ui/Toasts";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { useOpcoesDoCadastro } from "@/shared/form/useOpcoesDoCadastro";
import { BuscaDeProdutos } from "@/shared/pdv/BuscaDeProdutos";
import { IconeAgenda, IconeCalendario, IconeNota, IconeUsuario } from "@/shared/ui/icones";
import { useImprimirDocumento } from "@/shared/impressao/documento";
import { BlocoLateral, LinhaDoResumo, TelaDeLancamento, type RegistroAberto } from "@/shared/pdv/TelaDeLancamento";
import type { ProdutoParaPdv } from "@/shared/pdv/tipos";
import { avisosDeSaldoPorLinha, motivoDeSaldoInsuficiente } from "@/shared/pdv/saldo";
import { buscarProdutosParaFicha, carregarEmAbertoPorRevendedor, carregarRevendedoresParaFicha, obterConfiguracaoParaFicha, editarFicha, registrarFicha, type ConfiguracaoDeVendas, type Ficha } from "./api";
import { fichaEmElaboracao } from "./impressao";
import { CarrinhoDaFicha } from "./CarrinhoDaFicha";
import { adicionarAFicha, montarPedidoDeFicha, totalDaFicha, comAsDaFicha, linhasDaFicha, type LinhaDaFicha } from "./valores";

const AVISO_DE_FICHA_EM_ABERTO = "Este revendedor já tem uma ficha em aberto. Acerte-a para ele levar mais peças.";

/**
 * Enviar uma ficha ao revendedor: a busca de produtos e as quantidades por tamanho são as do PDV; o preço é o de atacado, copiado ao
 * enviar. O servidor é a palavra final: saldo e dados são conferidos lá.
 */
export function NovaFicha({ aoRegistrada, aoCancelar, revendedorInicial, editando, registro }: { aoRegistrada: (ficha: Ficha) => void; aoCancelar?: () => void; revendedorInicial?: string; /** Corrige esta ficha em vez de enviar outra. */ editando?: Ficha; registro?: RegistroAberto }) {
  const notificar = useNotificar();
  const [configuracao, setConfiguracao] = useState<ConfiguracaoDeVendas | null>(null);
  const [revendedorId, setRevendedorId] = useState(editando?.revendedorId ?? revendedorInicial ?? "");
  const [data, setData] = useState(editando?.dataDeEnvio ?? hojeEmTexto());
  const [prazo, setPrazo] = useState(editando?.prazoDeAcerto ?? "");
  // O preço de atacado já é o do revendedor: a ficha nova não tem comissão. A corrigida mantém a que foi combinada nela.
  const comissao = String(Number(editando?.comissaoPercentual ?? 0)).replace(".", ",");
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

  // Uma ficha ativa por revendedor: avisa ao escolher, antes de montar as peças. O servidor é quem recusa de fato.
  const [comFicha, setComFicha] = useState<string | null>(null);
  useEffect(() => {
    setComFicha(null);
    if (revendedorId === "" || revendedorId === editando?.revendedorId) return;
    let atual = true;
    void carregarEmAbertoPorRevendedor().then((linhas) => {
      if (!atual || !linhas?.some((l) => l.revendedorId === revendedorId)) return;
      setComFicha(revendedorId);
      notificar({ tipo: "aviso", texto: AVISO_DE_FICHA_EM_ABERTO, chave: "revendedor-com-ficha" });
    });
    return () => {
      atual = false;
    };
  }, [revendedorId, editando?.revendedorId, notificar]);

  const { pecas, valor } = useMemo(() => totalDaFicha(carrinho), [carrinho]);

  /** Troca o carrinho e, se alguma peça passou do saldo, avisa por toast (quando a empresa quer o aviso). */
  function trocarCarrinho(novo: LinhaDaFicha[]) {
    if (configuracao?.avisarVendaSemEstoque ?? true) for (const { chave, texto } of avisosDeSaldoPorLinha(carrinho, novo, configuracao?.permitirVendaSemEstoque ?? false, configuracao?.identificacaoNoAviso ?? undefined)) notificar({ tipo: "aviso", texto, chave });
    setCarrinho(novo);
  }

  // Na edição, "alterado" é estar diferente do que está salvo.
  const assinatura = JSON.stringify(montarPedidoDeFicha({ revendedorId, dataDeEnvio: data, prazoDeAcerto: prazo, comissao, carrinho, observacao }));
  const [salva] = useState(assinatura);
  const alterado = editando ? assinatura !== salva : carrinho.length > 0;

  const motivoDeNaoEnviar = editando && !alterado ? "Nada foi alterado."
    : revendedorId === "" ? "Escolha o revendedor que vai receber a ficha."
    : comFicha === revendedorId ? AVISO_DE_FICHA_EM_ABERTO
    : data === "" ? "Informe a data de envio."
    : data > hojeEmTexto() ? "A data de envio não pode ser no futuro."
    : carrinho.length > 200 ? "A ficha aceita no máximo 200 itens."
    : !editando && motivoDeSaldoInsuficiente(carrinho, configuracao?.permitirVendaSemEstoque, configuracao?.identificacaoNoAviso ?? undefined) ? motivoDeSaldoInsuficiente(carrinho, configuracao?.permitirVendaSemEstoque, configuracao?.identificacaoNoAviso ?? undefined)
    : prazo !== "" && prazo < data ? "O prazo de acerto não pode ser antes da data de envio."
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

  const imprimirDocumento = useImprimirDocumento();
  const imprimir = () => void imprimirDocumento(fichaEmElaboracao({ revendedor: revendedores.opcoes.find((o) => o.valor === revendedorId)?.rotulo ?? "", data, prazo, carrinho, pecas, valor, observacao }));

  const lateral = (
    <>
      <BlocoLateral fixo titulo="Ficha" icone={<IconeUsuario />}>
        <div className="flex flex-col gap-3">
          <Campo rotulo="Revendedor" icone={<IconeUsuario />}>
            {(id) => <Combobox id={id} valor={revendedorId} aoMudar={setRevendedorId} opcoes={revendedores.opcoes} digitavel somenteDaLista vazioSemTexto />}
          </Campo>
          <Campo rotulo="Data de envio">{(id) => <CampoDeData id={id} max={hojeEmTexto()} value={data} onChange={(e) => setData(e.target.value)} />}</Campo>
          <Campo rotulo="Prazo de acerto (opcional)">{(id) => <CampoDeData id={id} value={prazo} onChange={(e) => setPrazo(e.target.value)} />}</Campo>
          <Campo rotulo="Observação (opcional)">{(id) => <AreaDeTexto id={id} maxLength={1000} value={observacao} onChange={(e) => setObservacao(e.target.value)} />}</Campo>
        </div>
      </BlocoLateral>
      <BlocoLateral iniciaAberto={false} titulo="Resumo" icone={<IconeNota />}>
        <dl className="flex flex-col gap-1.5">
          <LinhaDoResumo rotulo="Peças" valor={pecas} />
          <LinhaDoResumo rotulo="Valor no atacado" valor={formatarCentavos(valor)} forte />
        </dl>
      </BlocoLateral>
    </>
  );

  return (
    <TelaDeLancamento
      titulo={editando ? "Editar ficha" : "Nova ficha"}
      lateral={lateral}
      imprimir={{ aoClicar: imprimir, motivoDesabilitado: carrinho.length === 0 ? "Adicione uma peça para imprimir a ficha." : undefined }}
      rotuloDoRegistrar={editando ? "Salvar alterações" : "Enviar ficha"}
      rotuloRegistrando={editando ? "Salvando..." : "Enviando..."}
      motivoDeNaoRegistrar={motivoDeNaoEnviar}
      salvando={salvando}
      alterado={alterado}
      registro={registro}
      aoRegistrar={() => void enviar()}
      aoCancelar={aoCancelar}
    >
      <BuscaDeProdutos tipoDePreco="Atacado" destacarSemSaldo={configuracao?.destacarTamanhosSemEstoque ?? true} buscar={buscarProdutosParaFicha} aoAdicionar={(produto: ProdutoParaPdv, quantidades) => trocarCarrinho(adicionarAFicha(carrinho, editando ? comAsDaFicha(produto, editando) : produto, quantidades))} />

      <CarrinhoDaFicha linhas={carrinho} aoMudar={trocarCarrinho} destacarSemSaldo={configuracao?.destacarTamanhosSemEstoque ?? true} />
    </TelaDeLancamento>
  );
}
