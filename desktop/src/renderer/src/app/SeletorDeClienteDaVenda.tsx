import { useEffect, useRef, useState } from "react";
import { SeletorDeCliente } from "@/features/pessoas/clientes/SeletorDeCliente";
import { IconeUsuario } from "@/shared/ui/icones";
import { obterCliente, type ClienteResumo } from "@/features/pessoas/clientes/api";

/**
 * O seletor de cliente do PDV: o de Pessoas (busca por nome, telefone ou documento, e cadastra na hora se não existe), entregue à tela de
 * Vendas por aqui, porque uma feature não importa de outra. Devolve só o id do escolhido, ou nulo para consumidor final.
 */
export function SeletorDeClienteDaVenda({ aoEscolher, clienteInicial }: { aoEscolher: (clienteId: string | null) => void; clienteInicial?: string }) {
  const [cliente, setCliente] = useState<ClienteResumo | null>(null);
  const escolher = useRef(aoEscolher);
  escolher.current = aoEscolher;
  // Depois que a pessoa mexe no campo, a resposta do cliente inicial não sobrescreve a escolha.
  const mexeu = useRef(false);

  useEffect(() => {
    if (!clienteInicial) return;
    let atual = true;
    void obterCliente(clienteInicial).then(({ cliente: c }) => {
      if (!atual || mexeu.current || !c) return;
      setCliente({ id: c.id, nome: c.nome, documento: c.documento, telefone: c.telefone, cidade: c.cidade, uf: c.uf, ativo: c.ativo });
      escolher.current(c.id);
    });
    return () => {
      atual = false;
    };
  }, [clienteInicial]);
  return (
    <SeletorDeCliente
      rotulo="Cliente"
      icone={<IconeUsuario />}
      ajuda="Vazio é consumidor final."
      valor={cliente}
      aoEscolher={(c) => {
        mexeu.current = true;
        setCliente(c);
        aoEscolher(c?.id ?? null);
      }}
      permitirCadastro
    />
  );
}
