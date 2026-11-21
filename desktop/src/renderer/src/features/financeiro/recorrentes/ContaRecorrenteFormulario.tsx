import type { UseFormReturn } from "react-hook-form";
import { IconeCadastros } from "@/shared/ui/icones";
import { CampoAreaDeTexto, CampoSelecao, CampoTexto, CampoValor } from "@/shared/form/campos";
import { SecaoDoFormulario } from "@/shared/form/SecaoDoFormulario";
import { useOpcoesDoCadastro } from "@/shared/form/useOpcoesDoCadastro";
import { FormularioDeCadastro } from "@/app/FormularioDeCadastro";
import { carregarFornecedoresParaTitulo } from "@/features/financeiro/titulos/api";
import { useCategoriasDaNatureza } from "@/features/financeiro/titulos/useCategoriasDaNatureza";
import { atualizarContaRecorrente, criarContaRecorrente, obterContaRecorrente } from "./api";
import { CADASTRO_DE_CONTAS_RECORRENTES } from "./cadastro";
import { deContaRecorrenteParaValores, esquemaDeContaRecorrente, paraPedido, VALORES_EM_BRANCO, type ValoresDeContaRecorrente } from "./valores";

/** Cadastro, consulta (somente leitura), edição e cópia de uma despesa que se repete todo mês. */
export function ContaRecorrenteFormulario({ id, editar, duplicar }: { id?: string; editar?: boolean; duplicar?: boolean }) {
  return (
    <FormularioDeCadastro
      textos={CADASTRO_DE_CONTAS_RECORRENTES}
      raiz={CADASTRO_DE_CONTAS_RECORRENTES.raiz}
      obter={obterContaRecorrente}
      criar={criarContaRecorrente}
      atualizar={atualizarContaRecorrente}
      schema={esquemaDeContaRecorrente}
      valoresEmBranco={VALORES_EM_BRANCO}
      deRegistro={deContaRecorrenteParaValores}
      paraPedido={paraPedido}
      id={id}
      editar={editar}
      duplicar={duplicar}
      campos={(form) => <CamposDaContaRecorrente form={form} />}
    />
  );
}

function CamposDaContaRecorrente({ form }: { form: UseFormReturn<ValoresDeContaRecorrente> }) {
  const categorias = useCategoriasDaNatureza("pagar");
  const fornecedores = useOpcoesDoCadastro(carregarFornecedoresParaTitulo, "", form.getValues("fornecedorId") || null, "compras/fornecedores", "os fornecedores");

  return (
    <SecaoDoFormulario icone={<IconeCadastros />} titulo={CADASTRO_DE_CONTAS_RECORRENTES.dados}>
      <CampoTexto controle={form.control} nome="nome" rotulo="Nome" obrigatorio ajuda="Como a conta aparece nas contas a pagar de cada mês (ex.: Aluguel da loja)." />
      <CampoValor controle={form.control} nome="valor" rotulo="Valor" obrigatorio />
      <CampoTexto controle={form.control} nome="diaDoVencimento" rotulo="Dia do vencimento" obrigatorio ajuda="De 1 a 31. Em mês mais curto, vence no último dia." />
      <CampoSelecao controle={form.control} nome="categoriaFinanceiraId" rotulo="Categoria" obrigatorio opcoes={categorias.opcoes} digitavel somenteDaLista />
      <CampoSelecao controle={form.control} nome="fornecedorId" rotulo="Fornecedor" opcoes={fornecedores.opcoes} vazio="Nenhum" digitavel somenteDaLista />
      <CampoTexto controle={form.control} nome="inicio" rotulo="Começa em" obrigatorio tipo="month" />
      <CampoTexto controle={form.control} nome="fim" rotulo="Termina em" tipo="month" ajuda="Deixe em branco se não tem fim." />
      <div className="sm:col-span-2">
        <CampoAreaDeTexto controle={form.control} nome="observacao" rotulo="Observações" />
      </div>
    </SecaoDoFormulario>
  );
}
