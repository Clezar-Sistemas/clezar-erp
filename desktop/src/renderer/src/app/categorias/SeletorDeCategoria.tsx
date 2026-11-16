import { useCallback, useMemo } from "react";
import { useWatch, type Control, type FieldValues, type Path, type PathValue } from "react-hook-form";
import { CampoSelecao } from "@/shared/form/campos";
import { CategoriaNaArvore } from "./CategoriaNaArvore";
import { filtrarNaArvore, opcoesDeCategoriaDeCima, type ResumoDeCategoria } from "./arvore";

interface Props<T extends FieldValues, C extends ResumoDeCategoria> {
  controle: Control<T>;
  nome: Path<T>;
  rotulo: string;
  /** O texto da escolha "nenhuma" ("Nenhuma (categoria principal)"). */
  vazio: string;
  ajuda?: string;
  /** A árvore já carregada (ver `useArvoreDeCategorias`); nula enquanto não chegou. */
  arvore: C[] | null;
  /** A categoria que está sendo editada: ela e as de baixo ficam de fora, para não fazer ciclo. Sem ela, todas as ativas valem. */
  editando?: string | null;
}

/**
 * Seletor de categoria em árvore: mostra cada uma no lugar dela, e ao digitar traz as achadas com as de cima e as de baixo.
 * Serve ao "Dentro de" da própria categoria e à categoria de um produto ou de um lançamento.
 */
export function SeletorDeCategoria<T extends FieldValues, C extends ResumoDeCategoria>({ controle, nome, rotulo, vazio, ajuda, arvore, editando = null }: Props<T, C>) {
  const atual = (useWatch({ control: controle, name: nome }) ?? "") as PathValue<T, Path<T>> & string;
  // As que podem ser escolhidas, na ordem da árvore.
  const escolhiveis = useMemo(() => (arvore ? opcoesDeCategoriaDeCima(arvore, editando, atual) : null), [arvore, editando, atual]);
  const comoOpcao = (c: C) => ({ valor: c.id, rotulo: c.caminho, conteudo: <CategoriaNaArvore categoria={c} />, esmaecida: !c.encontrada });
  const opcoes = useMemo(
    () =>
      escolhiveis
        ? escolhiveis.map(comoOpcao)
        // Antes de a árvore chegar, a categoria já escolhida (edição, ou "Nova subcategoria") não pode aparecer como o id dela.
        : atual
          ? [{ valor: atual, rotulo: "Carregando..." }]
          : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
