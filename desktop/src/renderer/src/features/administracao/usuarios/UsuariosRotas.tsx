import { useState } from "react";
import { IconeCadastros, IconeChave } from "@/shared/ui/icones";
import { z } from "zod";
import { FormularioDeCadastro } from "@/app/FormularioDeCadastro";
import { ListaDeCadastro } from "@/app/ListaDeCadastro";
import { RotasDeCadastro } from "@/app/RotasDeCadastro";
import { CampoTexto } from "@/shared/form/campos";
import { SecaoDoFormulario } from "@/shared/form/SecaoDoFormulario";
import { filtroDeSituacao, type ColunaGrid } from "@/shared/grid/logica";
import { alterarSituacaoDoUsuario, atualizarUsuario, carregarUsuarios, criarUsuario, obterUsuario, type PedidoDeUsuario, type Usuario } from "./api";
import { CADASTRO_DE_USUARIOS } from "./cadastro";
import { CampoDeEmpresas } from "./CampoDeEmpresas";
import { RedefinirSenhaDialogo } from "./RedefinirSenhaDialogo";

const SIM_NAO = [{ valor: "true", rotulo: "Sim" }, { valor: "false", rotulo: "Não" }];

// Os `id` são os nomes que o servidor publica para ordenar e filtrar (ver UsuariosAdminService).
const COLUNAS: ColunaGrid<Usuario>[] = [
  { id: "nome", titulo: "Nome", celula: (u) => u.nome, larguraPadrao: 260, ordenavel: true },
  { id: "login", titulo: "Login", celula: (u) => u.login, larguraPadrao: 200, ordenavel: true },
  { id: "administrador", titulo: "Administrador", celula: (u) => (u.administrador ? "Sim" : "Não"), ordenavel: false, filtro: { tipo: "selecao", opcoes: SIM_NAO } },
  { id: "ativo", titulo: "Ativo", celula: (u) => (u.ativo ? "Sim" : "Não"), ordenavel: false, filtro: filtroDeSituacao() },
];

// Login e senha só valem no cadastro novo; o servidor confere (e devolve o erro no campo certo).
const esquema = z.object({
  nome: z.string().trim().min(2, "Informe o nome (mínimo 2 letras).").max(200, "Nome muito longo."),
  login: z.string().trim().max(100, "Login muito longo."),
  senhaTemporaria: z.string().max(200, "Senha muito longa."),
  empresaIds: z.array(z.string()),
});
type Valores = z.infer<typeof esquema>;

const EM_BRANCO: Valores = { nome: "", login: "", senhaTemporaria: "", empresaIds: [] };

/** A lista de usuários, com a redefinição de senha no menu de cada um. */
function ListaDeUsuarios() {
  const [redefinindo, setRedefinindo] = useState<Usuario | null>(null);
  return (
    <>
      <ListaDeCadastro
        textos={CADASTRO_DE_USUARIOS}
        raiz={CADASTRO_DE_USUARIOS.raiz}
        colunas={COLUNAS}
        carregar={carregarUsuarios}
        alterarSituacao={alterarSituacaoDoUsuario}
        duplicavel={false}
        acoesExtras={(u) => [{ id: "senha", rotulo: "Redefinir senha", icone: <IconeChave />, aoClicar: () => setRedefinindo(u) }]}
      />
      {redefinindo && <RedefinirSenhaDialogo usuario={redefinindo} aoFechar={() => setRedefinindo(null)} />}
    </>
  );
}

/** As telas do cadastro de usuários: lista · /novo · /{id} (consulta) · /{id}/editar. */
export function UsuariosRotas() {
  return (
    <RotasDeCadastro
      raiz={CADASTRO_DE_USUARIOS.raiz}
      lista={<ListaDeUsuarios />}
      formulario={({ id, editar, duplicar }) => (
        <FormularioDeCadastro<Valores, Usuario, PedidoDeUsuario>
          textos={CADASTRO_DE_USUARIOS}
          raiz={CADASTRO_DE_USUARIOS.raiz}
          obter={obterUsuario}
          criar={criarUsuario}
          atualizar={atualizarUsuario}
          schema={esquema}
          valoresEmBranco={EM_BRANCO}
          deRegistro={(u) => ({ nome: u.nome, login: u.login, senhaTemporaria: "", empresaIds: [...u.empresaIds] })}
          paraPedido={(v, versao) => ({ nome: v.nome.trim(), login: v.login.trim(), senhaTemporaria: v.senhaTemporaria, empresaIds: v.empresaIds, versao })}
          id={id}
          editar={editar}
          duplicar={duplicar}
          campos={(form, { registro, atualizando }) => (
            <>
              <SecaoDoFormulario icone={<IconeCadastros />} titulo={CADASTRO_DE_USUARIOS.dados}>
                <div className="sm:col-span-2">
                  <CampoTexto controle={form.control} nome="nome" rotulo="Nome" obrigatorio />
                </div>
                {atualizando ? (
                  <p className="text-sm sm:col-span-2">
                    <span className="text-[0.8rem] text-suave">Login</span>
                    <br />
                    {registro?.login}
                  </p>
                ) : (
                  <>
                    <CampoTexto controle={form.control} nome="login" rotulo="Login" obrigatorio ajuda="Letras, números, ponto, hífen e sublinhado. Não muda depois." transformar={(t) => t.toLowerCase()} />
                    <CampoTexto controle={form.control} nome="senhaTemporaria" rotulo="Senha temporária" tipo="password" obrigatorio ajuda="Mínimo de 8 caracteres, com letras e números, sem o login. O usuário troca na primeira entrada." />
                  </>
                )}
              </SecaoDoFormulario>
              {/* O administrador não usa o sistema de empresa nenhuma: não há o que escolher. */}
              {!registro?.administrador && (
                <SecaoDoFormulario icone={<IconeCadastros />} titulo="Acesso">
                  <div className="sm:col-span-2">
                    <CampoDeEmpresas controle={form.control} nome="empresaIds" />
                  </div>
                </SecaoDoFormulario>
              )}
            </>
          )}
        />
      )}
    />
  );
}
