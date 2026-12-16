import { useId, useState, type ReactNode } from "react";
import { SomenteLeituraProvider } from "@/shared/form/contexto";
import { AbasEmPilula } from "@/shared/ui/AbasEmPilula";
import { IconeNota } from "@/shared/ui/icones";
import { BlocoLateral } from "@/shared/ui/PainelLateral";
import { EncomendasDoContato, TitulosDoContato, VendasDoContato } from "./contatoDoWhatsapp/RegistrosDoContato";

const REGISTROS: { id: string; rotulo: string; lista: (clienteId: string) => ReactNode }[] = [
  { id: "vendas", rotulo: "Vendas", lista: (id) => <VendasDoContato clienteId={id} revendedorId={null} /> },
  { id: "encomendas", rotulo: "Encomendas", lista: (id) => <EncomendasDoContato clienteId={id} /> },
  { id: "titulos", rotulo: "Títulos", lista: (id) => <TitulosDoContato clienteId={id} /> },
];

/** As vendas, encomendas e títulos do cliente, em abas. */
function RegistrosDoCliente({ clienteId }: { clienteId: string }) {
  const [escolhida, setEscolhida] = useState("vendas");
  const base = useId();
  const registro = REGISTROS.find((r) => r.id === escolhida) ?? REGISTROS[0]!;

  return (
    <div className="flex flex-col gap-3">
      <AbasEmPilula
        rotulo="Histórico do cliente"
        compacta
        abas={REGISTROS.map((r) => ({ id: r.id, rotulo: r.rotulo }))}
        ativaId={registro.id}
        aoAtivar={setEscolhida}
        idDaAba={(id) => `${base}-aba-${id}`}
        idDoPainel={(id) => `${base}-painel-${id}`}
      />
      <div role="tabpanel" id={`${base}-painel-${registro.id}`} aria-labelledby={`${base}-aba-${registro.id}`} className="flex flex-col gap-3">
        {registro.lista(clienteId)}
      </div>
    </div>
  );
}

/** O que o cliente já movimentou, no painel do cadastro dele. Fica em `app/` porque junta features que não se importam. */
export function HistoricoDoCliente({ clienteId }: { clienteId: string }) {
  return (
    <BlocoLateral titulo="Histórico" icone={<IconeNota />}>
      {/* Os diálogos de consulta saem por portal, mas os eventos do React ainda sobem até o formulário do cadastro: o envio de um deles
          não pode salvar o cliente, e a consulta somente leitura do cadastro não pode travar os campos deles. */}
      <SomenteLeituraProvider value={false}>
        <div onSubmit={(e) => e.stopPropagation()}>
          <RegistrosDoCliente clienteId={clienteId} />
        </div>
      </SomenteLeituraProvider>
    </BlocoLateral>
  );
}
