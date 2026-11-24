import { useCallback, useEffect, useRef, useState } from "react";
import type { EventoDeWhatsapp } from "@comum/tipos";
import { conectarNumero, listarNumeros, type NumeroDeWhatsapp } from "./api";

/**
 * Os números da empresa e o que chega ao vivo deles. O QR code vive só na memória desta tela (é um segredo de login que o WhatsApp
 * troca a cada ~20 s): some quando o número muda de status e nunca é guardado.
 */
export function useNumerosDeWhatsapp() {
  const [numeros, setNumeros] = useState<NumeroDeWhatsapp[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [qrs, setQrs] = useState<Record<string, string>>({});
  const jaPediuQr = useRef(new Set<string>());

  const recarregar = useCallback(async () => {
    const lista = await listarNumeros();
    setFalhou(lista === null);
    if (lista) setNumeros(lista);
  }, []);

  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  // O QR só chega ao vivo: quem abre a tela com um número já "aguardando a leitura" perdeu o que foi enviado antes. Pede de novo uma vez;
  // o worker devolve o QR atual (ou recomeça a sessão se ele já venceu) e ele chega pelos eventos.
  useEffect(() => {
    for (const n of numeros ?? []) {
      if (n.status === "AguardandoQr" && !(n.id in qrs) && !jaPediuQr.current.has(n.id)) {
        jaPediuQr.current.add(n.id);
        void conectarNumero(n.id);
      }
    }
  }, [numeros, qrs]);

  useEffect(() => {
    return window.clezar.whatsapp.aoReceberEvento((evento: EventoDeWhatsapp) => {
      if (evento.tipo === "qr" && evento.dados) {
        setQrs((atual) => ({ ...atual, [evento.numeroId]: evento.dados as string }));
        return;
      }
      if (evento.tipo !== "status") return;

      if (evento.dados !== "AguardandoQr") {
        setQrs((atual) => {
          if (!(evento.numeroId in atual)) return atual;
          const { [evento.numeroId]: _descartado, ...resto } = atual;
          return resto;
        });
      }
      // O telefone da conta só vem do servidor quando o número conecta; e um número que esta tela não conhece foi criado por outra pessoa.
      setNumeros((atual) => {
        const conhecido = atual?.some((n) => n.id === evento.numeroId) ?? false;
        if (!conhecido || evento.dados === "Conectado") void recarregar();
        return atual?.map((n) => (n.id === evento.numeroId && evento.dados ? { ...n, status: evento.dados } : n)) ?? atual;
      });
    });
  }, [recarregar]);

  /** Atualiza um número já alterado por uma ação desta tela, sem esperar o evento. */
  const aplicar = useCallback((numero: NumeroDeWhatsapp) => {
    setNumeros((atual) => (atual ? [...atual.filter((n) => n.id !== numero.id), numero].sort((a, b) => a.apelido.localeCompare(b.apelido, "pt-BR")) : [numero]));
  }, []);

  const retirar = useCallback((id: string) => {
    setNumeros((atual) => atual?.filter((n) => n.id !== id) ?? atual);
  }, []);

  return { numeros, qrs, falhou, recarregar, aplicar, retirar };
}
