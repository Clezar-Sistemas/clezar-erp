import { RotasDeCadastro } from "@/app/RotasDeCadastro";
import { CADASTRO_DE_CONTAS_BANCARIAS } from "./cadastro";
import { ContaBancariaFormulario } from "./ContaBancariaFormulario";
import { ContasBancariasLista } from "./ContasBancariasLista";

/** As telas da conta: raiz (lista) · /novo · /{id} (consulta) · /{id}/editar · /{id}/duplicar. */
export function ContasBancariasRotas() {
  return <RotasDeCadastro raiz={CADASTRO_DE_CONTAS_BANCARIAS.raiz} lista={<ContasBancariasLista />} formulario={(p) => <ContaBancariaFormulario {...p} />} />;
}
