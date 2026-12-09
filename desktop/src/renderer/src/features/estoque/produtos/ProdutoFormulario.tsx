import { IconeProduto, IconeCarteira, IconeGrade, IconeSelo } from "@/shared/ui/icones";
import { useCallback, useRef, type RefObject } from "react";
import type { UseFormReturn } from "react-hook-form";
import { useNotificar } from "@/shared/ui/Toasts";
import { paraBase64 } from "@/shared/lib/imagem";
import { CampoDuasOpcoes, CampoFlag, CampoSelecao, CampoTexto, CampoValor } from "@/shared/form/campos";
import { SecaoDoFormulario } from "@/shared/form/SecaoDoFormulario";
import { FormularioDeCadastro } from "@/app/FormularioDeCadastro";
import { carregarMarcas } from "@/features/estoque/marcas/api";
import { CADASTRO_DE_MARCAS } from "@/features/estoque/marcas/cadastro";
import { carregarColecoes } from "@/features/estoque/colecoes/api";
import { CADASTRO_DE_COLECOES } from "@/features/estoque/colecoes/cadastro";
import { carregarComposicoes } from "@/features/estoque/composicoes/api";
import { CADASTRO_DE_COMPOSICOES } from "@/features/estoque/composicoes/cadastro";
import { carregarGrades } from "@/features/estoque/grades/api";
import { CADASTRO_DE_GRADES } from "@/features/estoque/grades/cadastro";
import { CampoDeCategoria } from "@/features/estoque/categorias/CampoDeCategoria";
import { adicionarImagem, atualizarProduto, criarProduto, obterProduto, type PedidoDeProduto, type ProdutoCompleto } from "./api";
import { CADASTRO_DE_PRODUTOS } from "./cadastro";
import { CampoDeSelos } from "./CampoDeSelos";
import { EstoqueInicial } from "./EstoqueInicial";
import { ImagensDoProduto, useFotosDoProduto } from "./ImagensDoProduto";
import { PrecosPorTamanho } from "./PrecosPorTamanho";
import { SkusDoProduto } from "./SkusDoProduto";
import { useOpcoesDoCadastro } from "@/shared/form/useOpcoesDoCadastro";
import { deProdutoParaValores, esquemaDeProduto, paraPedido, VALORES_EM_BRANCO, type ValoresDeProduto } from "./valores";

/** Cadastro, consulta (somente leitura), edição e cópia de um produto (REF), com dados, preços e grade em sequência e as fotos numa coluna ao lado. */
export function ProdutoFormulario({ id, editar, duplicar }: { id?: string; editar?: boolean; duplicar?: boolean }) {
  const notificar = useNotificar();
  // As fotos escolhidas no cadastro novo esperam aqui até o produto existir.
  const fotosPendentes = useRef<Blob[]>([]);

  const criar = useCallback(
    async (pedido: PedidoDeProduto) => {
      const resultado = await criarProduto(pedido);
      if (resultado.ok && resultado.registro && fotosPendentes.current.length > 0) {
        let falhas = 0;
        // Em ordem: a primeira vira a principal.
        for (const foto of fotosPendentes.current) {
          const { produto } = await adicionarImagem(resultado.registro.id, await paraBase64(foto));
          if (!produto) falhas++;
        }
        if (falhas > 0) notificar({ tipo: "erro", texto: `O produto foi cadastrado, mas ${falhas} foto(s) não subiram. Abra o produto para enviar de novo.` });
      }
      return resultado;
    },
    [notificar],
  );

  return (
    <FormularioDeCadastro
      textos={CADASTRO_DE_PRODUTOS}
      largo
      raiz={CADASTRO_DE_PRODUTOS.raiz}
      obter={obterProduto}
      criar={criar}
      atualizar={atualizarProduto}
      schema={esquemaDeProduto}
      valoresEmBranco={VALORES_EM_BRANCO}
      deRegistro={deProdutoParaValores}
      paraPedido={paraPedido}
      id={id}
      editar={editar}
      duplicar={duplicar}
      // Recria quando o produto muda no servidor, para mostrar as fotos de agora.
      campos={(form, { registro, atualizando }) => <CamposDoProduto key={registro ? `${registro.id}:${registro.versao}` : "novo"} form={form} registro={registro} atualizando={atualizando} fotosPendentes={fotosPendentes} />}
    />
  );
}

