import { useNavegacaoOpcional } from "@/app/navegacao";

/** O nome de quem comprou, que abre o cadastro. É só texto (sem caixa nem realce); sem cadastro (consumidor final), nem clica. */
export function VinculoDePessoa({ nome, clienteId, revendedorId }: { nome: string; clienteId?: string | null; revendedorId?: string | null }) {
  // Opcional: a exportação da lista desenha a célula fora do app, e precisa do texto dela.
  const navegacao = useNavegacaoOpcional();
  const rota = clienteId ? `cadastros/clientes/${clienteId}` : revendedorId ? `fichas/revendedores/${revendedorId}` : null;
  if (!rota) return <>{nome}</>;

  return (
    <button
      type="button"
      className="max-w-full cursor-pointer truncate rounded-sm align-bottom focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--primaria)]"
      title={`Abrir o cadastro de ${nome}`}
      onClick={(e) => {
        e.stopPropagation();
        void navegacao?.abrir(rota);
      }}
      onDoubleClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      {nome}
    </button>
  );
}
