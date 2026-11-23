import { useState } from "react";
import { SeletorDeCliente } from "@/features/pessoas/clientes/SeletorDeCliente";
import type { ClienteResumo } from "@/features/pessoas/clientes/api";

/**
 * O seletor de cliente do PDV: o de Pessoas (busca por nome, telefone ou documento, e cadastra na hora se não existe), entregue à tela de
 * Vendas por aqui, porque uma feature não importa de outra. Devolve só o id do escolhido, ou nulo para consumidor final.
 */
export function SeletorDeClienteDaVenda({ aoEscolher }: { aoEscolher: (clienteId: string | null) => void }) {
  const [cliente, setCliente] = useState<ClienteResumo | null>(null);
  return (
    <SeletorDeCliente
      rotulo="Cliente (vazio é consumidor final)"
      valor={cliente}
      aoEscolher={(c) => {
        setCliente(c);
        aoEscolher(c?.id ?? null);
      }}
      permitirCadastro
    />
  );
}
