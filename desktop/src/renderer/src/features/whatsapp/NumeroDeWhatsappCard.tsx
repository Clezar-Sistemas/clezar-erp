import { Button } from "@/shared/ui/button";
import { Selo, type TomDoSelo } from "@/shared/ui/selo";
import type { NumeroDeWhatsapp } from "./api";
import { QrCode } from "./QrCode";

const SITUACOES: Record<string, { rotulo: string; tom: TomDoSelo }> = {
  Conectado: { rotulo: "Conectado", tom: "sucesso" },
  AguardandoQr: { rotulo: "Aguardando a leitura do código", tom: "alerta" },
  Desconectado: { rotulo: "Desconectado", tom: "neutro" },
};

/** "5541999998888" → "+55 (41) 99999-8888"; qualquer outro formato volta como veio. */
export function formatarTelefone(telefone: string): string {
  const m = /^55(\d{2})(\d{4,5})(\d{4})$/.exec(telefone);
  return m ? `+55 (${m[1]}) ${m[2]}-${m[3]}` : telefone;
}

interface Props {
  numero: NumeroDeWhatsapp;
  /** O QR code atual, se já chegou. */
  qr?: string;
  /** Há uma ação deste número em andamento. */
  ocupado: boolean;
  aoConectar: () => void;
  aoDesconectar: () => void;
  aoRemover: () => void;
}

/** Um número: situação, ações e, enquanto espera a leitura, o QR code. Não busca nada: quem decide o que fazer é a tela. */
export function NumeroDeWhatsappCard({ numero, qr, ocupado, aoConectar, aoDesconectar, aoRemover }: Props) {
  const situacao = SITUACOES[numero.status] ?? { rotulo: numero.status, tom: "neutro" as const };
  const aguardando = numero.status === "AguardandoQr";

  return (
    <li className="flex flex-col gap-4 rounded-xl border border-borda bg-cartao p-4" aria-label={`Número ${numero.apelido}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="truncate font-medium">{numero.apelido}</span>
          <span className="text-sm text-suave">
            {numero.telefone ? formatarTelefone(numero.telefone) : "Telefone aparece quando conectar"} · até {numero.limiteDiario} mensagens por dia
          </span>
        </div>
        <Selo tom={situacao.tom}>{situacao.rotulo}</Selo>
      </div>

      {aguardando && (
        <div className="flex flex-wrap items-center gap-6">
          {qr ? (
            <QrCode texto={qr} rotulo={`Código para conectar o número ${numero.apelido}`} />
          ) : (
            <div role="status" className="flex size-[220px] items-center justify-center rounded-lg border border-dashed border-borda-forte p-4 text-center text-sm text-suave">
              Gerando o código... Pode levar alguns segundos.
            </div>
          )}
          <ol className="flex max-w-xs list-decimal flex-col gap-1.5 pl-5 text-sm text-suave">
            <li>No celular desse número, abra o WhatsApp.</li>
            <li>Toque em Aparelhos conectados e em Conectar um aparelho.</li>
            <li>Aponte a câmera para este código. Ele se renova sozinho.</li>
          </ol>
        </div>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        {numero.status === "Desconectado" && (
          <>
            <Button variante="fantasma" tamanho="pequeno" disabled={ocupado} onClick={aoRemover}>
              Remover
            </Button>
            <Button tamanho="pequeno" disabled={ocupado} onClick={aoConectar}>
              Conectar
            </Button>
          </>
        )}
        {aguardando && (
          <Button variante="contorno" tamanho="pequeno" disabled={ocupado} onClick={aoDesconectar}>
            Cancelar
          </Button>
        )}
        {numero.status === "Conectado" && (
          <Button variante="contorno" tamanho="pequeno" disabled={ocupado} onClick={aoDesconectar}>
            Desconectar
          </Button>
        )}
      </div>
    </li>
  );
}
