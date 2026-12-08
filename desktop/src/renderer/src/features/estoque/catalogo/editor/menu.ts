import { createElement } from "react";
import type { ItemDoMenu } from "@/shared/ui/MenuDeAcoes";
import { Icone, tecla, type NomeDoIcone } from "./icones";
import type { Editor } from "./useEditor";

/** O menu do botão direito na prancheta. */
export function itensDoMenu(editor: Editor): ItemDoMenu[] {
  const nada = editor.selecionados.length === 0 ? "Selecione um elemento." : undefined;
  const item = (id: string, rotulo: string, icone: NomeDoIcone, aoClicar: () => void, indisponivelPorque?: string): ItemDoMenu => ({ id, rotulo, icone: createElement(Icone, { nome: icone, tamanho: 15 }), aoClicar, indisponivelPorque });
  const bloqueados = editor.selecionados.length > 0 && editor.selecionados.every((e) => e.bloqueado);
  const travados = editor.elementos.filter((e) => e.bloqueado).map((e) => e.id);
  return [
    item("copiar", `Copiar  ${tecla("mod", "C")}`, "duplicar", editor.copiar, nada),
    item("colar", `Colar  ${tecla("mod", "V")}`, "mais", editor.colar, editor.temCopia() ? undefined : "Nada copiado."),
    item("duplicar", `Duplicar  ${tecla("mod", "D")}`, "duplicar", editor.duplicar, nada),
    item("excluir", "Excluir  Del", "lixeira", editor.excluir, nada),
    item("bloquear", bloqueados ? "Desbloquear" : "Bloquear", bloqueados ? "cadeadoAberto" : "cadeado", () => editor.mudar(editor.selecao, { bloqueado: bloqueados ? undefined : true }), nada),
    ...(travados.length > 0 ? [item("desbloquear-tudo", "Desbloquear tudo", "cadeadoAberto", () => editor.mudar(travados, { bloqueado: undefined }))] : []),
    item("frente", "Trazer para frente", "paraFrente", () => editor.reordenar("frente"), nada),
    item("fundo", "Enviar para trás", "paraTras", () => editor.reordenar("fundo"), nada),
    item("agrupar", `Agrupar  ${tecla("mod", "G")}`, "grupo", editor.agrupar, editor.livres.length < 2 ? "Selecione dois ou mais." : undefined),
    item("desagrupar", `Desagrupar  ${tecla("mod", "shift", "G")}`, "grupo", editor.desagrupar, editor.selecionados.some((e) => e.grupo) ? undefined : "Não há grupo selecionado."),
  ];
}
