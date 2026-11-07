import { useEffect, useMemo, useState } from "react";
import { Button } from "@/shared/ui/button";
import { AreaDeTexto, Label } from "@/shared/ui/campos";
import { Dialogo } from "@/shared/ui/Dialogo";
import { useNotificar } from "@/shared/ui/Toasts";
import type { ClienteResumo } from "@/features/pessoas/clientes/api";
import { SeletorDeCliente } from "@/features/pessoas/clientes/SeletorDeCliente";

/** O que vai para o cliente: a foto (se houver) e a linha da mensagem de cada item (ex.: "• A-1 · Pijama longo · tamanhos: P, M"). */
export interface ItemParaWhatsapp {
  id: string;
  /** Nome do arquivo da foto (a referência e o nome do produto, por exemplo). */
  nome: string;
  fotoUrl: string | null;
  linha: string;
}

interface Props {
  aberto: boolean;
  itens: ItemParaWhatsapp[];
  aoFechar: () => void;
  /** Depois de abrir a pasta e a conversa: quem chamou costuma limpar a seleção. */
  aoEnviado: () => void;
}

const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? "";

function mensagemPadrao(cliente: ClienteResumo | null, itens: ItemParaWhatsapp[]): string {
  const saudacao = cliente ? `Olá, ${primeiroNome(cliente.nome)}! Seguem os modelos:` : "Olá! Seguem os modelos:";
  return `${saudacao}\n\n${itens.map((i) => i.linha).join("\n")}`;
}

/**
 * Envio por WhatsApp sem API: escolhe o cliente, confere a mensagem e confirma. O app salva as fotos numa pasta temporária,
 * abre a pasta e a conversa do cliente com a mensagem pronta; quem arrasta as fotos para a conversa e envia é a pessoa.
 * Serve ao Saldo de estoque e, depois, à operação de Vendas.
 */
export function EnviarPorWhatsapp({ aberto, itens, aoFechar, aoEnviado }: Props) {
  const notificar = useNotificar();
  const [cliente, setCliente] = useState<ClienteResumo | null>(null);
  // Enquanto a pessoa não mexe no texto, ele acompanha o cliente e os itens; depois que ela escreve, fica como ela deixou.
  const [textoEditado, setTextoEditado] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const fotos = useMemo(() => itens.filter((i) => i.fotoUrl), [itens]);
  const texto = textoEditado ?? mensagemPadrao(cliente, itens);

  useEffect(() => {
    if (aberto) {
      setCliente(null);
      setTextoEditado(null);
      setEnviando(false);
    }
  }, [aberto]);

  const motivo = !cliente ? "Escolha o cliente." : !cliente.telefone ? "Este cliente não tem telefone cadastrado." : enviando ? "Enviando..." : undefined;

  async function enviar() {
    if (!cliente?.telefone) return;
    if (!window.clezar?.whatsapp) return notificar({ tipo: "erro", texto: "O envio por WhatsApp só funciona no aplicativo instalado." });
    setEnviando(true);
    const r = await window.clezar.whatsapp.enviar({
      telefone: cliente.telefone,
      texto,
      fotos: fotos.map((f) => ({ url: f.fotoUrl!, nome: f.nome })),
    });
    setEnviando(false);
    if (!r.ok) return notificar({ tipo: "erro", texto: r.erro });
    if (r.semFoto.length > 0) notificar({ tipo: "aviso", texto: `Não deu para baixar a foto de: ${r.semFoto.join(", ")}.` });
    notificar({ tipo: "sucesso", texto: r.fotos > 0 ? "Abrimos a pasta e a conversa. Arraste as fotos para o WhatsApp e envie." : "Abrimos a conversa." });
    aoEnviado();
    aoFechar();
  }

  return (
    <Dialogo aberto={aberto} aoFechar={aoFechar} titulo="Enviar no WhatsApp" largura="max-w-xl">
      <div className="flex flex-col gap-4">
        <SeletorDeCliente rotulo="Enviar para" valor={cliente} aoEscolher={setCliente} permitirCadastro autoFoco />

        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">{fotos.length === 1 ? "1 foto" : `${fotos.length} fotos`}</span>
          {fotos.length > 0 ? (
            <ul aria-label="Fotos que vão na pasta" className="flex flex-wrap gap-1.5">
              {fotos.map((f) => (
                <li key={f.id}>
                  <img src={f.fotoUrl!} alt={f.nome} title={f.nome} className="size-12 rounded-padrao border border-borda object-cover" />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-suave">Os itens escolhidos não têm foto: só a mensagem vai para a conversa.</p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="mensagem-whatsapp">Mensagem</Label>
          <AreaDeTexto id="mensagem-whatsapp" rows={6} value={texto} onChange={(e) => setTextoEditado(e.target.value)} />
        </div>

        <p className="text-xs text-suave">O WhatsApp não deixa programas anexarem fotos sozinhos: vamos abrir a pasta com as fotos e a conversa do cliente. É só arrastar as fotos para a conversa e enviar.</p>

        <div className="flex justify-end gap-2">
          <Button variante="contorno" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button motivoDesabilitado={motivo} onClick={() => void enviar()}>
            Abrir no WhatsApp
          </Button>
        </div>
      </div>
    </Dialogo>
  );
}
