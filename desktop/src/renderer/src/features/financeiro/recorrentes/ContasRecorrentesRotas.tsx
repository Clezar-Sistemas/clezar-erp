import { RotasDeCadastro } from "@/app/RotasDeCadastro";
import { CADASTRO_DE_CONTAS_RECORRENTES } from "./cadastro";
import { ContaRecorrenteFormulario } from "./ContaRecorrenteFormulario";
import { ContasRecorrentesLista } from "./ContasRecorrentesLista";

/** As telas da conta recorrente: raiz (lista) · /novo · /{id} (consulta) · /{id}/editar · /{id}/duplicar. */
export function ContasRecorrentesRotas() {
  return <RotasDeCadastro raiz={CADASTRO_DE_CONTAS_RECORRENTES.raiz} lista={<ContasRecorrentesLista />} formulario={(p) => <ContaRecorrenteFormulario {...p} />} />;
}
