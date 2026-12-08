import { useState } from "react";
import { useBloqueioDeNavegacao, useNavegacao } from "@/app/navegacao";
import { avisarMudanca } from "@/shared/lib/mudancas";
import { useNotificar } from "@/shared/ui/Toasts";
import { atualizarModelo, criarModelo } from "../api";
import { CADASTRO_DE_MODELOS } from "../cadastro";
import type { Documento } from "../modelo";

export interface ModeloAberto {
  id?: string;
  nome: string;
  versao: number | string | null;
  documento: Documento;
  imagens: Record<string, string>;
}

/** O nome, o que já está gravado e o salvar do modelo. Sair com mudanças pendentes pede confirmação. */
export function useSalvarModelo(inicial: ModeloAberto, documento: Documento) {
  const notificar = useNotificar();
  const { navegar } = useNavegacao();
  const [nome, setNome] = useState(inicial.nome);
  const [gravado, setGravado] = useState({ id: inicial.id, versao: inicial.versao, nome: inicial.nome, documento: inicial.documento });
  const [salvando, setSalvando] = useState(false);
  const sujo = documento !== gravado.documento || nome !== gravado.nome;
  useBloqueioDeNavegacao(sujo);

  async function salvar() {
    if (salvando || (!sujo && gravado.id)) return;
    if (nome.trim().length < 2) {
      notificar({ tipo: "erro", texto: "Dê um nome ao modelo." });
      return;
    }
    setSalvando(true);
    try {
      const pedido = { nome: nome.trim(), versao: gravado.versao, documento };
      const resultado = gravado.id ? await atualizarModelo(gravado.id, pedido) : await criarModelo(pedido);
      if (!resultado.ok || !resultado.registro) {
        const erro = resultado.ok ? undefined : resultado;
        notificar({ tipo: "erro", texto: (erro && "erro" in erro && typeof erro.erro === "string" ? erro.erro : undefined) ?? "Não foi possível salvar o modelo. Confira se o nome já não está em uso." });
        return;
      }
      const registro = resultado.registro;
      setGravado({ id: registro.id, versao: registro.versao, nome, documento });
      avisarMudanca(CADASTRO_DE_MODELOS.raiz);
      notificar({ tipo: "sucesso", texto: "Modelo salvo." });
      // O cadastro novo vira a edição dele, para o próximo salvar atualizar (e não criar outro).
      if (!gravado.id) void navegar(`${CADASTRO_DE_MODELOS.raiz}/${registro.id}/editar`, { forcar: true });
    } catch {
      notificar({ tipo: "erro", texto: "Não foi possível conectar ao servidor." });
    } finally {
      setSalvando(false);
    }
  }

  return {
    nome,
    setNome,
    salvar,
    salvando,
    sujo,
    id: gravado.id,
    voltar: () => void navegar(CADASTRO_DE_MODELOS.raiz),
    duplicarModelo: () => void navegar(`${CADASTRO_DE_MODELOS.raiz}/${gravado.id}/duplicar`),
  };
}
