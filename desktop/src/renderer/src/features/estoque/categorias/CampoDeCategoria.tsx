import { useCallback, useEffect, useMemo, useState } from "react";
import { useAoMudar } from "@/shared/lib/mudancas";
import { useNotificar } from "@/shared/ui/Toasts";
import { useWatch, type Control, type FieldValues, type Path, type PathValue } from "react-hook-form";
import { CampoSelecao } from "@/shared/form/campos";
import { obterArvoreDeCategorias, type CategoriaResumo } from "./api";
import { CADASTRO_DE_CATEGORIAS } from "./cadastro";
import { CategoriaNaArvore } from "./CategoriaNaArvore";
import { filtrarNaArvore, opcoesDeCategoriaDeCima } from "./valores";

interface Props<T extends FieldValues> {
  controle: Control<T>;
  nome: Path<T>;
  rotulo: string;
  /** O texto da escolha "nenhuma" ("Nenhuma (categoria principal)"). */
  vazio: string;
  ajuda?: string;
  /** A categoria que está sendo editada: ela e as de baixo ficam de fora, para não fazer ciclo. Sem ela, todas as ativas valem. */
  editando?: string | null;
}

/**
 * Seletor de categoria em árvore: mostra cada uma no lugar dela, e ao digitar traz as achadas com as de cima e as de baixo.
 * Serve ao "Dentro de" da própria categoria e à categoria de um produto.
 */
export function CampoDeCategoria<T extends FieldValues>({ controle, nome, rotulo, vazio, ajuda, editando = null }: Props<T>) {
  const [arvore, setArvore] = useState<CategoriaResumo[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const notificar = useNotificar();
  // Categoria criada, editada ou inativada em outra tela: a árvore é buscada de novo.
  const [rodada, setRodada] = useState(0);
  useAoMudar(CADASTRO_DE_CATEGORIAS.raiz, useCallback(() => setRodada((r) => r + 1), []));

  useEffect(() => {
    let atual = true;
    obterArvoreDeCategorias()
      .then((a) => atual && setArvore(a))
      .catch(() => atual && setFalhou(true));
    return () => {
      atual = false;
    };
  }, [rodada]);

  // Falhou ao buscar a árvore: avisa por toast (não ocupa o formulário).
  useEffect(() => {
    if (falhou) notificar({ tipo: "erro", texto: "Não foi possível carregar as categorias. Feche e abra a tela para tentar de novo." });
  }, [falhou, notificar]);

  const atual = (useWatch({ control: controle, name: nome }) ?? "") as PathValue<T, Path<T>> & string;
  // As que podem ser escolhidas, na ordem da árvore.
  const escolhiveis = useMemo(() => (arvore ? opcoesDeCategoriaDeCima(arvore, editando, atual) : null), [arvore, editando, atual]);
  const comoOpcao = (c: CategoriaResumo) => ({ valor: c.id, rotulo: c.caminho, conteudo: <CategoriaNaArvore categoria={c} />, esmaecida: !c.encontrada });
  const opcoes = useMemo(
    () =>
      escolhiveis
        ? escolhiveis.map(comoOpcao)
        // Antes de a árvore chegar, a categoria já escolhida (edição, ou "Nova subcategoria") não pode aparecer como o id dela.
        : atual
          ? [{ valor: atual, rotulo: "Carregando..." }]
          : [],
    [escolhiveis, atual],
  );
  // Ao digitar, cada achada vem no lugar dela na árvore (com as de cima e as de baixo esmaecidas), não solta.
  const filtrar = useCallback((_: unknown, consulta: string) => (escolhiveis ? filtrarNaArvore(escolhiveis, consulta).map(comoOpcao) : []), [escolhiveis]);

  return (
    <CampoSelecao
      controle={controle}
      nome={nome}
      rotulo={rotulo}
      vazio={vazio}
      digitavel
      somenteDaLista
      vazioSemTexto
      filtrar={filtrar}
      placeholder={arvore ? "Digite para filtrar" : "Carregando categorias..."}
      opcoes={opcoes}
      ajuda={ajuda}
    />
  );
}
