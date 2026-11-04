import { IconeCadastros } from "@/shared/ui/icones";
import type { UseFormReturn } from "react-hook-form";
import { CampoTexto } from "@/shared/form/campos";
import { SecaoDoFormulario } from "@/shared/form/SecaoDoFormulario";
import { FormularioDeCadastro } from "@/features/estoque/FormularioDeCadastro";
import { atualizarCategoria, criarCategoria, obterCategoria } from "./api";
import { CADASTRO_DE_CATEGORIAS } from "./cadastro";
import { CampoDeCategoria } from "./CampoDeCategoria";
import { deCategoriaParaValores, esquemaDeCategoria, paraPedido, VALORES_EM_BRANCO, type ValoresDeCategoria } from "./valores";

/**
 * Cadastro, consulta (somente leitura), edição e cópia de uma categoria. `de` é a categoria em que a nova nasce (o cadastro
 * aberto por "Nova subcategoria"): já vem escolhida em "Dentro de", e sem mexer em nada o formulário não conta como alterado.
 */
export function CategoriaFormulario({ id, editar, duplicar, de }: { id?: string; editar?: boolean; duplicar?: boolean; de?: string }) {
  return (
    <FormularioDeCadastro
      // Outra categoria de origem na mesma aba recomeça o formulário, com o pai certo.
      key={de ?? "principal"}
      textos={CADASTRO_DE_CATEGORIAS}
      raiz={CADASTRO_DE_CATEGORIAS.raiz}
      obter={obterCategoria}
      criar={criarCategoria}
      atualizar={atualizarCategoria}
      schema={esquemaDeCategoria}
      valoresEmBranco={{ ...VALORES_EM_BRANCO, parentId: de ?? "" }}
      deRegistro={deCategoriaParaValores}
      paraPedido={paraPedido}
      id={id}
      editar={editar}
      duplicar={duplicar}
      // Só a edição bloqueia a própria categoria e as de baixo; a cópia pode ficar até dentro da original.
      campos={(form, { registro, atualizando }) => <CamposDaCategoria form={form} editando={atualizando ? (registro?.id ?? null) : null} />}
    />
  );
}

function CamposDaCategoria({ form, editando }: { form: UseFormReturn<ValoresDeCategoria>; editando: string | null }) {
  return (
    <SecaoDoFormulario icone={<IconeCadastros />} titulo={CADASTRO_DE_CATEGORIAS.dados}>
      <div className="sm:col-span-2">
        <CampoTexto controle={form.control} nome="nome" rotulo="Nome" obrigatorio />
      </div>
      <div className="sm:col-span-2">
        <CampoDeCategoria
          controle={form.control}
          nome="parentId"
          rotulo="Dentro de"
          vazio="Nenhuma (categoria principal)"
          editando={editando}
        />
      </div>
    </SecaoDoFormulario>
  );
}
