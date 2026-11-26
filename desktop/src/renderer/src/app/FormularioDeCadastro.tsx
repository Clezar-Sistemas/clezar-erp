import { useEffect, useState, type ReactNode } from "react";
import type { DefaultValues, FieldValues, UseFormReturn } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/shared/ui/button";
import { Carregando, EstadoErro } from "@/shared/ui/Estados";
import { IconeLapis } from "@/shared/ui/icones";
import { BlocoLateral } from "@/shared/ui/PainelLateral";
import { FormularioPadrao, type ResultadoDoSalvar } from "@/shared/form/FormularioPadrao";
import { classificarResposta, type ErroDeTela } from "@/shared/lib/erros";
import { useNavegacao } from "@/app/navegacao";
import { avisarMudanca } from "@/shared/lib/mudancas";
import type { TextosDoCadastro } from "@/app/cadastro";

interface Props<TValores extends FieldValues, TRegistro extends { id: string; nome: string; ativo: boolean; versao: number | string }, TPedido> {
  textos: TextosDoCadastro;
  /** A raiz das rotas do cadastro ("estoque/marcas"). */
  raiz: string;
  obter(id: string): Promise<{ registro?: TRegistro; status: number }>;
  criar(pedido: TPedido): Promise<ResultadoDoSalvar & { registro?: TRegistro }>;
  atualizar(id: string, pedido: TPedido): Promise<ResultadoDoSalvar & { registro?: TRegistro }>;
  schema: z.ZodType<TValores, TValores>;
  valoresEmBranco: TValores;
  deRegistro(registro: TRegistro): TValores;
  /** `versao` é a do registro que foi carregado para editar; no cadastro novo, nula. */
  paraPedido(valores: TValores, versao: number | string | null): TPedido;
  /** Os campos do formulário. `atualizando` é falso no cadastro novo e na cópia. */
  campos(form: UseFormReturn<TValores>, contexto: { registro: TRegistro | null; atualizando: boolean }): ReactNode;
  /** Blocos extras do painel da direita, abaixo da situação (ex.: a foto do registro). Só aparece com um registro já existente. */
  lateral?(contexto: { registro: TRegistro }): ReactNode;
  /** Os campos têm uma coluna extra ao lado (fotos). */
  largo?: boolean;
  id?: string;
  editar?: boolean;
  duplicar?: boolean;
}

/**
 * Cadastro, consulta (somente leitura), edição e cópia de um registro de apoio do estoque. A tela é sempre a mesma; cada
 * cadastro entrega os textos, a API, a validação e os campos.
 */
export function FormularioDeCadastro<TValores extends FieldValues, TRegistro extends { id: string; nome: string; ativo: boolean; versao: number | string }, TPedido>({
  textos,
  raiz,
  obter,
  criar,
  atualizar,
  schema,
  valoresEmBranco,
  deRegistro,
  paraPedido,
  campos,
  lateral,
  largo,
  id,
  editar,
  duplicar,
}: Props<TValores, TRegistro, TPedido>) {
  const { navegar, fechar } = useNavegacao();
  const [registro, setRegistro] = useState<TRegistro | null>(null);
  const [erro, setErro] = useState<ErroDeTela | null>(null);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    if (!id) return;
    let atual = true;
    setRegistro(null);
    setErro(null);
    obter(id)
      .then(({ registro: r, status }) => {
        if (!atual) return;
        if (r) setRegistro(r);
        else setErro(classificarResposta(status));
      })
      .catch(() => atual && setErro(classificarResposta(503, { title: "Não foi possível conectar ao servidor." })));
    return () => {
      atual = false;
    };
  }, [obter, id, tentativa]);

  if (id && erro) return <EstadoErro erro={erro} aoTentarNovamente={() => setTentativa((t) => t + 1)} />;
  if (id && !registro) return <Carregando rotulo={textos.carregando} linhas={2} />;

  const somenteLeitura = Boolean(id) && !editar && !duplicar;
  const atualizando = Boolean(id) && !duplicar;

  const titulo = !id ? textos.novo : duplicar ? `${textos.novo} (cópia de ${registro!.nome})` : somenteLeitura ? registro!.nome : `Editar ${registro!.nome}`;

  return (
    <FormularioPadrao
      // Recria o formulário quando o cadastro muda no servidor (nova versão), para não editar dado velho.
      key={registro ? `${registro.id}:${registro.versao}:${somenteLeitura}:${Boolean(duplicar)}` : "novo"}
      titulo={textos.dados}
      tituloNaBarra={titulo}
      largo={largo}
      rotuloSalvar={atualizando ? "Salvar alterações" : textos.cadastrar}
      schema={schema}
      valoresIniciais={(registro ? deRegistro(registro) : valoresEmBranco) as DefaultValues<TValores>}
      somenteLeitura={somenteLeitura}
      voltar={somenteLeitura ? () => void fechar() : undefined}
      // Editar e duplicar: salvar sem mudar nada também vale (duplicar é só querer a cópia).
      salvarSemAlteracoes={atualizando || Boolean(duplicar)}
      // Cancelar fecha a aba e volta para a de origem (a navegação pergunta antes se houver alterações).
      aoCancelar={() => void fechar()}
      acoes={
        somenteLeitura && registro ? (
          <Button tamanho="pequeno" className="gap-2 [&_svg]:size-4" onClick={() => void navegar(`${raiz}/${registro.id}/editar`)}>
            <IconeLapis />
            Editar
          </Button>
        ) : undefined
      }
      cabecalho={
        <>
          {/* O nome do registro não aparece na tela (a aba já diz "Cadastro de ..."), mas leitores de tela o anunciam. */}
          <h1 className="sr-only">{titulo}</h1>
          {registro && !registro.ativo && <p className="rounded-padrao bg-alerta-suave px-3 py-2 text-sm text-alerta">{textos.avisoDesativado}</p>}
        </>
      }
      lateral={
        registro && !duplicar ? (
          <>
            <BlocoLateral titulo="Situação">
              <dl className="flex flex-col gap-1.5 text-sm">
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-suave">Cadastro</dt>
                  <dd className={registro.ativo ? "font-medium" : "font-medium text-alerta"}>{registro.ativo ? "Ativo" : "Inativo"}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-suave">Tela</dt>
                  <dd>{somenteLeitura ? "Consulta" : "Edição"}</dd>
                </div>
              </dl>
            </BlocoLateral>
            {lateral?.({ registro })}
          </>
        ) : undefined
      }
      aoSalvar={async (valores) => {
        const pedido = paraPedido(valores, atualizando ? (registro?.versao ?? null) : null);
        const resultado = atualizando && id ? await atualizar(id, pedido) : await criar(pedido);
        if (resultado.ok && resultado.registro) {
          // Quem mostra este cadastro em outro lugar (um seletor, por exemplo) precisa buscar de novo.
          avisarMudanca(raiz);
          // Acabou de salvar, sem perguntar se quer descartar alterações: fecha a aba e volta para a de origem
          // (se ela não puder fechar, como a primeira aba, vai para a consulta do cadastro).
          void fechar({ forcar: true }).then((fechou) => !fechou && navegar(`${raiz}/${resultado.registro!.id}`, { forcar: true }));
        }
        return resultado;
      }}
    >
      {(form) => campos(form, { registro, atualizando })}
    </FormularioPadrao>
  );
}
