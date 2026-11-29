/** Identifica a sessão de um número no worker. A empresa vem junto porque é ela que a API precisa nos avisos. */
export interface ChaveDaSessao {
  empresaId: string;
  numeroId: string;
}

export interface PedidoDeEnvio {
  mensagemId: string;
  destino: string;
  /** Pode ser vazio quando a mensagem é só de fotos. */
  texto: string;
  /** Endereços das fotos, na ordem. A API só manda fotos da própria empresa. */
  fotos: string[];
}

export interface ResultadoDoEnvio {
  ok: boolean;
  erro?: string;
  /** Parte da mensagem já chegou ao cliente (o texto foi e uma foto falhou): não pode ser repetida inteira. */
  parcial?: boolean;
}

export interface FotoBaixada {
  mimetype: string;
  dados: Buffer;
  nome: string;
}

/** Baixa uma foto para enviar. Rejeita se o endereço não é permitido, se não é imagem ou se é grande demais. */
export type BaixadorDeFotos = (url: string) => Promise<FotoBaixada>;

/** O que o worker faz numa conversa. É a única parte que conhece o WhatsApp de verdade. */
export interface Remetente {
  /** Mostra "digitando..." para o destino. Rejeita se o número não tem WhatsApp. */
  digitando(destino: string): Promise<void>;
  /** Para o "digitando" e envia o texto. */
  enviar(destino: string, texto: string): Promise<void>;
  /** Para o "digitando" e envia a foto. */
  enviarFoto(destino: string, foto: FotoBaixada): Promise<void>;
}

/** Uma mensagem que passou pelo número, como a API a recebe (ADR 0019). */
export interface MensagemDaConversa {
  idNoWhatsapp: string;
  /** O telefone do contato, só dígitos com DDI. */
  telefone: string;
  nome?: string;
  /** Saiu deste número (pelo ERP ou pelo celular). */
  deMim: boolean;
  tipo: "texto" | "foto" | "outro";
  texto: string;
  fotoBase64?: string;
  /** A foto de perfil do contato, quando acabou de ser buscada. */
  fotoDoPerfilBase64?: string;
  /** Data e hora ISO, pelo relógio do WhatsApp. */
  em: string;
}

export type MensagemParaApi = MensagemDaConversa & ChaveDaSessao;

/** Conta à API cada mensagem que passou pelo número. */
export interface RelatorDeMensagens {
  relatarMensagem(mensagem: MensagemParaApi): Promise<RespostaDaApi>;
}

/** Avisos que a sessão dá ao gerenciador. */
export interface RetornosDaSessao {
  aoReceberQr(qr: string): void;
  aoFicarPronta(telefone: string): void;
  aoDesconectar(motivo: string): void;
  /** A leitura pode demorar (baixar a foto); quem recebe entrega na ordem em que os avisos chegaram. */
  aoPassarMensagem(leitura: Promise<MensagemDaConversa | null>): void;
}

export interface SessaoDoWhatsapp extends Remetente {
  /** Abre o navegador e a sessão do WhatsApp Web. Os avisos (QR, pronta) chegam pelos retornos. */
  iniciar(): Promise<void>;
  /** Sai da conta (logout) e apaga a sessão salva: o próximo uso pede o QR de novo. */
  encerrar(): Promise<void>;
  /** Fecha o navegador mantendo a sessão salva (usado ao desligar o worker). */
  parar(): Promise<void>;
}

export interface FabricaDeSessao {
  criar(chave: ChaveDaSessao, retornos: RetornosDaSessao): SessaoDoWhatsapp;
}

/** As sessões guardadas em disco, para reabrir sozinhas quando o worker reinicia. */
export interface ArmazemDeSessoes {
  listar(): Promise<ChaveDaSessao[]>;
  apagar(chave: ChaveDaSessao): Promise<void>;
}

export type TipoDeEvento = "qr" | "pronto" | "desconectado" | "enviada" | "falhou" | "parcial";

export interface EventoParaApi {
  empresaId: string;
  numeroId: string;
  tipo: TipoDeEvento;
  mensagemId?: string;
  dados?: string;
}

/** O que a API respondeu ao aviso: "desconhecido" é um número que ela não conhece (apagado), e a sessão deve ser descartada. */
export type RespostaDaApi = "ok" | "desconhecido" | "erro";

/** Conta à API o que aconteceu. */
export interface Relator {
  relatar(evento: EventoParaApi): Promise<RespostaDaApi>;
}

export class ErroDeSessao extends Error {}
