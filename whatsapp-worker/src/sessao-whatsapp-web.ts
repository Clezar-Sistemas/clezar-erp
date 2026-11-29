import { mkdir, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import pkg from "whatsapp-web.js";
import { criarBuscadorDeFotoDoPerfil } from "./foto-do-perfil.js";
import { lerMensagem, type MensagemBruta } from "./leitor-de-mensagens.js";
import type { ArmazemDeSessoes, BaixadorDeFotos, ChaveDaSessao, FabricaDeSessao, FotoBaixada, RetornosDaSessao, SessaoDoWhatsapp } from "./tipos.js";

const { Client, LocalAuth, MessageMedia } = pkg;

const SEPARADOR = "_";
const PREFIXO_DA_PASTA = "session-"; // o LocalAuth do whatsapp-web.js guarda cada sessão em "session-<clientId>"
const PADRAO_DA_PASTA = /^session-([0-9a-f-]{36})_([0-9a-f-]{36})$/i;

export interface OpcoesDoWhatsappWeb {
  /** Onde o LocalAuth guarda as sessões. */
  pastaDeSessoes: string;
  /** Chromium já instalado no servidor (opcional; sem isso vale o que o Puppeteer baixou). */
  caminhoDoChromium?: string;
  /** Necessário em Docker rodando como root. Desligado, o Chromium usa o sandbox. */
  semSandbox: boolean;
  /** Baixa a foto de perfil dos contatos. Sem isto, as conversas ficam só com as iniciais. */
  baixar?: BaixadorDeFotos;
}

const idDoCliente = (chave: ChaveDaSessao): string => `${chave.empresaId}${SEPARADOR}${chave.numeroId}`;

/** Uma sessão do WhatsApp Web (Chromium + whatsapp-web.js). É a única classe que conhece a biblioteca. */
class SessaoWhatsappWeb implements SessaoDoWhatsapp {
  private cliente: InstanceType<typeof Client> | undefined;

  constructor(
    private readonly chave: ChaveDaSessao,
    private readonly retornos: RetornosDaSessao,
    private readonly opcoes: OpcoesDoWhatsappWeb,
  ) {}

  async iniciar(): Promise<void> {
    await mkdir(this.opcoes.pastaDeSessoes, { recursive: true });
    // Poucos recursos por número: cada um é um Chromium inteiro.
    const argumentos = ["--disable-dev-shm-usage", "--disable-gpu", "--no-first-run", "--disable-extensions", "--mute-audio"];
    if (this.opcoes.semSandbox) argumentos.push("--no-sandbox", "--disable-setuid-sandbox");

    const cliente = new Client({
      authStrategy: new LocalAuth({ clientId: idDoCliente(this.chave), dataPath: this.opcoes.pastaDeSessoes }),
      // Sem isto a biblioteca fixa uma versão antiga do WhatsApp Web (2.3000.1017054665, guardada num repositório de terceiros), que o
      // WhatsApp já não serve direito: a página nunca fica pronta e o QR não aparece (timeout de 30 s). Com "none" vale a versão atual.
      webVersionCache: { type: "none" },
      // O WhatsApp Web só renova o QR por uns minutos e depois para. Com um limite, a sessão avisa que desconectou (e o botão Conectar
      // recomeça com um QR novo) em vez de ficar parada num código morto, com um Chromium aberto à toa.
      qrMaxRetries: 5,
      puppeteer: { headless: true, args: argumentos, ...(this.opcoes.caminhoDoChromium ? { executablePath: this.opcoes.caminhoDoChromium } : {}) },
    });
    this.cliente = cliente;

    cliente.on("qr", (qr: string) => this.retornos.aoReceberQr(qr));
    cliente.on("ready", () => this.retornos.aoFicarPronta(cliente.info?.wid?.user ?? ""));
    cliente.on("auth_failure", (mensagem: string) => this.retornos.aoDesconectar(`Falha de autenticação: ${mensagem}`));
    cliente.on("disconnected", (motivo: string) => this.retornos.aoDesconectar(String(motivo)));

    // Recebidas e enviadas (pelo ERP ou pelo celular): o que passar a partir de agora entra na caixa de entrada.
    const fotoDoPerfil = this.opcoes.baixar && criarBuscadorDeFotoDoPerfil({ obterUrl: (id) => cliente.getProfilePicUrl(id), baixar: this.opcoes.baixar });
    cliente.on("message_create", (mensagem) => {
      this.retornos.aoPassarMensagem(
        lerMensagem(mensagem as unknown as MensagemBruta, async (lid) => (await cliente.getContactLidAndPhone([lid]))[0]?.pn, fotoDoPerfil),
      );
    });

    await cliente.initialize();
  }

  async digitando(destino: string): Promise<void> {
    const conversa = await this.conversa(destino);
    await conversa.sendStateTyping();
  }

  async enviar(destino: string, texto: string): Promise<void> {
    const conversa = await this.conversa(destino);
    await conversa.clearState();
    await this.exigirCliente().sendMessage(conversa.id._serialized, texto);
  }

  async enviarFoto(destino: string, foto: FotoBaixada): Promise<void> {
    const conversa = await this.conversa(destino);
    await conversa.clearState();
    await this.exigirCliente().sendMessage(conversa.id._serialized, new MessageMedia(foto.mimetype, foto.dados.toString("base64"), foto.nome));
  }

  async encerrar(): Promise<void> {
    await this.cliente?.logout();
    await this.cliente?.destroy();
  }

  async parar(): Promise<void> {
    await this.cliente?.destroy();
  }

  private exigirCliente(): InstanceType<typeof Client> {
    if (!this.cliente) throw new Error("A sessão ainda não foi aberta.");
    return this.cliente;
  }

  /** Resolve o número no WhatsApp (cuida do 9º dígito dos celulares) e recusa quem não tem conta. */
  private async conversa(destino: string) {
    const cliente = this.exigirCliente();
    const id = await cliente.getNumberId(destino);
    if (!id) throw new Error("Esse número não tem WhatsApp.");
    return cliente.getChatById(id._serialized);
  }
}

export class FabricaDeSessaoWhatsappWeb implements FabricaDeSessao {
  constructor(private readonly opcoes: OpcoesDoWhatsappWeb) {}

  criar(chave: ChaveDaSessao, retornos: RetornosDaSessao): SessaoDoWhatsapp {
    return new SessaoWhatsappWeb(chave, retornos, this.opcoes);
  }
}

export class ArmazemDeSessoesEmDisco implements ArmazemDeSessoes {
  constructor(private readonly pasta: string) {}

  async listar(): Promise<ChaveDaSessao[]> {
    try {
      return (await readdir(this.pasta))
        .map((nome) => PADRAO_DA_PASTA.exec(nome))
        .filter((achado): achado is RegExpExecArray => achado !== null)
        .map((achado) => ({ empresaId: achado[1]!.toLowerCase(), numeroId: achado[2]!.toLowerCase() }));
    } catch {
      return [];
    }
  }

  async apagar(chave: ChaveDaSessao): Promise<void> {
    await rm(join(this.pasta, `${PREFIXO_DA_PASTA}${idDoCliente(chave)}`), { recursive: true, force: true });
  }
}
