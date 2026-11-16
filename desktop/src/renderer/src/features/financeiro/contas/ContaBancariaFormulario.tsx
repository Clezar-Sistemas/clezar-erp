import type { UseFormReturn } from "react-hook-form";
import { IconeCadastros } from "@/shared/ui/icones";
import { CampoSelecao, CampoTexto, CampoValor } from "@/shared/form/campos";
import { SecaoDoFormulario } from "@/shared/form/SecaoDoFormulario";
import { FormularioDeCadastro } from "@/app/FormularioDeCadastro";
import { useBancos } from "../bancos/useBancos";
import { atualizarContaBancaria, criarContaBancaria, obterContaBancaria } from "./api";
import { CADASTRO_DE_CONTAS_BANCARIAS } from "./cadastro";
import { deContaParaValores, esquemaDeConta, paraPedido, TIPOS_DE_CONTA, VALORES_EM_BRANCO, type ValoresDeConta } from "./valores";

/** Cadastro, consulta (somente leitura), edição e cópia de uma conta bancária ou do caixa. */
export function ContaBancariaFormulario({ id, editar, duplicar }: { id?: string; editar?: boolean; duplicar?: boolean }) {
  return (
    <FormularioDeCadastro
      textos={CADASTRO_DE_CONTAS_BANCARIAS}
      raiz={CADASTRO_DE_CONTAS_BANCARIAS.raiz}
      obter={obterContaBancaria}
      criar={criarContaBancaria}
      atualizar={atualizarContaBancaria}
      schema={esquemaDeConta}
      valoresEmBranco={VALORES_EM_BRANCO}
      deRegistro={deContaParaValores}
      paraPedido={paraPedido}
      id={id}
      editar={editar}
      duplicar={duplicar}
      campos={(form) => <CamposDaConta form={form} />}
    />
  );
}

function CamposDaConta({ form }: { form: UseFormReturn<ValoresDeConta> }) {
  const tipo = form.watch("tipo");
  const bancos = useBancos();

  return (
    <SecaoDoFormulario icone={<IconeCadastros />} titulo={CADASTRO_DE_CONTAS_BANCARIAS.dados}>
      <CampoTexto controle={form.control} nome="nome" rotulo="Nome" obrigatorio placeholder="Ex.: Itaú PJ, Caixa da loja" ajuda="Como a conta aparece nas telas e nos relatórios." />
      <CampoSelecao controle={form.control} nome="tipo" rotulo="Tipo" obrigatorio opcoes={TIPOS_DE_CONTA} somenteDaLista />
      {tipo === "ContaCorrente" && (
        <>
          <CampoSelecao controle={form.control} nome="bancoId" rotulo="Banco" obrigatorio opcoes={bancos.opcoes} digitavel somenteDaLista placeholder={bancos.carregando ? "Carregando..." : "Digite o código ou o nome do banco"} />
          <CampoTexto controle={form.control} nome="agencia" rotulo="Agência" />
          <CampoTexto controle={form.control} nome="numero" rotulo="Número da conta" />
        </>
      )}
      <CampoValor controle={form.control} nome="saldoInicial" rotulo="Saldo inicial" ajuda="Quanto havia na conta quando você começou a usar o sistema. Os lançamentos somam a partir daqui." />
    </SecaoDoFormulario>
  );
}
