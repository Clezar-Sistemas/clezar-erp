import { useState } from "react";
import type { ItemDeModulo, Modulo } from "@/app/modulos";
import { ConfiguracaoDeEncomendas } from "@/features/encomendas/configuracao/ConfiguracaoDeEncomendas";
import { HubDoModulo } from "@/features/hub/Hub";
import { ConfiguracaoDeVendas } from "@/features/vendas/configuracao/ConfiguracaoDeVendas";
import { NumerosDeWhatsapp } from "@/features/whatsapp/NumerosDeWhatsapp";
import { Dialogo } from "@/shared/ui/Dialogo";

/** Tela das configurações da empresa: as operações "Parametrizar ..." abrem um diálogo, não uma aba. */
export function ConfiguracoesDaEmpresa({ modulo }: { modulo: Modulo }) {
  const [aberto, setAberto] = useState<ItemDeModulo | null>(null);
  const fechar = () => setAberto(null);

  return (
    <>
      <HubDoModulo modulo={modulo} aoAbrirDialogo={setAberto} />
      <Dialogo aberto={aberto?.id === "vendas/configuracao"} aoFechar={fechar} titulo="Parametrizar vendas" largura="max-w-2xl">
        {aberto?.id === "vendas/configuracao" && <ConfiguracaoDeVendas aoSalvar={fechar} />}
      </Dialogo>
      <Dialogo aberto={aberto?.id === "encomendas/configuracao"} aoFechar={fechar} titulo="Parametrizar encomendas" largura="max-w-2xl">
        {aberto?.id === "encomendas/configuracao" && <ConfiguracaoDeEncomendas aoSalvar={fechar} />}
      </Dialogo>
      <Dialogo aberto={aberto?.id === "whatsapp/numeros"} aoFechar={fechar} titulo="Números de WhatsApp" largura="max-w-3xl">
        {aberto?.id === "whatsapp/numeros" && <NumerosDeWhatsapp />}
      </Dialogo>
    </>
  );
}
