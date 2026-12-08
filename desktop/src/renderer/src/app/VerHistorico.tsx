import { Button } from "@/shared/ui/button";
import { sugerir } from "@/shared/lib/sugestoes";
import { useNavegacaoOpcional } from "@/app/navegacao";

/** Abre a Auditoria já filtrada pelo registro. Nulo fora da navegação do app. `entidade` é o nome da classe: Venda, Ficha, Encomenda. */
export function useVerHistorico() {
  const navegacao = useNavegacaoOpcional();
  if (!navegacao) return null;
  return (entidade: string, id: string) => {
    sugerir("auditoria.entidade", entidade);
    sugerir("auditoria.entidadeId", id);
    void navegacao.abrir("empresa/auditoria");
  };
}

/** O botão "Ver histórico" dos detalhes ("quem mexeu nesta venda?"). */
export function VerHistorico({ entidade, id }: { entidade: string; id: string }) {
  const verHistorico = useVerHistorico();
  if (!verHistorico) return null;
  return (
    <Button type="button" variante="fantasma" onClick={() => verHistorico(entidade, id)}>
      Ver histórico
    </Button>
  );
}
