import { IconeCadastros } from "@/shared/ui/icones";
import { useEffect, useRef } from "react";
import type { UseFormReturn } from "react-hook-form";
import { CampoFlag, CampoMascarado, CampoSelecao, CampoTexto } from "@/shared/form/campos";
import { SecaoDoFormulario } from "@/shared/form/SecaoDoFormulario";
import { useOpcoesDoCadastro } from "@/shared/form/useOpcoesDoCadastro";
import { FormularioDeCadastro } from "@/app/FormularioDeCadastro";
import { carregarContasBancarias } from "../contas/api";
import { CADASTRO_DE_CONTAS_BANCARIAS } from "../contas/cadastro";
import { carregarOperadoras } from "../operadoras/api";
import { CADASTRO_DE_OPERADORAS } from "../operadoras/cadastro";
import { atualizarMeio, criarMeio, obterMeio, type MeioCompleto } from "./api";
import { CADASTRO_DE_MEIOS } from "./cadastro";
import { TabelaDeTaxas } from "./TabelaDeTaxas";
import {
  ajustarAoTipo,
  deMeioParaValores,
  ehCredito,
  esquemaDeMeio,
  MODOS_DE_RECEBIMENTO,
  paraPedido,
  podeSerParcelado,
  QUEM_PAGA_A_TAXA,
  temTabelaDeTaxas,
  temTaxaAPagar,
  TIPOS,
  VALORES_EM_BRANCO,
  type ValoresDeMeio,
} from "./valores";

const soDigitos = (texto: string) => texto.replace(/\D/g, "").slice(0, 3);

/** Cadastro, consulta (somente leitura), edição e cópia de um meio de pagamento, com os parâmetros dele e, no cartão, a tabela de taxas. */
export function MeioFormulario({ id, editar, duplicar }: { id?: string; editar?: boolean; duplicar?: boolean }) {
  return (
    <FormularioDeCadastro
      textos={CADASTRO_DE_MEIOS}
      raiz={CADASTRO_DE_MEIOS.raiz}
      obter={obterMeio}
      criar={criarMeio}
      atualizar={atualizarMeio}
      schema={esquemaDeMeio}
      valoresEmBranco={VALORES_EM_BRANCO}
      deRegistro={deMeioParaValores}
      paraPedido={paraPedido}
      id={id}
      editar={editar}
      duplicar={duplicar}
      campos={(form, { registro, atualizando }) => <CamposDoMeio form={form} registro={registro} meioNovo={!atualizando} />}
    />
  );
}

