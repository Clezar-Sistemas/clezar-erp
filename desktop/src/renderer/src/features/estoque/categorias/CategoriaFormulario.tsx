import { useEffect, useMemo, useState } from "react";
import type { UseFormReturn } from "react-hook-form";
import { IconeCadastros } from "@/shared/ui/icones";
import { CampoSelecao, CampoTexto } from "@/shared/form/campos";
import { SecaoDoFormulario } from "@/shared/form/SecaoDoFormulario";
import { FormularioDeCadastro } from "@/features/estoque/FormularioDeCadastro";
import { atualizarCategoria, criarCategoria, obterArvoreDeCategorias, obterCategoria, type CategoriaResumo } from "./api";
import { CADASTRO_DE_CATEGORIAS } from "./cadastro";
import { deCategoriaParaValores, esquemaDeCategoria, opcoesDeCategoriaDeCima, paraPedido, VALORES_EM_BRANCO, type ValoresDeCategoria } from "./valores";

/** Cadastro, consulta (somente leitura), edição e cópia de uma categoria. */
export function CategoriaFormulario({ id, editar, duplicar }: { id?: string; editar?: boolean; duplicar?: boolean }) {
  return (
    <FormularioDeCadastro
      textos={CADASTRO_DE_CATEGORIAS}
      raiz={CADASTRO_DE_CATEGORIAS.raiz}
      obter={obterCategoria}
      criar={criarCategoria}
      atualizar={atualizarCategoria}
      schema={esquemaDeCategoria}
      valoresEmBranco={VALORES_EM_BRANCO}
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
  const [arvore, setArvore] = useState<CategoriaResumo[] | null>(null);
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    let atual = true;
    obterArvoreDeCategorias()
      .then((a) => atual && setArvore(a))
      .catch(() => atual && setFalhou(true));
    return () => {
      atual = false;
    };
  }, []);

  const atual = form.watch("parentId");
  const opcoes = useMemo(() => (arvore ? opcoesDeCategoriaDeCima(arvore, editando, atual).map((c) => ({ valor: c.id, rotulo: c.caminho })) : []), [arvore, editando, atual]);

  return (
    <SecaoDoFormulario icone={<IconeCadastros />} titulo={CADASTRO_DE_CATEGORIAS.dados}>
      <div className="sm:col-span-2">
        <CampoTexto controle={form.control} nome="nome" rotulo="Nome" />
      </div>
      <div className="sm:col-span-2">
        <CampoSelecao
          controle={form.control}
          nome="parentId"
          rotulo="Dentro de"
          vazio="Nenhuma (categoria principal)"
          digitavel
          placeholder={arvore ? "Digite para filtrar" : "Carregando categorias..."}
          opcoes={opcoes}
          ajuda={falhou ? "Não foi possível carregar as categorias. Feche e abra a tela para tentar de novo." : "Deixe vazio para criar uma categoria principal."}
        />
      </div>
    </SecaoDoFormulario>
  );
}
