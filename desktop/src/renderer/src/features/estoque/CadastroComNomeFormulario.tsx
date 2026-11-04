import { useEffect, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Carregando, EstadoErro } from "@/shared/ui/Estados";
import { IconeCadastros, IconeLapis } from "@/shared/ui/icones";
import { CampoTexto } from "@/shared/form/campos";
import { SecaoDoFormulario } from "@/shared/form/SecaoDoFormulario";
import { FormularioPadrao } from "@/shared/form/FormularioPadrao";
import { classificarResposta, type ErroDeTela } from "@/shared/lib/erros";
import { useNavegacao } from "@/app/navegacao";
import type { CadastroComNome, RegistroCompleto } from "./cadastro";
import { deRegistroParaValores, esquemaDeRegistro, paraPedido, VALORES_EM_BRANCO } from "./valores";

/** Cadastro, consulta (somente leitura), edição e cópia de um registro com nome (marca ou coleção, ver `CadastroComNome`). */
export function CadastroComNomeFormulario({ cadastro, id, editar, duplicar }: { cadastro: CadastroComNome; id?: string; editar?: boolean; duplicar?: boolean }) {
  const { navegar, fechar } = useNavegacao();
  const LISTA = cadastro.raiz;
  const [registro, setRegistro] = useState<RegistroCompleto | null>(null);
  const [erro, setErro] = useState<ErroDeTela | null>(null);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    if (!id) return;
    let atual = true;
    setRegistro(null);
    setErro(null);
    cadastro
      .obter(id)
      .then(({ registro: r, status }) => {
        if (!atual) return;
        if (r) setRegistro(r);
        else setErro(classificarResposta(status));
      })
      .catch(() => atual && setErro(classificarResposta(503, { title: "Não foi possível conectar ao servidor." })));
    return () => {
      atual = false;
    };
  }, [cadastro, id, tentativa]);

  if (id && erro) return <EstadoErro erro={erro} aoTentarNovamente={() => setTentativa((t) => t + 1)} />;
  if (id && !registro) return <Carregando rotulo={cadastro.carregando} linhas={2} />;

  const somenteLeitura = Boolean(id) && !editar && !duplicar;
  const atualizando = Boolean(id) && !duplicar;

  const titulo = !id ? cadastro.novo : duplicar ? `${cadastro.novo} (cópia de ${registro!.nome})` : somenteLeitura ? registro!.nome : `Editar ${registro!.nome}`;

  return (
    <FormularioPadrao
      // Recria o formulário quando o cadastro muda no servidor (nova versão), para não editar dado velho.
      key={registro ? `${registro.id}:${registro.versao}:${somenteLeitura}:${Boolean(duplicar)}` : "novo"}
      titulo={cadastro.dados}
      rotuloSalvar={atualizando ? "Salvar alterações" : cadastro.cadastrar}
      schema={esquemaDeRegistro}
      valoresIniciais={registro ? deRegistroParaValores(registro) : VALORES_EM_BRANCO}
      somenteLeitura={somenteLeitura}
      voltar={somenteLeitura ? () => void fechar() : undefined}
      // Editar e duplicar: salvar sem mudar nada também vale (duplicar é só querer a cópia).
      salvarSemAlteracoes={atualizando || Boolean(duplicar)}
      // Cancelar fecha a aba e volta para a de origem (a navegação pergunta antes se houver alterações).
      aoCancelar={() => void fechar()}
      acoes={
        somenteLeitura && registro ? (
          <Button className="gap-2 [&_svg]:size-4" onClick={() => void navegar(`${LISTA}/${registro.id}/editar`)}>
            <IconeLapis />
            Editar
          </Button>
        ) : undefined
      }
      cabecalho={
        <>
          {/* O nome do registro não aparece na tela (a aba já diz "Cadastro de ..."), mas leitores de tela o anunciam. */}
          <h1 className="sr-only">{titulo}</h1>
          {registro && !registro.ativo && <p className="rounded-padrao bg-alerta-suave px-3 py-2 text-sm text-alerta">{cadastro.avisoDesativado}</p>}
        </>
      }
      aoSalvar={async (valores) => {
        const pedido = paraPedido(valores, atualizando ? (registro?.versao ?? null) : null);
        const resultado = atualizando && id ? await cadastro.atualizar(id, pedido) : await cadastro.criar(pedido);
        if (resultado.ok && resultado.registro) {
          // Acabou de salvar, sem perguntar se quer descartar alterações: fecha a aba e volta para a de origem
          // (se ela não puder fechar, como a primeira aba, vai para a consulta do cadastro).
          void fechar({ forcar: true }).then((fechou) => !fechou && navegar(`${LISTA}/${resultado.registro!.id}`, { forcar: true }));
        }
        return resultado;
      }}
    >
      {(form) => (
        <SecaoDoFormulario icone={<IconeCadastros />} titulo={cadastro.dados}>
          <div className="sm:col-span-2">
            <CampoTexto controle={form.control} nome="nome" rotulo="Nome" />
          </div>
        </SecaoDoFormulario>
      )}
    </FormularioPadrao>
  );
}
