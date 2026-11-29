import { useEffect, useMemo, useState } from "react";
import { Button } from "@/shared/ui/button";
import { AreaDeTexto, Label } from "@/shared/ui/campos";
import { Combobox } from "@/shared/ui/combobox";
import { Dialogo } from "@/shared/ui/Dialogo";
import { useNotificar } from "@/shared/ui/Toasts";
import type { ClienteResumo } from "@/features/pessoas/clientes/api";
import { SeletorDeCliente } from "@/features/pessoas/clientes/SeletorDeCliente";
import { enfileirarMensagem } from "@/features/whatsapp/api";
import { formatarTelefone } from "@/features/whatsapp/NumeroDeWhatsappCard";
import { useNumerosConectados } from "./useNumerosConectados";
import { DicaDeAjuda } from "@/shared/ui/DicaDeAjuda";

/** O que vai para o cliente: a foto (se houver) e a linha da mensagem de cada item (ex.: "• A-1 · Pijama longo · tamanhos: P, M"). */
export interface ItemParaWhatsapp {
  id: string;
  /** Nome da foto (a referência e o nome do produto, por exemplo). */
  nome: string;
  fotoUrl: string | null;
  linha: string;
}

/** Quem recebe, quando já se sabe (o aviso de uma encomenda): a tela não pede para escolher. */
export interface DestinatarioFixo {
  nome: string;
  telefone: string | null;
}

interface Props {
  aberto: boolean;
  itens: ItemParaWhatsapp[];
  aoFechar: () => void;
  /** Depois de a mensagem entrar na fila: quem chamou costuma limpar a seleção. */
  aoEnviado: () => void;
  clienteFixo?: DestinatarioFixo;
  /** Texto de partida, no lugar da lista de itens. A pessoa ainda pode editar. */
  mensagemInicial?: string;
  titulo?: string;
}

/** O WhatsApp aceita até 10 imagens por mensagem (álbum). */
const MAXIMO_DE_FOTOS = 10;

const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? "";

function mensagemPadrao(nome: string | null, itens: ItemParaWhatsapp[]): string {
  const saudacao = nome ? `Olá, ${primeiroNome(nome)}! Seguem os modelos:` : "Olá! Seguem os modelos:";
  return `${saudacao}\n\n${itens.map((i) => i.linha).join("\n")}`;
}

/**
 * Envio por WhatsApp (ADR 0018): escolhe o cliente e o número, confere a mensagem e confirma. A mensagem entra na fila do número e
 * sai em segundos, sozinha, com as fotos; se algo falhar, a tela avisa depois (AvisosDeWhatsapp).
 * Serve ao Saldo de estoque (fotos e lista de produtos) e ao aviso da encomenda (cliente e texto já conhecidos).
 */
export function EnviarPorWhatsapp({ aberto, itens, aoFechar, aoEnviado, clienteFixo, mensagemInicial, titulo = "Enviar no WhatsApp" }: Props) {
  const notificar = useNotificar();
  const [cliente, setCliente] = useState<ClienteResumo | null>(null);
  const [numeroId, setNumeroId] = useState("");
  // Enquanto a pessoa não mexe no texto, ele acompanha o cliente e os itens; depois que ela escreve, fica como ela deixou.
  const [textoEditado, setTextoEditado] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const { carregando, falhou, numeros } = useNumerosConectados(aberto);
  const fotos = useMemo(() => itens.filter((i) => i.fotoUrl), [itens]);

  const destinatario = clienteFixo ?? cliente;
  const texto = textoEditado ?? mensagemInicial ?? mensagemPadrao(destinatario?.nome ?? null, itens);
  const numero = numeros.find((n) => n.id === numeroId) ?? numeros[0];

  useEffect(() => {
    if (aberto) {
      setCliente(null);
      setTextoEditado(null);
      setNumeroId("");
      setEnviando(false);
    }
  }, [aberto]);

  const motivo = !destinatario
    ? "Escolha o cliente."
    : !destinatario.telefone
      ? "Este cliente não tem telefone cadastrado."
      : carregando
        ? "Procurando os números conectados..."
        : falhou
          ? "Não foi possível consultar os números de WhatsApp."
          : !numero
            ? "Nenhum número de WhatsApp conectado. Conecte um em Configurações da empresa."
            : fotos.length > MAXIMO_DE_FOTOS
              ? `Uma mensagem leva no máximo ${MAXIMO_DE_FOTOS} fotos. Marque menos produtos.`
              : texto.trim() === "" && fotos.length === 0
                ? "Escreva a mensagem."
                : enviando
                  ? "Enviando..."
                  : undefined;

  async function enviar() {
    if (motivo || !destinatario?.telefone || !numero) return;
    setEnviando(true);
    const r = await enfileirarMensagem({ numeroId: numero.id, destino: destinatario.telefone, texto, fotos: fotos.map((f) => f.fotoUrl!) });
    setEnviando(false);
    if (!r.ok) return notificar({ tipo: "erro", texto: r.erro });
    notificar({ tipo: "sucesso", texto: `Mensagem na fila. Ela sai em instantes pelo número ${numero.apelido}.` });
    aoEnviado();
    aoFechar();
  }

  return (
    <Dialogo aberto={aberto} aoFechar={aoFechar} titulo={titulo} largura="max-w-xl">
      <div className="flex flex-col gap-4">
        {clienteFixo ? (
          <p className="text-sm">
            Para <strong>{clienteFixo.nome}</strong>
            {clienteFixo.telefone ? ` · ${formatarTelefone(clienteFixo.telefone)}` : ""}
          </p>
        ) : (
          <SeletorDeCliente rotulo="Enviar para" valor={cliente} aoEscolher={setCliente} permitirCadastro autoFoco />
        )}

        {numeros.length > 1 ? (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="numero-whatsapp">Enviar pelo número</Label>
            <Combobox
              id="numero-whatsapp"
              valor={numero?.id ?? ""}
              aoMudar={setNumeroId}
              opcoes={numeros.map((n) => ({ valor: n.id, rotulo: n.telefone ? `${n.apelido} · ${formatarTelefone(n.telefone)}` : n.apelido }))}
              somenteDaLista
            />
          </div>
        ) : (
          numero && <p className="text-sm text-suave">Sai pelo número {numero.apelido}.</p>
        )}

        {itens.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">{fotos.length === 1 ? "1 foto" : `${fotos.length} fotos`}</span>
            {fotos.length > 0 ? (
              <ul aria-label="Fotos que vão na mensagem" className="flex flex-wrap gap-1.5">
                {fotos.map((f) => (
                  <li key={f.id}>
                    <img src={f.fotoUrl!} alt={f.nome} title={f.nome} className="size-12 rounded-padrao border border-borda object-cover" />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-suave">Os itens escolhidos não têm foto: só a mensagem vai para o cliente.</p>
            )}
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-1.5">
            <Label htmlFor="mensagem-whatsapp">Mensagem</Label>
            <DicaDeAjuda texto="A mensagem entra na fila do número e sai sozinha, com uma pequena espera antes de cada parte, como se alguém estivesse digitando." />
          </div>
          <AreaDeTexto id="mensagem-whatsapp" rows={6} value={texto} onChange={(e) => setTextoEditado(e.target.value)} />
        </div>

        <div className="flex justify-end gap-2">
          <Button variante="contorno" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button motivoDesabilitado={motivo} onClick={() => void enviar()}>
            Enviar
          </Button>
        </div>
      </div>
    </Dialogo>
  );
}
