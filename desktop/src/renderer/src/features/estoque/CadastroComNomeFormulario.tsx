import { IconeCadastros } from "@/shared/ui/icones";
import { CampoTexto } from "@/shared/form/campos";
import { SecaoDoFormulario } from "@/shared/form/SecaoDoFormulario";
import type { CadastroComNome } from "./cadastro";
import { FormularioDeCadastro } from "@/app/FormularioDeCadastro";
import { deRegistroParaValores, esquemaDeRegistro, paraPedido, VALORES_EM_BRANCO } from "./valores";

/** Cadastro, consulta (somente leitura), edição e cópia de um registro com nome (marca ou coleção, ver `CadastroComNome`). */
export function CadastroComNomeFormulario({ cadastro, id, editar, duplicar }: { cadastro: CadastroComNome; id?: string; editar?: boolean; duplicar?: boolean }) {
  return (
    <FormularioDeCadastro
      textos={cadastro}
      raiz={cadastro.raiz}
      obter={cadastro.obter}
      criar={cadastro.criar}
      atualizar={cadastro.atualizar}
      schema={esquemaDeRegistro}
      valoresEmBranco={VALORES_EM_BRANCO}
      deRegistro={deRegistroParaValores}
      paraPedido={paraPedido}
      id={id}
      editar={editar}
      duplicar={duplicar}
      campos={(form) => (
        <SecaoDoFormulario icone={<IconeCadastros />} titulo={cadastro.dados}>
          <div className="sm:col-span-2">
            <CampoTexto controle={form.control} nome="nome" rotulo="Nome" obrigatorio />
          </div>
        </SecaoDoFormulario>
      )}
    />
  );
}
