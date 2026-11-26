import { useState } from "react";
import { useNavegacao } from "@/app/navegacao";
import { CadastroRapido, SeletorDeCliente } from "@/features/pessoas/clientes/SeletorDeCliente";
import type { Conversa } from "@/features/whatsapp/inbox/api";
import { nomeConhecido } from "@/features/whatsapp/inbox/formatos";
import { Button } from "@/shared/ui/button";
import { IconeAbrir, IconeBusca, IconeMais } from "@/shared/ui/icones";
import { useNotificar } from "@/shared/ui/Toasts";
import type { TipoDeContato } from "./pessoas";

/** O telefone da conversa como o cadastro guarda (sem o 55). Número de fora do Brasil não preenche o campo. */
function telefoneDoCadastro(telefone: string): string {
  return /^55\d{10,11}$/.test(telefone) ? telefone.slice(2) : "";
}

/** Quem é o contato num dos cadastros (cliente ou revendedor): abrir, trocar, escolher um existente ou cadastrar na hora. */
export function VinculoDoContato({ tipo, conversa, aoMudar }: { tipo: TipoDeContato; conversa: Conversa; aoMudar: () => void }) {
  const { abrir } = useNavegacao();
  const notificar = useNotificar();
  const [escolhendo, setEscolhendo] = useState(false);
  const [cadastrando, setCadastrando] = useState(false);
  const id = tipo.idNaConversa(conversa);

  async function vincular(pessoaId: string) {
    const erro = await tipo.vincular(conversa.id, pessoaId);
    if (erro) {
      notificar({ tipo: "erro", texto: erro });
      return;
    }
    setEscolhendo(false);
    aoMudar();
  }

  return (
    <section aria-label={tipo.rotulo} data-modulo={tipo.modulo} className="flex flex-col gap-2 rounded-lg border border-borda bg-cartao p-3">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-suave">{tipo.rotulo}</h3>
        {id ? null : <span className="text-xs text-suave">sem cadastro</span>}
      </div>

      {id && <p className="truncate text-sm font-medium">{tipo.nomeNaConversa(conversa)}</p>}

      {!escolhendo && (
        <div className="flex flex-wrap gap-2 [&_button]:gap-1.5 [&_svg]:size-4">
          {id ? (
            <>
              <Button variante="contorno" tamanho="pequeno" onClick={() => void abrir(tipo.rotaDoCadastro(id))}>
                <IconeAbrir className="text-tinta" />
                Abrir cadastro
              </Button>
              <Button variante="fantasma" tamanho="pequeno" onClick={() => setEscolhendo(true)}>
                <IconeBusca className="text-tinta" />
                Trocar
              </Button>
            </>
          ) : (
            <>
              <Button tamanho="pequeno" onClick={() => setCadastrando(true)}>
                <IconeMais />
                Cadastrar {tipo.nome}
              </Button>
              <Button variante="fantasma" tamanho="pequeno" onClick={() => setEscolhendo(true)}>
                <IconeBusca className="text-tinta" />
                Vincular existente
              </Button>
            </>
          )}
        </div>
      )}

      {escolhendo && (
        <div className="flex flex-col gap-2">
          <SeletorDeCliente rotulo={`${tipo.rotulo} da conversa`} nome={tipo.nome} valor={null} aoEscolher={(p) => p && void vincular(p.id)} buscar={tipo.buscar} autoFoco />
          <Button variante="fantasma" tamanho="pequeno" className="self-start" onClick={() => setEscolhendo(false)}>
            Cancelar
          </Button>
        </div>
      )}

      <CadastroRapido
        aberto={cadastrando}
        titulo={`Cadastrar ${tipo.nome}`}
        rotuloDoSalvar="Cadastrar"
        nomeInicial={nomeConhecido(conversa)}
        telefoneInicial={telefoneDoCadastro(conversa.telefone)}
        criar={tipo.criar}
        aoFechar={() => setCadastrando(false)}
        aoCriar={(p) => {
          setCadastrando(false);
          void vincular(p.id);
        }}
      />
    </section>
  );
}
