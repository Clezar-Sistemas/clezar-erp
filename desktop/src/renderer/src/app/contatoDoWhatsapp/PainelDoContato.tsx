import { useState, type ReactNode } from "react";
import { Avatar } from "@/app/Avatar";
import { IconeDoModulo } from "@/app/iconesDeModulo";
import { useNavegacao } from "@/app/navegacao";
import { PosicaoFinanceira } from "@/features/pessoas/PosicaoFinanceira";
import { ResumoDeVendas } from "@/features/pessoas/ResumoDeVendas";
import type { Conversa } from "@/features/whatsapp/inbox/api";
import { nomeDaConversa } from "@/features/whatsapp/inbox/formatos";
import { formatarTelefone } from "@/features/whatsapp/NumeroDeWhatsappCard";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Selo } from "@/shared/ui/selo";
import { CLIENTE, REVENDEDOR } from "./pessoas";
import { EncomendasDoContato, FichasDoContato, VendasDoContato } from "./RegistrosDoContato";
import { VinculoDoContato } from "./VinculoDoContato";

interface Aba {
  id: string;
  rotulo: string;
  /** O módulo que dá o ícone e a cor da aba. */
  modulo: string;
  conteudo: ReactNode;
}

/**
 * Quem é o contato para o ERP: cliente e/ou revendedor (achados pelo telefone ou escolhidos aqui), com o que ele tem de vendas,
 * encomendas e fichas, e o atalho para registrar uma nova já com ele escolhido. Fica em `app/` porque junta features que não se importam.
 */
export function PainelDoContato({ conversa, aoMudar }: { conversa: Conversa; aoMudar: () => void }) {
  const { abrir } = useNavegacao();
  const [escolhida, setEscolhida] = useState("resumo");
  const { clienteId, revendedorId } = conversa;

  const novos = [
    ...(clienteId
      ? [
          { rotulo: "Nova venda", modulo: "vendas", rota: `vendas/vendas/nova/${clienteId}` },
          { rotulo: "Nova encomenda", modulo: "encomendas", rota: `encomendas/encomendas/nova/${clienteId}` },
        ]
      : []),
    ...(revendedorId ? [{ rotulo: "Nova ficha", modulo: "fichas", rota: `fichas/fichas/nova/${revendedorId}` }] : []),
  ];

  const abas: Aba[] = [
    {
      id: "resumo",
      rotulo: "Resumo",
      modulo: "relatorios",
      conteudo: (
        <>
          {[CLIENTE, REVENDEDOR].map((tipo) => (
            <VinculoDoContato key={tipo.nome} tipo={tipo} conversa={conversa} aoMudar={aoMudar} />
          ))}
          {[CLIENTE, REVENDEDOR].map((tipo) => {
            const id = tipo.idNaConversa(conversa);
            return (
              id && (
                <div key={tipo.nome} className="flex flex-col gap-2">
                  {clienteId && revendedorId && <h3 className="text-sm font-medium">Como {tipo.nome}</h3>}
                  <ResumoDeVendas pessoaId={id} />
                  <PosicaoFinanceira pessoaId={id} />
                </div>
              )
            );
          })}
        </>
      ),
    },
    ...(clienteId || revendedorId ? [{ id: "vendas", rotulo: "Vendas", modulo: "vendas", conteudo: <VendasDoContato clienteId={clienteId} revendedorId={revendedorId} /> }] : []),
    ...(clienteId ? [{ id: "encomendas", rotulo: "Encomendas", modulo: "encomendas", conteudo: <EncomendasDoContato clienteId={clienteId} /> }] : []),
    ...(revendedorId ? [{ id: "fichas", rotulo: "Fichas", modulo: "fichas", conteudo: <FichasDoContato revendedorId={revendedorId} /> }] : []),
  ];
  const aba = abas.find((a) => a.id === escolhida) ?? abas[0]!;

  return (
    <div className="flex flex-col">
      <div className="flex flex-col items-center gap-1.5 px-4 pt-5 pb-4 text-center">
        <Avatar nome={nomeDaConversa(conversa)} foto={conversa.fotoDoPerfilUrl} className="size-16 text-lg" />
        <p className="max-w-full truncate font-medium">{nomeDaConversa(conversa)}</p>
        <p className="text-sm text-suave">{formatarTelefone(conversa.telefone)}</p>
        <div className="flex gap-1.5">
          {clienteId && <Selo tom="destaque">Cliente</Selo>}
          {revendedorId && <Selo tom="destaque">Revendedor</Selo>}
          {!clienteId && !revendedorId && <Selo>Sem cadastro</Selo>}
        </div>
        {novos.length > 0 && (
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            {novos.map((n) => (
              <Button key={n.rota} data-modulo={n.modulo} tamanho="pequeno" className="gap-1.5 [&_svg]:size-4" onClick={() => void abrir(n.rota)}>
                <IconeDoModulo id={n.modulo} />
                {n.rotulo}
              </Button>
            ))}
          </div>
        )}
      </div>

      {/* Sem cadastro só há o resumo: uma aba sozinha não escolhe nada. */}
      <div role="tablist" aria-label="Dados do contato" hidden={abas.length === 1} className={cn("border-b border-borda px-2", abas.length > 1 && "flex")}>
        {abas.map((a) => (
          <button
            key={a.id}
            type="button"
            role="tab"
            data-modulo={a.modulo}
            aria-selected={a.id === aba.id}
            onClick={() => setEscolhida(a.id)}
            className={cn("-mb-px flex flex-1 flex-col items-center gap-1 border-b-2 px-1 py-2 text-xs font-medium [&_svg]:size-4 [&_svg]:text-[var(--modulo-icone,var(--primaria))]", a.id === aba.id ? "border-primaria text-texto" : "border-transparent text-suave hover:text-texto")}
          >
            <IconeDoModulo id={a.modulo} />
            {a.rotulo}
          </button>
        ))}
      </div>
      <div role="tabpanel" aria-label={aba.rotulo} className="flex flex-col gap-3 p-3">
        {aba.conteudo}
      </div>
    </div>
  );
}
