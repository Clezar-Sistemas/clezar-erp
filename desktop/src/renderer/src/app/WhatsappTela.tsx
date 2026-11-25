import { PainelDoContatoNoWhatsapp } from "@/app/PainelDoContatoNoWhatsapp";
import { useAbaAtiva, useNavegacao } from "@/app/navegacao";
import { CaixaDeEntrada } from "@/features/whatsapp/inbox/CaixaDeEntrada";

/** A caixa de entrada do WhatsApp, aberta pelo botão do topo. */
export function WhatsappTela() {
  const visivel = useAbaAtiva();
  const { abrir } = useNavegacao();
  return (
    <CaixaDeEntrada
      visivel={visivel}
      aoConfigurarNumeros={() => void abrir("empresa")}
      painelDoContato={(conversa, aoMudar) => <PainelDoContatoNoWhatsapp key={conversa.id} conversa={conversa} aoMudar={aoMudar} />}
    />
  );
}
