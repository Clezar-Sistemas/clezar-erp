import { IconeCadastros } from "@/shared/ui/icones";
import { z } from "zod";
import type { ComponentProps } from "react";
import { FormularioDeCadastro } from "@/app/FormularioDeCadastro";
import { ListaDeCadastro } from "@/app/ListaDeCadastro";
import { RotasDeCadastro } from "@/app/RotasDeCadastro";
import { CampoTexto } from "@/shared/form/campos";
import { SecaoDoFormulario } from "@/shared/form/SecaoDoFormulario";
import type { ColunaGrid } from "@/shared/grid/logica";
import { alterarSituacaoDaEmpresa, atualizarEmpresa, atualizarMinhaEmpresa, carregarEmpresas, carregarMinhasEmpresas, criarEmpresa, obterEmpresa, obterMinhaEmpresa, type Empresa, type PedidoDeEmpresa, type ResultadoDaEmpresa } from "./api";
import { CADASTRO_DE_EMPRESAS, CADASTRO_DE_MINHAS_EMPRESAS } from "./cadastro";
import { CampoDeImagem, imagemDoPedido } from "@/shared/form/CampoDeImagem";
import { CampoDeCor } from "./CampoDeCor";

const SIM_NAO = [{ valor: "true", rotulo: "Sim" }, { valor: "false", rotulo: "Não" }];

// Os `id` são os nomes que o servidor publica para ordenar e filtrar (ver EmpresasAdminService).
const COLUNAS: ColunaGrid<Empresa>[] = [
  { id: "nome", titulo: "Nome", celula: (e) => e.nome, larguraPadrao: 320, ordenavel: true, filtro: { tipo: "texto" } },
  { id: "ativo", titulo: "Ativa", celula: (e) => (e.ativo ? "Sim" : "Não"), ordenavel: false, filtro: { tipo: "selecao", opcoes: SIM_NAO, emPilulas: true } },
];

const esquema = z.object({ nome: z.string().trim().min(2, "Informe o nome (mínimo 2 letras).").max(200, "Nome muito longo."), logo: z.string(), cor: z.string(),
  whatsapp: z.string().trim().refine((v) => v === "" || (/^[\d ()+-]+$/.test(v) && /^(\D*\d){10,13}\D*$/.test(v)), "Informe o WhatsApp com DDD."),
  instagram: z.string().trim().regex(/^@?[A-Za-z0-9._]{0,30}$/, "Informe só o usuário do Instagram."),
  endereco: z.string().trim().max(200, "Máximo de 200 caracteres."),
});

type Formulario = typeof FormularioDeCadastro<z.infer<typeof esquema>, Empresa, PedidoDeEmpresa>;

/** O que o formulário de empresa tem de igual nos dois cadastros (o da administração e o do próprio usuário). */
const FORMULARIO: Pick<ComponentProps<Formulario>, "schema" | "valoresEmBranco" | "deRegistro" | "paraPedido" | "campos"> = {
  schema: esquema,
  valoresEmBranco: { nome: "", logo: "", cor: "", whatsapp: "", instagram: "", endereco: "" },
  deRegistro: (e) => ({ nome: e.nome, logo: e.logoUrl ?? "", cor: e.cor ?? "", whatsapp: e.whatsapp ?? "", instagram: e.instagram ?? "", endereco: e.endereco ?? "" }),
  paraPedido: (v, versao) => ({ nome: v.nome.trim(), versao, logoBase64: imagemDoPedido(v.logo), cor: v.cor, whatsapp: v.whatsapp.trim(), instagram: v.instagram.trim(), endereco: v.endereco.trim() }),
  campos: (form) => (
    <SecaoDoFormulario icone={<IconeCadastros />} titulo={CADASTRO_DE_EMPRESAS.dados}>
      <div className="sm:col-span-2">
        <CampoTexto controle={form.control} nome="nome" rotulo="Nome" obrigatorio />
      </div>
      <div className="sm:col-span-2">
        <CampoDeImagem controle={form.control} nome="logo" coisa="logo" alt="Logo da empresa" descricao="Logo: aparece no Início da barra lateral. Prefira uma imagem quadrada." />
      </div>
      <div className="sm:col-span-2">
        <CampoDeCor controle={form.control} />
      </div>
      <CampoTexto controle={form.control} nome="whatsapp" rotulo="WhatsApp" ajuda="Com DDD. Sai no catálogo." />
      <CampoTexto controle={form.control} nome="instagram" rotulo="Instagram" />
      <div className="sm:col-span-2">
        <CampoTexto controle={form.control} nome="endereco" rotulo="Endereço" />
      </div>
    </SecaoDoFormulario>
  ),
};

/** As telas do cadastro de empresas: lista · /novo · /{id} (consulta) · /{id}/editar. */
export function EmpresasRotas() {
  return (
    <RotasDeCadastro
      raiz={CADASTRO_DE_EMPRESAS.raiz}
      lista={<ListaDeCadastro textos={CADASTRO_DE_EMPRESAS} raiz={CADASTRO_DE_EMPRESAS.raiz} colunas={COLUNAS} carregar={carregarEmpresas} alterarSituacao={alterarSituacaoDaEmpresa} duplicavel={false} />}
      formulario={({ id, editar, duplicar }) => (
        <FormularioDeCadastro
          {...FORMULARIO}
          textos={CADASTRO_DE_EMPRESAS}
          raiz={CADASTRO_DE_EMPRESAS.raiz}
          obter={obterEmpresa}
          criar={criarEmpresa}
          atualizar={atualizarEmpresa}
          id={id}
          editar={editar}
          duplicar={duplicar}
        />
      )}
    />
  );
}

/** O cadastro nunca cria por aqui; se alguém chegar à rota de novo, a lista aparece no lugar. */
const naoCria = async (): Promise<ResultadoDaEmpresa> => ({ ok: false, erro: "Só a administração cadastra empresas." }) as ResultadoDaEmpresa;

/**
 * Configurações → Cadastro de empresa: o usuário vê e edita as empresas dele, sem criar nem inativar. `aoSalvar` deixa o app
 * buscar de novo a sessão, para o nome, a logo e a cor mudarem na hora.
 */
export function MinhasEmpresasRotas({ aoSalvar }: { aoSalvar: () => void }) {
  const raiz = CADASTRO_DE_MINHAS_EMPRESAS.raiz;
  const lista = <ListaDeCadastro textos={CADASTRO_DE_MINHAS_EMPRESAS} raiz={raiz} colunas={COLUNAS.filter((c) => c.id !== "ativo")} carregar={carregarMinhasEmpresas} duplicavel={false} criavel={false} />;

  async function atualizar(id: string, pedido: PedidoDeEmpresa) {
    const resultado = await atualizarMinhaEmpresa(id, pedido);
    if (resultado.ok) aoSalvar();
    return resultado;
  }

  return (
    <RotasDeCadastro
      raiz={raiz}
      lista={lista}
      formulario={({ id, editar }) =>
        id ? <FormularioDeCadastro {...FORMULARIO} textos={CADASTRO_DE_MINHAS_EMPRESAS} raiz={raiz} obter={obterMinhaEmpresa} criar={naoCria} atualizar={atualizar} id={id} editar={editar} /> : lista
      }
    />
  );
}
