import { CamposDaCategoria } from "@/app/categorias/CamposDaCategoria";
import { useArvoreDeCategorias } from "@/app/categorias/useArvoreDeCategorias";
import { FormularioDeCadastro } from "@/app/FormularioDeCadastro";
import { atualizarCategoria, criarCategoria, obterArvoreDeCategorias, obterCategoria } from "./api";
import { CADASTRO_DE_CATEGORIAS } from "./cadastro";
import { deCategoriaParaValores, esquemaDeCategoria, paraPedido, VALORES_EM_BRANCO } from "./valores";

/**
 * Cadastro, consulta (somente leitura), edição e cópia de uma categoria. `de` é a categoria em que a nova nasce (o cadastro
 * aberto por "Nova subcategoria"): já vem escolhida em "Dentro de", e sem mexer em nada o formulário não conta como alterado.
 */
export function CategoriaFormulario({ id, editar, duplicar, de }: { id?: string; editar?: boolean; duplicar?: boolean; de?: string }) {
  const arvore = useArvoreDeCategorias(obterArvoreDeCategorias, CADASTRO_DE_CATEGORIAS.raiz);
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
      campos={(form, { registro, atualizando }) => (
        <CamposDaCategoria form={form} titulo={CADASTRO_DE_CATEGORIAS.dados} arvore={arvore} editando={atualizando ? (registro?.id ?? null) : null} />
      )}
    />
  );
}
