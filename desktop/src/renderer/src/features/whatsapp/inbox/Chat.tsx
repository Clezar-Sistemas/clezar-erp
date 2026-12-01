import { Avatar } from "@/app/Avatar";
import { Carregando } from "@/shared/ui/Estados";
import { useNotificar } from "@/shared/ui/Toasts";
import { formatarTelefone } from "../NumeroDeWhatsappCard";
import { responder, type Conversa } from "./api";
import { Baloes } from "./Baloes";
import { Compositor } from "./Compositor";
import { nomeDaConversa } from "./formatos";
import { useBaloes } from "./useBaloes";

/** Uma conversa aberta. Quem usa dá `key` pela conversa: trocar de conversa não leva o rascunho junto. */
export function Chat({ conversa }: { conversa: Conversa }) {
  const notificar = useNotificar();
  const { baloes, recarregar } = useBaloes(conversa);

  async function enviar(texto: string, fotoBase64: string | null): Promise<boolean> {
    const erro = await responder(conversa.id, texto, fotoBase64);
    if (erro) {
      notificar({ tipo: "erro", texto: erro });
      return false;
    }
    await recarregar();
    return true;
  }

  return (
    <section aria-label={`Conversa com ${nomeDaConversa(conversa)}`} className="painel-de-conversa surgir flex min-h-0 min-w-80 flex-1 flex-col">
      <header className="flex items-center gap-3 border-b border-borda px-5 py-3">
        <Avatar nome={nomeDaConversa(conversa)} foto={conversa.fotoDoPerfilUrl} className="size-12 text-sm" />
        <div className="min-w-0">
          <h2 className="truncate font-medium">{nomeDaConversa(conversa)}</h2>
          <p className="truncate text-xs text-suave">
            {formatarTelefone(conversa.telefone)} · pelo número {conversa.numeroApelido}
          </p>
        </div>
      </header>
      {baloes ? <Baloes baloes={baloes} /> : <div className="flex-1"><Carregando rotulo="Carregando a conversa" /></div>}
      <Compositor aoEnviar={enviar} />
    </section>
  );
}
