import { RotasDeCadastro } from "@/app/RotasDeCadastro";
import { CADASTRO_DE_CATEGORIAS } from "./cadastro";
import { CategoriaFormulario } from "./CategoriaFormulario";
import { CategoriasLista } from "./CategoriasLista";

/** As telas de categoria: raiz (lista) · /novo · /novo/{id} (subcategoria de {id}) · /{id} (consulta) · /{id}/editar · /{id}/duplicar. */
export function CategoriasRotas() {
  return <RotasDeCadastro raiz={CADASTRO_DE_CATEGORIAS.raiz} lista={<CategoriasLista />} formulario={(p) => <CategoriaFormulario {...p} />} />;
}