function CamposDoMeio({ form, registro, meioNovo }: { form: UseFormReturn<ValoresDeMeio>; registro: MeioCompleto | null; meioNovo: boolean }) {
  const tipo = form.watch("tipo");
  const aceitaParcelas = form.watch("aceitaParcelas");
  const contaId = form.watch("contaBancariaId");
  const contas = useOpcoesDoCadastro(carregarContasBancarias, contaId, registro?.contaBancaria, CADASTRO_DE_CONTAS_BANCARIAS.raiz, "as contas");
  const operadoraId = form.watch("operadoraId");
  const operadoras = useOpcoesDoCadastro(carregarOperadoras, operadoraId, registro?.operadora, CADASTRO_DE_OPERADORAS.raiz, "as operadoras");

  // Trocar o tipo ajusta o resto: num meio novo, vale o padrão do tipo; em qualquer um, sai o que o tipo novo não pode ter.
  const tipoAnterior = useRef(tipo);
  useEffect(() => {
    if (tipoAnterior.current === tipo) return;
    tipoAnterior.current = tipo;
    const ajustado = ajustarAoTipo(form.getValues(), tipo, meioNovo);
    form.setValue("aceitaParcelas", ajustado.aceitaParcelas, { shouldDirty: true });
    form.setValue("taxas", ajustado.taxas, { shouldDirty: true });
    if (meioNovo) {
      form.setValue("aguardaConciliacao", ajustado.aguardaConciliacao, { shouldDirty: true });
      form.setValue("prazoEmDiasUteis", ajustado.prazoEmDiasUteis, { shouldDirty: true });
    }
  }, [tipo, meioNovo, form]);

  return (
    <>
      <SecaoDoFormulario icone={<IconeCadastros />} titulo={CADASTRO_DE_MEIOS.dados}>
        <CampoTexto controle={form.control} nome="nome" rotulo="Nome" obrigatorio ajuda="Como o meio aparece na venda. Você pode ter vários do mesmo tipo (um crédito para cada operadora)." />
        <CampoSelecao
          controle={form.control}
          nome="tipo"
          rotulo="Tipo"
          obrigatorio
          opcoes={TIPOS}
          somenteDaLista
          ajuda="É o que a nota fiscal pede, e decide o que o meio pode ter: só crédito e boleto aceitam parcelas, e só cartão tem tabela de taxas."
        />
        <CampoSelecao
          controle={form.control}
          nome="contaBancariaId"
          rotulo="Cai na conta"
          vazio="Nenhuma escolhida"
          opcoes={contas.opcoes}
          digitavel
          somenteDaLista
        />
        {temTabelaDeTaxas(tipo) && (
          <CampoSelecao
            controle={form.control}
            nome="operadoraId"
            rotulo="Operadora"
            vazio="Nenhuma"
            opcoes={operadoras.opcoes}
            digitavel
            somenteDaLista
            ajuda="Quem paga você pelo cartão (Stone, Cielo...). Com ela, a venda no crédito parcelado deixa as parcelas do cliente e as substitui por um título devido pela operadora. Sem ela, vira um título só."
          />
        )}
        <CampoMascarado
          controle={form.control}
          nome="prazoEmDiasUteis"
          rotulo="Recebe em (dias úteis)"
          obrigatorio
          mascara={soDigitos}
          ajuda="Dias úteis até o dinheiro cair depois da venda. Zero é na hora. No cartão da Stone, 1."
        />
        {podeSerParcelado(tipo) ? (
          <CampoFlag controle={form.control} nome="aceitaParcelas" rotulo="Aceita parcelas" ajuda="Desligado, a venda neste meio é sempre à vista e a tela nem mostra as parcelas." />
        ) : (
          <p className="self-end pb-2 text-sm text-suave">Sempre à vista.</p>
        )}
        <CampoFlag controle={form.control} nome="aguardaConciliacao" rotulo="Aguarda conciliação bancária" ajuda="O dinheiro só vale depois de conferido com o extrato do banco." />
        {temTaxaAPagar(tipo) && (
          <CampoSelecao
            controle={form.control}
            nome="quemPagaATaxa"
            rotulo="Quem paga a taxa"
            opcoes={QUEM_PAGA_A_TAXA}
            somenteDaLista
            ajuda="Se o cliente paga, o valor da venda sobe. O efeito na venda e na nota será tratado quando chegarmos em Vendas."
          />
        )}
        {podeSerParcelado(tipo) && aceitaParcelas && (
          <CampoSelecao
            controle={form.control}
            nome="modo"
            rotulo="Venda parcelada cai"
            opcoes={MODOS_DE_RECEBIMENTO}
            somenteDaLista
            ajuda="Tudo de uma vez é quando a operadora antecipa a venda inteira no prazo. Parcela a parcela, o cliente paga em 3x e você recebe em 3x."
          />
        )}
      </SecaoDoFormulario>

      {temTabelaDeTaxas(tipo) && (
        <SecaoDoFormulario icone={<IconeCadastros />} titulo="Taxas por parcelas e bandeira" className="sm:grid-cols-1">
          <div>
            <TabelaDeTaxas form={form} credito={ehCredito(tipo)} />
          </div>
        </SecaoDoFormulario>
      )}
    </>
  );
}
