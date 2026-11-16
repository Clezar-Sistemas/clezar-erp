import { RotasDeCadastro } from "@/app/RotasDeCadastro";
import { CADASTRO_DE_CATEGORIAS_FINANCEIRAS } from "./cadastro";
import { CategoriaFinanceiraFormulario } from "./CategoriaFinanceiraFormulario";
import { CategoriasFinanceirasLista } from "./CategoriasFinanceirasLista";

/** As telas de categoria financeira: raiz (lista) · /novo · /novo/{id} (subcategoria de {id}) · /{id} (consulta) · /{id}/editar · /{id}/duplicar. */
export function CategoriasFinanceirasRotas() {
  return <RotasDeCadastro raiz={CADASTRO_DE_CATEGORIAS_FINANCEIRAS.raiz} lista={<CategoriasFinanceirasLista />} formulario={(p) => <CategoriaFinanceiraFormulario {...p} />} />;
}
