import { useEffect, useState } from "react";
import type { components } from "@comum/api/schema";
import { useNavegacao } from "@/app/navegacao";
import { SeletorDeCliente } from "@/features/pessoas/clientes/SeletorDeCliente";
import { PosicaoFinanceira } from "@/features/pessoas/PosicaoFinanceira";
import { ResumoDeVendas } from "@/features/pessoas/ResumoDeVendas";
import { vincularCliente, type Conversa } from "@/features/whatsapp/inbox/api";
import { formatarTelefone } from "@/features/whatsapp/NumeroDeWhatsappCard";
import { clienteApi } from "@/shared/lib/api";
import { formatarData } from "@/shared/lib/formatos";
import { Button } from "@/shared/ui/button";
import { useNotificar } from "@/shared/ui/Toasts";

type Encomenda = components["schemas"]["EncomendaResumoDto"];

function EncomendasEmAndamento({ clienteId }: { clienteId: string }) {
  const [encomendas, setEncomendas] = useState<Encomenda[] | null>(null);

  useEffect(() => {
    let atual = true;
    void (async () => {
      try {
        const { data } = await clienteApi().GET("/api/encomendas/cliente/{clienteId}/em-andamento", { params: { path: { clienteId } } });
        if (atual) setEncomendas(data ?? null);
      } catch {
        // sem a lista: a seção não aparece
      }
    })();
    return () => {
      atual = false;
    };
  }, [clienteId]);

  if (!encomendas) return null;
  return (
    <section className="flex flex-col gap-1">
      <h3 className="text-sm font-medium">Encomendas em andamento</h3>
      {encomendas.length === 0 && <p className="text-sm text-suave">Nenhuma.</p>}
      <ul>
        {encomendas.map((e) => (
          <li key={e.id} className="flex items-baseline justify-between gap-3 border-b border-borda py-1.5 text-sm last:border-b-0">
            <span className="font-medium">{e.referencia}</span>
            <span className={e.prazo === "Atrasada" ? "text-perigo" : "text-suave"}>
              {e.prazo === "Atrasada" ? "Atrasada: " : "Para "}
              {formatarData(e.previsaoDeEntrega)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Quem é o contato para o ERP: o cliente (achado pelo telefone ou escolhido aqui), com vendas, financeiro e encomendas. Fica em `app/`
 * porque junta telas de features que não se importam.
 */
export function PainelDoContatoNoWhatsapp({ conversa, aoMudar }: { conversa: Conversa; aoMudar: () => void }) {
  const { abrir } = useNavegacao();
  const notificar = useNotificar();
  const [escolhendo, setEscolhendo] = useState(false);
  const clienteId = conversa.clienteId;

  async function vincular(id: string) {
    const erro = await vincularCliente(conversa.id, id);
    if (erro) {
      notificar({ tipo: "erro", texto: erro });
      return;
    }
    setEscolhendo(false);
    aoMudar();
  }

  return (
    <div key={conversa.id} className="flex flex-col gap-4 p-4">
      <div>
        <p className="font-medium">{conversa.clienteNome ?? conversa.nome ?? "Contato sem nome"}</p>
        <p className="text-sm text-suave">{formatarTelefone(conversa.telefone)}</p>
      </div>

      {(!clienteId || escolhendo) && (
        <div className="flex flex-col gap-2">
          {!clienteId && <p className="text-sm text-suave">Este telefone não está em nenhum cliente. Escolha ou cadastre:</p>}
          <SeletorDeCliente rotulo="Cliente da conversa" valor={null} aoEscolher={(c) => c && void vincular(c.id)} permitirCadastro />
        </div>
      )}

      {clienteId && (
        <>
          <div className="flex flex-wrap gap-2">
            <Button variante="contorno" tamanho="pequeno" onClick={() => void abrir(`cadastros/clientes/${clienteId}`)}>
              Abrir cadastro
            </Button>
            <Button variante="fantasma" tamanho="pequeno" onClick={() => setEscolhendo((v) => !v)}>
              {escolhendo ? "Cancelar" : "Trocar cliente"}
            </Button>
          </div>
          <div key={clienteId} className="flex flex-col gap-4">
            <ResumoDeVendas pessoaId={clienteId} />
            <PosicaoFinanceira pessoaId={clienteId} />
            <EncomendasEmAndamento clienteId={clienteId} />
          </div>
        </>
      )}
    </div>
  );
}