function CamposDoProduto({ form, registro, atualizando, fotosPendentes }: { form: UseFormReturn<ValoresDeProduto>; registro: ProdutoCompleto | null; atualizando: boolean; fotosPendentes: RefObject<Blob[]> }) {
  const marcas = useOpcoesDoCadastro(carregarMarcas, form.watch("marcaId"), registro?.marca, CADASTRO_DE_MARCAS.raiz, "as marcas");
  const colecoes = useOpcoesDoCadastro(carregarColecoes, form.watch("colecaoId"), registro?.colecao, CADASTRO_DE_COLECOES.raiz, "as coleções");
  const composicoes = useOpcoesDoCadastro(carregarComposicoes, form.watch("composicaoId"), registro?.composicao, CADASTRO_DE_COMPOSICOES.raiz, "as composições");
  const gradeId = form.watch("gradeId");
  const grades = useOpcoesDoCadastro(carregarGrades, gradeId, registro?.grade, CADASTRO_DE_GRADES.raiz, "as grades");
  // Os tamanhos da grade escolhida, na ordem dela: alimentam o estoque inicial do cadastro novo.
  const tamanhosDaGrade = grades.registros?.find((g) => g.id === gradeId)?.tamanhos ?? [];
  const fotos = useFotosDoProduto(registro && atualizando ? registro.id : undefined, registro && atualizando ? registro.imagens : [], fotosPendentes);

  return (
    // Os campos numa coluna e as fotos ao lado; em janela estreita as fotos vão para baixo.
    <div className="grid items-start gap-8 @3xl:grid-cols-[minmax(0,1fr)_30rem]">
      <div className="flex min-w-0 flex-col gap-6">
        <SecaoDoFormulario icone={<IconeProduto />} titulo={CADASTRO_DE_PRODUTOS.dados} className="sm:grid-cols-3">
          <div className="sm:col-span-2">
            <CampoTexto controle={form.control} nome="nome" rotulo="Nome" obrigatorio />
          </div>
          <CampoTexto controle={form.control} nome="referencia" rotulo="Referência" />

          <CampoSelecao controle={form.control} nome="marcaId" rotulo="Marca" obrigatorio digitavel somenteDaLista opcoes={marcas.opcoes} />
          <CampoSelecao controle={form.control} nome="colecaoId" rotulo="Coleção" vazio="Sem coleção" digitavel somenteDaLista vazioSemTexto opcoes={colecoes.opcoes} />
          <CampoSelecao controle={form.control} nome="composicaoId" rotulo="Composição" vazio="Sem composição" digitavel somenteDaLista vazioSemTexto opcoes={composicoes.opcoes} />

          <div className="sm:col-span-2">
            <CampoDeCategoria controle={form.control} nome="categoriaId" rotulo="Categoria" vazio="Sem categoria" />
          </div>
          <CampoDuasOpcoes controle={form.control} nome="fechado" rotulo="Modalidade" opcaoFalsa="Aberto" opcaoVerdadeira="Fechado" />
        </SecaoDoFormulario>

        <SecaoDoFormulario icone={<IconeCarteira />} titulo="Preços" className="sm:grid-cols-3">
          <CampoValor controle={form.control} nome="precoVarejo" rotulo="Preço de varejo" />
          <CampoValor controle={form.control} nome="precoAtacado" rotulo="Preço de atacado" />
          <CampoValor controle={form.control} nome="custo" rotulo="Custo" ajuda="Só para a margem. Zerado = não informado." />
          <CampoFlag controle={form.control} nome="precoPorTamanho" rotulo="Preço por tamanho" ajuda="Cada tamanho pode ter o seu preço; o que ficar em branco usa o do produto." />
          {form.watch("precoPorTamanho") && <PrecosPorTamanho form={form} tamanhos={registro && atualizando ? registro.skus.map((s) => s.tamanho) : tamanhosDaGrade} />}
        </SecaoDoFormulario>

        <SecaoDoFormulario icone={<IconeGrade />} titulo="Grade e tamanhos" className="items-start sm:grid-cols-12">
          <div className="sm:col-span-4">
            <CampoSelecao
              controle={form.control}
              nome="gradeId"
              rotulo="Grade"
              obrigatorio
              digitavel
              somenteDaLista
              opcoes={grades.opcoes}
              // A grade se escolhe na criação; depois dela saem os SKUs e ela não muda mais.
              desabilitado={atualizando}
              ajuda={atualizando ? "A grade não muda depois de cadastrada." : "Cada tamanho vira um SKU."}
            />
          </div>
          <div className="sm:col-span-8">
            {registro && atualizando ? <SkusDoProduto produtoId={registro.id} skus={registro.skus} /> : <EstoqueInicial form={form} tamanhos={tamanhosDaGrade} />}
          </div>
        </SecaoDoFormulario>

        <SecaoDoFormulario icone={<IconeSelo />} titulo="Selos">
          <div className="sm:col-span-2">
            <CampoDeSelos controle={form.control} atuais={registro?.selos ?? []} />
          </div>
        </SecaoDoFormulario>
      </div>

      <ImagensDoProduto fotos={fotos} />
    </div>
  );
}
