import { useState } from "react";
import { Carregando, EstadoVazio } from "@/shared/ui/Estados";
import { useConfirmar } from "@/shared/ui/Confirmacao";
import { Button } from "@/shared/ui/button";
import { useNotificar } from "@/shared/ui/Toasts";
import { conectarNumero, criarNumero, desconectarNumero, removerNumero, type NumeroDeWhatsapp, type ResultadoDaAcao } from "./api";
import { MensagensDeWhatsapp } from "./MensagensDeWhatsapp";
import { NovoNumeroDeWhatsapp } from "./NovoNumeroDeWhatsapp";
import { NumeroDeWhatsappCard } from "./NumeroDeWhatsappCard";
import { useMensagensDeWhatsapp } from "./useMensagensDeWhatsapp";
import { useNumerosDeWhatsapp } from "./useNumerosDeWhatsapp";

/** Os números de WhatsApp da empresa: cada um com a sua conexão (QR code aparece aqui, ao vivo) e o seu limite de envio por dia. */
export function NumerosDeWhatsapp() {
  const notificar = useNotificar();
  const confirmar = useConfirmar();
  const { numeros, qrs, falhou, recarregar, aplicar, retirar } = useNumerosDeWhatsapp();
  const { mensagens } = useMensagensDeWhatsapp();
  const [ocupados, setOcupados] = useState<ReadonlySet<string>>(new Set());

  /** Roda uma ação de um número: marca como ocupado, e erro vira toast. */
  async function agir<T>(id: string, acao: () => Promise<ResultadoDaAcao<T>>, aoDarCerto: (valor: T) => void) {
    setOcupados((atual) => new Set(atual).add(id));
    try {
      const resultado = await acao();
      if (resultado.ok) aoDarCerto(resultado.valor);
      else notificar({ tipo: "erro", texto: resultado.erro });
    } finally {
      setOcupados((atual) => {
        const proximo = new Set(atual);
        proximo.delete(id);
        return proximo;
      });
    }
  }

  async function adicionar(apelido: string, limiteDiario: number): Promise<boolean> {
    const resultado = await criarNumero({ apelido, limiteDiario });
    if (!resultado.ok) {
      notificar({ tipo: "erro", texto: resultado.erro });
      return false;
    }
    aplicar(resultado.valor);
    notificar({ tipo: "sucesso", texto: `Número ${resultado.valor.apelido} adicionado. Clique em Conectar para ler o código.` });
    return true;
  }

  async function desconectar(numero: NumeroDeWhatsapp) {
    // Cancelar a leitura do código não custa nada; desconectar um número que está enviando para a fila dele.
    if (numero.status === "Conectado" && !(await confirmar({ titulo: "Desconectar o número?", mensagem: `O número ${numero.apelido} para de enviar e as mensagens da fila esperam até ele conectar de novo.`, confirmar: "Desconectar" }))) return;
    await agir(numero.id, () => desconectarNumero(numero.id), aplicar);
  }

  async function remover(numero: NumeroDeWhatsapp) {
    if (!(await confirmar({ titulo: "Remover o número?", mensagem: `O número ${numero.apelido} sai da lista. Para usar de novo, será preciso adicionar e ler o código outra vez.`, confirmar: "Remover", perigo: true }))) return;
    await agir(numero.id, () => removerNumero(numero.id), () => retirar(numero.id));
  }

  return (
    <div className="flex flex-col gap-6">
      <p className="rounded-lg bg-alerta-suave p-3 text-sm text-alerta">
        O WhatsApp pode banir números que enviam mensagens automáticas. Use sempre um <strong>número secundário</strong> da loja, nunca o principal.
      </p>

      <NovoNumeroDeWhatsapp aoAdicionar={adicionar} />

      {numeros === null && !falhou && <Carregando rotulo="Carregando os números" linhas={3} />}
      {numeros === null && falhou && (
        <EstadoVazio titulo="Não foi possível carregar os números" descricao="Verifique a conexão com o servidor." acao={<Button variante="contorno" onClick={() => void recarregar()}>Tentar de novo</Button>} />
      )}
      {numeros?.length === 0 && <EstadoVazio titulo="Nenhum número ainda" descricao="Adicione um número acima e conecte lendo o código no celular." />}
      {numeros && numeros.length > 0 && (
        <ul className="flex flex-col gap-3">
          {numeros.map((numero) => (
            <NumeroDeWhatsappCard
              key={numero.id}
              numero={numero}
              {...(qrs[numero.id] ? { qr: qrs[numero.id] } : {})}
              ocupado={ocupados.has(numero.id)}
              aoConectar={() => void agir(numero.id, () => conectarNumero(numero.id), aplicar)}
              aoDesconectar={() => void desconectar(numero)}
              aoRemover={() => void remover(numero)}
            />
          ))}
        </ul>
      )}

      {numeros && mensagens && <MensagensDeWhatsapp mensagens={mensagens} numeros={numeros} />}
    </div>
  );
}
