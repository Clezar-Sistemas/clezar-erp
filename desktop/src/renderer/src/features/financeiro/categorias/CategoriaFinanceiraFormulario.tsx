import { useEffect } from "react";
import type { UseFormReturn } from "react-hook-form";
import { CampoSelecao } from "@/shared/form/campos";
import { CamposDaCategoria } from "@/app/categorias/CamposDaCategoria";
import { useArvoreDeCategorias } from "@/app/categorias/useArvoreDeCategorias";
import { FormularioDeCadastro } from "@/app/FormularioDeCadastro";
import { atualizarCategoriaFinanceira, criarCategoriaFinanceira, obterArvoreDeCategoriasFinanceiras, obterCategoriaFinanceira, type CategoriaFinanceiraResumo } from "./api";
import { CADASTRO_DE_CATEGORIAS_FINANCEIRAS } from "./cadastro";
import { deCategoriaParaValores, esquemaDeCategoria, NATUREZAS, paraPedido, VALORES_EM_BRANCO, type ValoresDeCategoria } from "./valores";

/**
 * Cadastro, consulta (somente leitura), edição e cópia de uma categoria financeira, em árvore. `de` é a categoria em que a nova
 * nasce (o cadastro aberto por "Nova subcategoria"): já vem escolhida em "Dentro de", com a natureza dela.
 */
export function CategoriaFinanceiraFormulario({ id, editar, duplicar, de }: { id?: string; editar?: boolean; duplicar?: boolean; de?: string }) {
  const arvore = useArvoreDeCategorias(obterArvoreDeCategoriasFinanceiras, CADASTRO_DE_CATEGORIAS_FINANCEIRAS.raiz);
  return (
    <FormularioDeCadastro
      // Outra categoria de origem na mesma aba recomeça o formulário, com o pai certo.
      key={de ?? "principal"}
      textos={CADASTRO_DE_CATEGORIAS_FINANCEIRAS}
      raiz={CADASTRO_DE_CATEGORIAS_FINANCEIRAS.raiz}
      obter={obterCategoriaFinanceira}
      criar={criarCategoriaFinanceira}
      atualizar={atualizarCategoriaFinanceira}
      schema={esquemaDeCategoria}
      valoresEmBranco={{ ...VALORES_EM_BRANCO, parentId: de ?? "" }}
      deRegistro={deCategoriaParaValores}
      paraPedido={paraPedido}
      id={id}
      editar={editar}
      duplicar={duplicar}
      // Só a edição bloqueia a própria categoria e as de baixo; a cópia pode ficar até dentro da original.
      campos={(form, { registro, atualizando }) => (
        <CamposDaCategoria
          form={form}
          titulo={CADASTRO_DE_CATEGORIAS_FINANCEIRAS.dados}
          arvore={arvore}
          editando={atualizando ? (registro?.id ?? null) : null}
          extras={<CampoDaNatureza form={form} arvore={arvore} />}
        />
      )}
    />
  );
}

/**
 * A natureza é da categoria principal: numa subcategoria vale a da categoria de cima, e o campo fica travado nela (e muda junto quando
 * se escolhe outra categoria de cima). O servidor aplica a mesma regra, inclusive a tudo que está abaixo.
 */
function CampoDaNatureza({ form, arvore }: { form: UseFormReturn<ValoresDeCategoria>; arvore: CategoriaFinanceiraResumo[] | null }) {
  const parentId = form.watch("parentId");
  const natureza = form.watch("natureza");
  const herdada = parentId ? arvore?.find((c) => c.id === parentId)?.natureza : undefined;

  useEffect(() => {
    // Sem marcar como alterado: escolher a categoria de cima já é a alteração (e "Nova subcategoria" abre sem alterações).
    if (herdada && natureza !== herdada) form.setValue("natureza", herdada, { shouldDirty: false });
  }, [herdada, natureza, form]);

  return (
    <div className="sm:col-span-2">
      <CampoSelecao
        controle={form.control}
        nome="natureza"
        rotulo="Natureza"
        obrigatorio
        opcoes={NATUREZAS}
        somenteDaLista
        desabilitado={Boolean(herdada)}
        ajuda={herdada ? "Vale a da categoria de cima: é ela que decide se é receita ou despesa." : "Receita é dinheiro que entra; despesa é dinheiro que sai. Vale para tudo que ficar dentro desta categoria."}
      />
    </div>
  );
}
