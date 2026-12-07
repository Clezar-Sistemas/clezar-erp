import { useCallback } from "react";
import { z } from "zod";
import { FormularioDeCadastro } from "@/app/FormularioDeCadastro";
import { ListaDeCadastro } from "@/app/ListaDeCadastro";
import { RotasDeCadastro } from "@/app/RotasDeCadastro";
import { CampoDeImagem, imagemDoPedido } from "@/shared/form/CampoDeImagem";
import { CampoTexto } from "@/shared/form/campos";
import { SecaoDoFormulario } from "@/shared/form/SecaoDoFormulario";
import type { ColunaGrid } from "@/shared/grid/logica";
import { IconeCadastros } from "@/shared/ui/icones";
import { useNotificar } from "@/shared/ui/Toasts";
import { alterarSituacaoDoSelo, atualizarSelo, carregarSelos, criarSelo, obterSelo, type PedidoDeSelo, type ResultadoDoSelo, type SeloResumo } from "./api";
import { CADASTRO_DE_SELOS } from "./cadastro";

const SIM_NAO = [{ valor: "true", rotulo: "Sim" }, { valor: "false", rotulo: "Não" }];

// Os `id` são os nomes que o servidor publica para ordenar e filtrar (ver CadastroComNomeService).
const COLUNAS: ColunaGrid<SeloResumo>[] = [
  { id: "imagem", titulo: "Imagem", celula: (s) => (s.imagemUrl ? <img src={s.imagemUrl} alt="" className="size-8 object-contain" /> : "—"), larguraPadrao: 90, ordenavel: false },
  { id: "nome", titulo: "Nome", celula: (s) => s.nome, larguraPadrao: 320, ordenavel: true, filtro: { tipo: "texto" } },
  { id: "ativo", titulo: "Ativo", celula: (s) => (s.ativo ? "Sim" : "Não"), ordenavel: true, agrupavel: true, filtro: { tipo: "selecao", opcoes: SIM_NAO, emPilulas: true } },
];

const esquema = z.object({ nome: z.string().trim().min(2, "Informe o nome (mínimo 2 letras).").max(100, "Nome muito longo."), imagem: z.string() });

export function SelosRotas() {
  const notificar = useNotificar();
  const avisar = useCallback(
    (resultado: ResultadoDoSelo) => {
      if (resultado.imagemFalhou) notificar({ tipo: "erro", texto: "O selo foi salvo, mas a imagem não subiu. Abra o selo para enviar de novo." });
      return resultado;
    },
    [notificar],
  );
  const criar = useCallback(async (pedido: PedidoDeSelo) => avisar(await criarSelo(pedido)), [avisar]);
  const atualizar = useCallback(async (id: string, pedido: PedidoDeSelo) => avisar(await atualizarSelo(id, pedido)), [avisar]);
  const raiz = CADASTRO_DE_SELOS.raiz;

  return (
    <RotasDeCadastro
      raiz={raiz}
      lista={<ListaDeCadastro textos={CADASTRO_DE_SELOS} raiz={raiz} colunas={COLUNAS} carregar={carregarSelos} alterarSituacao={alterarSituacaoDoSelo} />}
      formulario={({ id, editar, duplicar }) => (
        <FormularioDeCadastro
          textos={CADASTRO_DE_SELOS}
          raiz={raiz}
          obter={obterSelo}
          criar={criar}
          atualizar={atualizar}
          schema={esquema}
          valoresEmBranco={{ nome: "", imagem: "" }}
          // A cópia começa sem imagem: o endereço da original não serve para enviar de novo.
          deRegistro={(s) => ({ nome: s.nome, imagem: duplicar ? "" : (s.imagemUrl ?? "") })}
          paraPedido={(v, versao): PedidoDeSelo => ({ nome: v.nome.trim(), versao, imagem: imagemDoPedido(v.imagem) })}
          id={id}
          editar={editar}
          duplicar={duplicar}
          campos={(form) => (
            <SecaoDoFormulario icone={<IconeCadastros />} titulo={CADASTRO_DE_SELOS.dados}>
              <div className="sm:col-span-2">
                <CampoTexto controle={form.control} nome="nome" rotulo="Nome" obrigatorio />
              </div>
              <div className="sm:col-span-2">
                <CampoDeImagem controle={form.control} nome="imagem" coisa="imagem" alt="Imagem do selo" descricao="Imagem opcional: aparece junto do produto no catálogo. Prefira quadrada e com fundo transparente." />
              </div>
            </SecaoDoFormulario>
          )}
        />
      )}
    />
  );
}
