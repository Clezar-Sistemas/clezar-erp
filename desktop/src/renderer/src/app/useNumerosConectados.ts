import { useEffect, useState } from "react";
import { listarNumeros, type NumeroDeWhatsapp } from "@/features/whatsapp/api";

interface Estado {
  carregando: boolean;
  falhou: boolean;
  /** Só os números conectados: são os que podem enviar. */
  numeros: NumeroDeWhatsapp[];
}

/** Os números de WhatsApp conectados da empresa, consultados toda vez que `ativo` vira verdadeiro (um diálogo que abre). */
export function useNumerosConectados(ativo: boolean): Estado {
  const [estado, setEstado] = useState<Estado>({ carregando: false, falhou: false, numeros: [] });

  useEffect(() => {
    if (!ativo) return;
    let atual = true;
    setEstado({ carregando: true, falhou: false, numeros: [] });
    void listarNumeros().then((lista) => {
      if (atual) setEstado({ carregando: false, falhou: lista === null, numeros: (lista ?? []).filter((n) => n.status === "Conectado") });
    });
    return () => {
      atual = false;
    };
  }, [ativo]);

  return estado;
}
