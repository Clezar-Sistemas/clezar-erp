import { RotasDeCadastro } from "@/app/RotasDeCadastro";
import { CADASTRO_DE_PRODUTOS } from "./cadastro";
import { ProdutoFormulario } from "./ProdutoFormulario";
import { ProdutosLista } from "./ProdutosLista";

/** As telas de produto: raiz (lista) · /novo · /{id} (consulta) · /{id}/editar · /{id}/duplicar. */
export function ProdutosRotas() {
  return <RotasDeCadastro raiz={CADASTRO_DE_PRODUTOS.raiz} lista={<ProdutosLista />} formulario={(p) => <ProdutoFormulario {...p} />} />;
}
