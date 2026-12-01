import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { IconeBusca } from "@/shared/ui/icones";
import { Divisor, useLarguraAjustavel } from "@/shared/ui/Divisor";
import { Carregando, EstadoVazio } from "@/shared/ui/Estados";
import { marcarLida, type Conversa } from "./api";
import { Chat } from "./Chat";
import { ListaDeConversas } from "./ListaDeConversas";
import { useConversas } from "./useConversas";
import { VoltarDoDesvio } from "@/shared/ui/VoltarDoDesvio";

interface Props {
  /** A aba da tela está à vista: só então a conversa aberta conta como lida. */
  visivel: boolean;
  /** O que mostrar ao lado do chat sobre o contato (montado por quem pode juntar cadastro, vendas e encomendas). */
  painelDoContato: (conversa: Conversa, aoMudar: () => void) => ReactNode;
  aoConfigurarNumeros: () => void;
}

/** A caixa de entrada: conversas à esquerda, o chat no meio e o contato à direita (ADR 0019), com as colunas ajustáveis. */
export function CaixaDeEntrada({ visivel, painelDoContato, aoConfigurarNumeros }: Props) {
  const [busca, setBusca] = useState("");
  const colunaDasConversas = useLarguraAjustavel("whatsapp.largura.conversas", { padrao: 288, minima: 220, maxima: 480 });
  const colunaDoContato = useLarguraAjustavel("whatsapp.largura.contato", { padrao: 352, minima: 288, maxima: 600 });
  const { conversas, falhou, recarregar } = useConversas(busca);
  const [soNaoLidas, setSoNaoLidas] = useState(false);
  const listadas = soNaoLidas ? conversas?.filter((c) => Number(c.naoLidas) > 0) : conversas;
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
    <div data-modulo="whatsapp" className="flex h-full min-h-0 p-3">
      <aside style={{ width: colunaDasConversas.largura }} className="painel-de-conversa surgir flex min-w-[220px] flex-col">
        <div className="flex items-center gap-2 p-3 pb-2">
          <VoltarDoDesvio />
          <div className="relative min-w-0 flex-1">
            <IconeBusca className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-suave" />
            <input
              type="search"
              aria-label="Buscar conversa"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              className="h-11 w-full rounded-full border border-transparent bg-campo pl-11 pr-4 text-sm"
            />
          </div>
          <Button variante="fantasma" tamanho="pequeno" onClick={aoConfigurarNumeros}>
            Números
          </Button>
        </div>
        <div role="group" aria-label="Filtrar conversas" className="mx-3 mb-2 flex w-fit gap-1 rounded-full bg-campo p-1">
          {[
            { rotulo: "Todas", valor: false },
            { rotulo: "Não lidas", valor: true },
          ].map((f) => (
            <button
              key={f.rotulo}
              type="button"
              aria-pressed={soNaoLidas === f.valor}
              onClick={() => setSoNaoLidas(f.valor)}
              className={cn("rounded-full px-3.5 py-1 text-xs font-medium transition-colors duration-300", soNaoLidas === f.valor ? "bg-texto text-fundo" : "text-suave hover:text-texto")}
            >
              {f.rotulo}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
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
          {soNaoLidas && Number(conversas?.length) > 0 && listadas?.length === 0 && <EstadoVazio titulo="Nenhuma conversa não lida" />}
          {listadas && listadas.length > 0 && (
            <ListaDeConversas conversas={listadas} selecionadaId={aberta?.id ?? null} mostrarNumero={variosNumeros} aoEscolher={(id) => setSelecionada(listadas.find((c) => c.id === id) ?? null)} />
          )}
        </div>
      </aside>
      <Divisor rotulo="Largura da lista de conversas" coluna={colunaDasConversas} lado="esquerda" />

      {aberta ? (
        <>
          <Chat key={aberta.id} conversa={aberta} />
          <Divisor rotulo="Largura do painel do contato" coluna={colunaDoContato} lado="direita" className="hidden lg:block" />
          <aside aria-label="Contato" style={{ width: colunaDoContato.largura }} className="painel-de-conversa surgir hidden min-w-72 overflow-y-auto lg:block">
            {painelDoContato(aberta, () => void recarregar())}
          </aside>
        </>
      ) : (
        <div className="painel-de-conversa surgir flex flex-1 items-center justify-center">
          <EstadoVazio titulo="Escolha uma conversa" descricao="As mensagens aparecem aqui." />
        </div>
      )}
    </div>
  );
}
