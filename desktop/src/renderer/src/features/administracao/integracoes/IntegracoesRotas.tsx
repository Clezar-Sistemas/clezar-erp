import { useCallback, useEffect, useState } from "react";
import { z } from "zod";
import { FormularioDeCadastro } from "@/app/FormularioDeCadastro";
import { RotasDeCadastro } from "@/app/RotasDeCadastro";
import { useNavegacao } from "@/app/navegacao";
import { CampoFlag, CampoTexto } from "@/shared/form/campos";
import { SecaoDoFormulario } from "@/shared/form/SecaoDoFormulario";
import { useAoMudar } from "@/shared/lib/mudancas";
import { Button } from "@/shared/ui/button";
import { Carregando, EstadoVazio } from "@/shared/ui/Estados";
import { IconeCadastros } from "@/shared/ui/icones";
import { Selo, type TomDoSelo } from "@/shared/ui/selo";
import { criarIntegracao, listarIntegracoes, obterIntegracao, salvarIntegracao, type Integracao, type PedidoDeIntegracao } from "./api";
import { CADASTRO_DE_INTEGRACOES } from "./cadastro";

const esquema = z.object({ ativo: z.boolean(), valores: z.record(z.string(), z.string()) });
type Valores = z.infer<typeof esquema>;

function situacao(i: Integracao): { tom: TomDoSelo; texto: string } {
  if (i.ativo) return { tom: "sucesso", texto: "Ativa" };
  return i.configurada ? { tom: "neutro", texto: "Inativa" } : { tom: "alerta", texto: "Não configurada" };
}

/** As integrações do catálogo, agrupadas (armazenamento, e-commerce...). Cada uma abre a configuração dela. */
function ListaDeIntegracoes() {
  const { abrir } = useNavegacao();
  const [itens, setItens] = useState<Integracao[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [rodada, setRodada] = useState(0);
  useAoMudar(CADASTRO_DE_INTEGRACOES.raiz, useCallback(() => setRodada((r) => r + 1), []));

  useEffect(() => {
    let atual = true;
    listarIntegracoes()
      .then((lista) => atual && (lista ? setItens(lista) : setFalhou(true)))
      .catch(() => atual && setFalhou(true));
    return () => {
      atual = false;
    };
  }, [rodada]);

  if (falhou) return <EstadoVazio titulo="Não foi possível carregar as integrações" descricao="Feche e abra a tela para tentar de novo." />;
  if (!itens) return <Carregando rotulo="Carregando integrações" linhas={3} />;

  const grupos = [...new Set(itens.map((i) => i.grupo))];
  return (
    <div className="flex flex-col gap-8 p-6">
      <h1 className="text-xl font-semibold">Integrações</h1>
      {grupos.map((grupo) => (
        <section key={grupo} aria-label={grupo} className="flex flex-col gap-3">
          <h2 className="text-xs font-bold uppercase tracking-wide text-tinta">{grupo}</h2>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(20rem,1fr))] gap-3">
            {itens
              .filter((i) => i.grupo === grupo)
              .map((i) => {
                const s = situacao(i);
                return (
                  <li key={i.id} className="flex flex-col gap-3 rounded-2xl border border-borda bg-cartao p-4 shadow-cartao">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-medium">{i.nome}</h3>
                      <Selo tom={s.tom}>{s.texto}</Selo>
                    </div>
                    <p className="flex-1 text-sm text-suave">{i.descricao}</p>
                    <Button variante="contorno" tamanho="pequeno" className="self-start" aria-label={`Configurar ${i.nome}`} onClick={() => void abrir(`${CADASTRO_DE_INTEGRACOES.raiz}/${i.id}/editar`)}>
                      Configurar
                    </Button>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** A tela de uma integração: o formulário é montado pelos campos que o servidor descreve, então integração nova não pede tela nova. */
function FormularioDeIntegracao({ id, editar }: { id?: string; editar?: boolean }) {
  return (
    <FormularioDeCadastro<Valores, Integracao, PedidoDeIntegracao>
      textos={CADASTRO_DE_INTEGRACOES}
      raiz={CADASTRO_DE_INTEGRACOES.raiz}
      obter={obterIntegracao}
      criar={criarIntegracao}
      atualizar={salvarIntegracao}
      schema={esquema}
      valoresEmBranco={{ ativo: false, valores: {} }}
      // Segredo nunca volta do servidor: o campo começa em branco e, em branco, mantém o que já estava salvo.
      deRegistro={(i) => ({ ativo: i.ativo, valores: Object.fromEntries(i.campos.map((c) => [c.chave, c.segredo ? "" : (c.valor ?? "")])) })}
      paraPedido={(v, versao) => ({ ativo: v.ativo, valores: v.valores, versao })}
      id={id}
      editar={editar}
      campos={(form, { registro }) => (
        <>
          <SecaoDoFormulario icone={<IconeCadastros />} titulo={registro?.nome ?? CADASTRO_DE_INTEGRACOES.dados}>
            <p className="text-sm text-suave sm:col-span-2">{registro?.descricao}</p>
            <div className="sm:col-span-2">
              <CampoFlag controle={form.control} nome="ativo" rotulo="Integração ativa" ajuda="Ativar exige todos os campos obrigatórios preenchidos." />
            </div>
          </SecaoDoFormulario>
          <SecaoDoFormulario icone={<IconeCadastros />} titulo="Credenciais e endereços">
            {registro?.campos.map((c) => (
              <div key={c.chave} className="sm:col-span-2">
                <CampoTexto
                  controle={form.control}
                  nome={`valores.${c.chave}` as never}
                  rotulo={c.rotulo}
                  obrigatorio={c.obrigatorio}
                  ajuda={c.ajuda ?? undefined}
                  tipo={c.segredo ? "password" : "text"}
                  placeholder={c.segredo && c.preenchido ? "Já informado: deixe em branco para manter" : undefined}
                />
              </div>
            ))}
          </SecaoDoFormulario>
        </>
      )}
    />
  );
}

/** As telas das integrações: lista (cartões) · /{id} (consulta) · /{id}/editar. */
export function IntegracoesRotas() {
  return <RotasDeCadastro raiz={CADASTRO_DE_INTEGRACOES.raiz} lista={<ListaDeIntegracoes />} formulario={({ id, editar }) => <FormularioDeIntegracao id={id} editar={editar} />} />;
}
