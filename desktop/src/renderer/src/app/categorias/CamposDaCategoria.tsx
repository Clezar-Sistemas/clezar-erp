import type { ReactNode } from "react";
import type { FieldValues, Path, UseFormReturn } from "react-hook-form";
import { IconeCadastros } from "@/shared/ui/icones";
import { CampoTexto } from "@/shared/form/campos";
import { SecaoDoFormulario } from "@/shared/form/SecaoDoFormulario";
import { SeletorDeCategoria } from "./SeletorDeCategoria";
import type { ResumoDeCategoria, ValoresDeArvore } from "./arvore";

interface Props<T extends FieldValues & ValoresDeArvore, C extends ResumoDeCategoria> {
  form: UseFormReturn<T>;
  /** O título da seção ("Dados da categoria"). */
  titulo: string;
  /** A árvore já carregada (ver `useArvoreDeCategorias`); nula enquanto não chegou. */
  arvore: C[] | null;
  /** A categoria em edição: ela e as de baixo ficam de fora do "Dentro de". Nula no cadastro novo e na cópia. */
  editando: string | null;
  /** Campos próprios da categoria (a natureza, por exemplo), depois do "Dentro de". */
  extras?: ReactNode;
}

/** A seção de dados de toda categoria em árvore: o nome, o "Dentro de" (a categoria de cima) e o que for só dela. */
export function CamposDaCategoria<T extends FieldValues & ValoresDeArvore, C extends ResumoDeCategoria>({ form, titulo, arvore, editando, extras }: Props<T, C>) {
  return (
    <SecaoDoFormulario icone={<IconeCadastros />} titulo={titulo}>
      <div className="sm:col-span-2">
        <CampoTexto controle={form.control} nome={"nome" as Path<T>} rotulo="Nome" obrigatorio />
      </div>
      <div className="sm:col-span-2">
        <SeletorDeCategoria controle={form.control} nome={"parentId" as Path<T>} rotulo="Dentro de" vazio="Nenhuma (categoria principal)" arvore={arvore} editando={editando} />
      </div>
      {extras}
    </SecaoDoFormulario>
  );
}
