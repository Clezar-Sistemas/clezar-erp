import { IconeCadastros } from "@/shared/ui/icones";
import { z } from "zod";
import { FormularioDeCadastro } from "@/app/FormularioDeCadastro";
import { ListaDeCadastro } from "@/app/ListaDeCadastro";
import { RotasDeCadastro } from "@/app/RotasDeCadastro";
import { CampoTexto } from "@/shared/form/campos";
import { SecaoDoFormulario } from "@/shared/form/SecaoDoFormulario";
import type { ColunaGrid } from "@/shared/grid/logica";
import { alterarSituacaoDaEmpresa, atualizarEmpresa, carregarEmpresas, criarEmpresa, obterEmpresa, type Empresa } from "./api";
import { CADASTRO_DE_EMPRESAS } from "./cadastro";

const SIM_NAO = [{ valor: "true", rotulo: "Sim" }, { valor: "false", rotulo: "Não" }];

// Os `id` são os nomes que o servidor publica para ordenar e filtrar (ver EmpresasAdminService).
const COLUNAS: ColunaGrid<Empresa>[] = [
  { id: "nome", titulo: "Nome", celula: (e) => e.nome, larguraPadrao: 320, ordenavel: true, filtro: { tipo: "texto" } },
  { id: "ativo", titulo: "Ativa", celula: (e) => (e.ativo ? "Sim" : "Não"), ordenavel: false, filtro: { tipo: "selecao", opcoes: SIM_NAO, emPilulas: true } },
];

const esquema = z.object({ nome: z.string().trim().min(2, "Informe o nome (mínimo 2 letras).").max(200, "Nome muito longo.") });

/** As telas do cadastro de empresas: lista · /novo · /{id} (consulta) · /{id}/editar. */
export function EmpresasRotas() {
  return (
    <RotasDeCadastro
      raiz={CADASTRO_DE_EMPRESAS.raiz}
      lista={<ListaDeCadastro textos={CADASTRO_DE_EMPRESAS} raiz={CADASTRO_DE_EMPRESAS.raiz} colunas={COLUNAS} carregar={carregarEmpresas} alterarSituacao={alterarSituacaoDaEmpresa} duplicavel={false} />}
      formulario={({ id, editar, duplicar }) => (
        <FormularioDeCadastro
          textos={CADASTRO_DE_EMPRESAS}
          raiz={CADASTRO_DE_EMPRESAS.raiz}
          obter={obterEmpresa}
          criar={criarEmpresa}
          atualizar={atualizarEmpresa}
          schema={esquema}
          valoresEmBranco={{ nome: "" }}
          deRegistro={(e) => ({ nome: e.nome })}
          paraPedido={(v, versao) => ({ nome: v.nome.trim(), versao })}
          id={id}
          editar={editar}
          duplicar={duplicar}
          campos={(form) => (
            <SecaoDoFormulario icone={<IconeCadastros />} titulo={CADASTRO_DE_EMPRESAS.dados}>
              <div className="sm:col-span-2">
                <CampoTexto controle={form.control} nome="nome" rotulo="Nome" obrigatorio />
              </div>
            </SecaoDoFormulario>
          )}
        />
      )}
    />
  );
}
