import { Selo, type TomDoSelo } from "@/shared/ui/selo";
import type { MensagemDeWhatsapp, NumeroDeWhatsapp } from "./api";
import { formatarTelefone } from "./NumeroDeWhatsappCard";

const SITUACOES: Record<string, { rotulo: string; tom: TomDoSelo }> = {
  Pendente: { rotulo: "Na fila", tom: "neutro" },
  Enviando: { rotulo: "Enviando", tom: "alerta" },
  Enviada: { rotulo: "Enviada", tom: "sucesso" },
  Falhou: { rotulo: "Não enviada", tom: "perigo" },
};

const LIMITE_VISIVEL = 20;

/** O que saiu e o que não saiu: é aqui que a pessoa vê o motivo quando uma mensagem não foi. */
export function MensagensDeWhatsapp({ mensagens, numeros }: { mensagens: MensagemDeWhatsapp[]; numeros: NumeroDeWhatsapp[] }) {
  const apelidos = new Map(numeros.map((n) => [n.id, n.apelido]));
  const visiveis = mensagens.slice(0, LIMITE_VISIVEL);

  return (
    <section className="flex flex-col gap-3" aria-labelledby="titulo-mensagens-whatsapp">
      <h3 id="titulo-mensagens-whatsapp" className="text-sm font-semibold">
        Últimas mensagens
      </h3>
      {visiveis.length === 0 ? (
        <p className="text-sm text-suave">Nenhuma mensagem enviada ainda.</p>
      ) : (
        <ul aria-label="Últimas mensagens" className="flex flex-col divide-y divide-borda rounded-xl border border-borda bg-cartao">
          {visiveis.map((m) => {
            const situacao = SITUACOES[m.status] ?? { rotulo: m.status, tom: "neutro" as const };
            const fotos = Number(m.quantidadeDeFotos);
            return (
              <li key={m.id} className="flex flex-col gap-1 px-4 py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{formatarTelefone(m.destino)}</span>
                  <Selo tom={situacao.tom}>{situacao.rotulo}</Selo>
                </div>
                <p className="truncate text-suave">
                  {m.texto || "Só fotos"}
                  {fotos > 0 && m.texto ? ` · ${fotos === 1 ? "1 foto" : `${fotos} fotos`}` : ""}
                </p>
                <p className="text-xs text-suave">Pelo número {apelidos.get(m.numeroId) ?? "removido"}</p>
                {m.status === "Falhou" && m.erro && <p className="text-xs text-perigo">{m.erro}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
