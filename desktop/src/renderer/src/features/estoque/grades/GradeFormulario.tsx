import { IconeCadastros } from "@/shared/ui/icones";
import { CampoTexto } from "@/shared/form/campos";
import { SecaoDoFormulario } from "@/shared/form/SecaoDoFormulario";
import { FormularioDeCadastro } from "@/features/estoque/FormularioDeCadastro";
import { atualizarGrade, criarGrade, obterGrade } from "./api";
import { CADASTRO_DE_GRADES } from "./cadastro";
import { EditorDeTamanhos } from "./EditorDeTamanhos";
import { deGradeParaValores, esquemaDeGrade, paraPedido, VALORES_EM_BRANCO } from "./valores";

/** Cadastro, consulta (somente leitura), edição e cópia de uma grade e dos seus tamanhos. */
export function GradeFormulario({ id, editar, duplicar }: { id?: string; editar?: boolean; duplicar?: boolean }) {
  return (
    <FormularioDeCadastro
      textos={CADASTRO_DE_GRADES}
      raiz={CADASTRO_DE_GRADES.raiz}
      obter={obterGrade}
      criar={criarGrade}
      atualizar={atualizarGrade}
      schema={esquemaDeGrade}
      valoresEmBranco={VALORES_EM_BRANCO}
      deRegistro={deGradeParaValores}
      paraPedido={paraPedido}
      id={id}
      editar={editar}
      duplicar={duplicar}
      campos={(form) => (
        <>
          <SecaoDoFormulario icone={<IconeCadastros />} titulo={CADASTRO_DE_GRADES.dados}>
            <div className="sm:col-span-2">
              <CampoTexto controle={form.control} nome="nome" rotulo="Nome" obrigatorio placeholder="Ex.: Adulto, Infantil" />
            </div>
          </SecaoDoFormulario>
          <SecaoDoFormulario icone={<IconeCadastros />} titulo="Tamanhos">
            <div className="sm:col-span-2">
              <EditorDeTamanhos form={form} />
            </div>
          </SecaoDoFormulario>
        </>
      )}
    />
  );
}
