import type { UseFormReturn } from "react-hook-form";
import { IconeCadastros } from "@/shared/ui/icones";
import { CampoMascarado, CampoTexto } from "@/shared/form/campos";
import { SecaoDoFormulario } from "@/shared/form/SecaoDoFormulario";
import { FormularioDeCadastro } from "@/app/FormularioDeCadastro";
import { inteiroDoTexto } from "@/shared/lib/numeros";
import { atualizarCondicaoDePagamento, criarCondicaoDePagamento, obterCondicaoDePagamento } from "./api";
import { CADASTRO_DE_CONDICOES_DE_PAGAMENTO } from "./cadastro";
import { deCondicaoParaValores, diasDosVencimentos, esquemaDeCondicao, paraPedido, resumoDaCondicao, VALORES_EM_BRANCO, type ValoresDeCondicao } from "./valores";

const soDigitos = (texto: string) => texto.replace(/\D/g, "").slice(0, 3);

/** Cadastro, consulta (somente leitura), edição e cópia de uma condição de pagamento (a condição: à vista, 3x, 30/60/90 dias). */
export function CondicaoDePagamentoFormulario({ id, editar, duplicar }: { id?: string; editar?: boolean; duplicar?: boolean }) {
  return (
    <FormularioDeCadastro
      textos={CADASTRO_DE_CONDICOES_DE_PAGAMENTO}
      raiz={CADASTRO_DE_CONDICOES_DE_PAGAMENTO.raiz}
      obter={obterCondicaoDePagamento}
      criar={criarCondicaoDePagamento}
      atualizar={atualizarCondicaoDePagamento}
      schema={esquemaDeCondicao}
      valoresEmBranco={VALORES_EM_BRANCO}
      deRegistro={deCondicaoParaValores}
      paraPedido={paraPedido}
      id={id}
      editar={editar}
      duplicar={duplicar}
      campos={(form) => <CamposDaCondicao form={form} />}
    />
  );
}

function CamposDaCondicao({ form }: { form: UseFormReturn<ValoresDeCondicao> }) {
  const [parcelas, primeiro, intervalo] = form.watch(["numeroDeParcelas", "primeiroVencimentoEmDias", "intervaloEmDias"]);
  const varias = inteiroDoTexto(parcelas) > 1;
  const dias = diasDosVencimentos(inteiroDoTexto(parcelas), inteiroDoTexto(primeiro), inteiroDoTexto(intervalo));

  return (
    <SecaoDoFormulario icone={<IconeCadastros />} titulo={CADASTRO_DE_CONDICOES_DE_PAGAMENTO.dados}>
      <div className="sm:col-span-2">
        <CampoTexto controle={form.control} nome="nome" rotulo="Nome" obrigatorio placeholder="Ex.: À vista, 3x, 30/60/90 dias" />
      </div>
      <CampoMascarado controle={form.control} nome="numeroDeParcelas" rotulo="Parcelas" obrigatorio mascara={soDigitos} ajuda="À vista é 1 parcela." />
      <CampoMascarado controle={form.control} nome="primeiroVencimentoEmDias" rotulo="Primeiro vencimento (dias)" obrigatorio mascara={soDigitos} ajuda="Dias entre a operação e a primeira parcela. Zero é no mesmo dia." />
      {varias && <CampoMascarado controle={form.control} nome="intervaloEmDias" rotulo="Intervalo entre parcelas (dias)" obrigatorio mascara={soDigitos} ajuda="Dias entre uma parcela e a seguinte (30 = mensal)." />}
      {dias.length > 0 && (
        <p className="text-sm text-suave sm:col-span-2" aria-live="polite">
          Vencimentos: <strong className="text-texto">{resumoDaCondicao({ numeroDeParcelas: dias.length, primeiroVencimentoEmDias: dias[0]!, intervaloEmDias: dias.length > 1 ? dias[1]! - dias[0]! : 0 })}</strong> depois da operação.
        </p>
      )}
    </SecaoDoFormulario>
  );
}
