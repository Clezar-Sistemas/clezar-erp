import { Button } from "@/shared/ui/button";
import { sugerir } from "@/shared/lib/sugestoes";
import { useNavegacaoOpcional } from "@/app/navegacao";

/** Abre a Auditoria já filtrada pelo registro ("quem mexeu nesta venda?"). `entidade` é o nome da classe: Venda, Ficha, Encomenda. */
export function VerHistorico({ entidade, id }: { entidade: string; id: string }) {
  const navegacao = useNavegacaoOpcional();
  if (!navegacao) return null;
  return (
    <Button
      type="button"
      variante="fantasma"
      onClick={() => {
        sugerir("auditoria.entidade", entidade);
        sugerir("auditoria.entidadeId", id);
        void navegacao.abrir("empresa/auditoria");
      }}
    >
      Ver histórico
    </Button>
  );
}
