import { IconeEsquerda } from "@/shared/ui/icones";
import { ehTelaDeModulo } from "@/app/modulos";
import { tituloDaAba, type Aba } from "@/app/navegacao";

interface Props {
  abas: Aba[];
  ativaId: string;
  /** Abas que já mostram o botão de voltar na própria barra: nelas a faixa não aparece. */
  comBotao: ReadonlySet<string>;
  fechar(id: string): Promise<boolean>;
}

/**
 * Faixa de reserva "← Voltar para …" no alto da tela, para as telas sem barra de ferramentas própria (as listas e os cadastros mostram o
 * botão na barra deles). Aparece só quando ela foi aberta a partir de outra (um desvio no meio de uma venda, por
 * exemplo). Voltar fecha o desvio (perguntando antes se houver alterações não salvas) e devolve a pessoa ao ponto de onde saiu,
 * exatamente como estava. Sem desvio, a faixa não existe e não ocupa espaço.
 */
export function VoltarDaAba({ abas, ativaId, comBotao, fechar }: Props) {
  const ativa = abas.find((a) => a.id === ativaId);
  const origem = ativa?.origemId ? abas.find((a) => a.id === ativa.origemId) : undefined;
  if (!ativa || !origem || comBotao.has(ativa.id) || ehTelaDeModulo(ativa.rota)) return null;
  const titulo = tituloDaAba(origem);
  return (
    <div className="flex h-9 shrink-0 items-center border-b border-borda bg-cartao px-3">
      <button
        type="button"
        className="inline-flex h-7 items-center gap-1.5 rounded-padrao px-2 text-sm font-medium text-suave hover:bg-realce hover:text-texto"
        onClick={() => void fechar(ativa.id)}
      >
        <IconeEsquerda className="size-4" />
        Voltar para {titulo}
      </button>
    </div>
  );
}
