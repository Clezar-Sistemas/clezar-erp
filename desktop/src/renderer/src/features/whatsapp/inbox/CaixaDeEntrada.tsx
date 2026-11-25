import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { Carregando, EstadoVazio } from "@/shared/ui/Estados";
import { marcarLida, type Conversa } from "./api";
import { Chat } from "./Chat";
import { ListaDeConversas } from "./ListaDeConversas";
import { useConversas } from "./useConversas";

interface Props {
  /** A aba da tela está à vista: só então a conversa aberta conta como lida. */
  visivel: boolean;
  /** O que mostrar ao lado do chat sobre o contato (montado por quem pode juntar cadastro, vendas e encomendas). */
  painelDoContato: (conversa: Conversa, aoMudar: () => void) => ReactNode;
  aoConfigurarNumeros: () => void;
}

/** A caixa de entrada: conversas à esquerda, o chat no meio e o contato à direita (ADR 0019). */
export function CaixaDeEntrada({ visivel, painelDoContato, aoConfigurarNumeros }: Props) {
  const [busca, setBusca] = useState("");
  const { conversas, falhou, recarregar } = useConversas(busca);
  const [selecionada, setSelecionada] = useState<Conversa | null>(null);
  // A busca pode tirar a conversa aberta da lista; ela continua aberta com o último dado conhecido.
  const aberta = conversas?.find((c) => c.id === selecionada?.id) ?? selecionada;
  const naoLidas = Number(aberta?.naoLidas ?? 0);

  useEffect(() => {
    if (!visivel || !aberta || naoLidas === 0) return;
    void marcarLida(aberta.id);
  }, [visivel, aberta?.id, naoLidas]); // eslint-disable-line react-hooks/exhaustive-deps

  // Avisos perdidos enquanto a conexão caiu: voltar para a tela relê.
  useEffect(() => {
    if (visivel) void recarregar();
  }, [visivel]); // eslint-disable-line react-hooks/exhaustive-deps

  const variosNumeros = new Set(conversas?.map((c) => c.numeroId)).size > 1;

  return (
    <div className="flex h-full min-h-0">
      <aside className="flex w-72 shrink-0 flex-col border-r border-borda">
        <div className="flex items-center gap-2 border-b border-borda p-3">
          <input
            type="search"
            aria-label="Buscar conversa"
            placeholder="Buscar conversa"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className="min-w-0 flex-1 rounded-padrao border border-borda bg-cartao px-3 py-1.5 text-sm"
          />
          <Button variante="fantasma" tamanho="pequeno" onClick={aoConfigurarNumeros}>
            Números
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {conversas === null && !falhou && <Carregando rotulo="Carregando as conversas" />}
          {conversas === null && falhou && (
            <EstadoVazio titulo="Não foi possível carregar" descricao="Verifique a conexão com o servidor." acao={<Button variante="contorno" onClick={() => void recarregar()}>Tentar de novo</Button>} />
          )}
          {conversas?.length === 0 && (
            <EstadoVazio
              titulo={busca ? "Nada encontrado" : "Nenhuma conversa ainda"}
              descricao={busca ? undefined : "Com um número conectado, as mensagens que chegarem ou saírem a partir de agora aparecem aqui."}
            />
          )}
          {conversas && conversas.length > 0 && (
            <ListaDeConversas conversas={conversas} selecionadaId={aberta?.id ?? null} mostrarNumero={variosNumeros} aoEscolher={(id) => setSelecionada(conversas.find((c) => c.id === id) ?? null)} />
          )}
        </div>
      </aside>

      {aberta ? (
        <>
          <Chat key={aberta.id} conversa={aberta} />
          <aside aria-label="Contato" className="hidden w-80 shrink-0 overflow-y-auto border-l border-borda lg:block">
            {painelDoContato(aberta, () => void recarregar())}
          </aside>
        </>
      ) : (
        <div className="flex flex-1 items-center justify-center">
          <EstadoVazio titulo="Escolha uma conversa" descricao="As mensagens aparecem aqui." />
        </div>
      )}
    </div>
  );
}
