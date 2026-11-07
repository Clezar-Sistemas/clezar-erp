/**
 * Envio de fotos pelo WhatsApp sem API: o app baixa as fotos para uma pasta temporária, abre a pasta no gerenciador de
 * arquivos do sistema (Explorer, Finder...) e abre a conversa do cliente com a mensagem pronta (direto no aplicativo, ou pelo wa.me no navegador). O WhatsApp
 * não deixa nenhum programa anexar arquivos sozinho: quem arrasta as fotos para a conversa e envia é a pessoa.
 *
 * Tudo que cria fica dentro de uma pasta própria (`clezar-whatsapp`, na pasta temporária do sistema) e é apagado:
 * ao abrir o app e a cada 10 minutos (o que tem mais de 1 hora), ao gerar um novo envio (o anterior) e ao fechar o app.
 */

import { rmSync } from "node:fs";
import { mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { ResultadoDeWhatsapp } from "@comum/tipos";

type Buscar = (url: string, init?: RequestInit) => Promise<Response>;

/** Quanto tempo as fotos de um envio ficam na pasta antes de serem apagadas. */
export const VALIDADE_DAS_FOTOS_MS = 60 * 60 * 1000;
export const LIMITE_DE_FOTOS = 30;
const LIMITE_DE_BYTES = 10 * 1024 * 1024;
const LIMITE_DO_TEXTO = 4000;
const PRAZO_MS = 15_000;
const EXTENSOES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };

interface Dependencias {
  /** Pasta própria do app dentro da temporária do sistema. Só o que está dentro dela é criado e apagado. */
  pastaBase: string;
  buscar?: Buscar;
  agora?: () => number;
  /** Abre uma pasta no gerenciador de arquivos do sistema (shell.openPath). Devolve texto de erro, ou "" se abriu. */
  abrirPasta: (caminho: string) => Promise<string>;
  /** Abre o endereço no programa padrão (shell.openExternal); rejeita se nada no sistema abre aquele tipo de endereço. */
  abrirLink: (url: string) => Promise<void>;
  /** Servidor do ClezarERP configurado: as fotos podem vir dele (modo local) além de qualquer https. */
  servidor: () => string | null;
}

/** Telefone do cliente (só dígitos, com ou sem o 55) no formato do wa.me: DDI + DDD + número. */
export function telefoneParaWhatsapp(entrada: unknown): string | null {
  const digitos = typeof entrada === "string" ? entrada.replace(/\D/g, "") : "";
  if (digitos.length === 10 || digitos.length === 11) return `55${digitos}`;
  if ((digitos.length === 12 || digitos.length === 13) && digitos.startsWith("55")) return digitos;
  return null;
}

/** Nome de arquivo que vale no Windows, no macOS e no Linux: sem os caracteres proibidos, sem ponto ou espaço no fim. */
export function nomeDeArquivo(nome: unknown): string {
  const texto = typeof nome === "string" ? nome : "";
  // eslint-disable-next-line no-control-regex
  const limpo = texto.replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "").slice(0, 80);
  return limpo || "foto";
}

export class EnvioDeWhatsapp {
  private readonly buscar: Buscar;
  private readonly agora: () => number;

  constructor(private readonly dep: Dependencias) {
    this.buscar = dep.buscar ?? fetch;
    this.agora = dep.agora ?? Date.now;
  }

  private urlPermitida(url: string): boolean {
    let alvo: URL;
    try {
      alvo = new URL(url);
    } catch {
      return false;
    }
    if (alvo.protocol === "https:") return true;
    const servidor = this.dep.servidor();
    return servidor !== null && alvo.origin === new URL(servidor).origin;
  }

  async enviar(entrada: unknown): Promise<ResultadoDeWhatsapp> {
    const pedido = (entrada ?? {}) as Record<string, unknown>;
    const telefone = telefoneParaWhatsapp(pedido["telefone"]);
    if (!telefone) return { ok: false, erro: "O telefone do cliente não está completo. Informe o DDD e o número no cadastro dele." };
    const texto = typeof pedido["texto"] === "string" ? pedido["texto"].slice(0, LIMITE_DO_TEXTO) : "";
    const fotos = Array.isArray(pedido["fotos"]) ? (pedido["fotos"] as Record<string, unknown>[]).slice(0, LIMITE_DE_FOTOS) : [];
    const validas = fotos.filter((f) => typeof f?.["url"] === "string" && this.urlPermitida(f["url"]));
    if (validas.length === 0) return { ok: false, erro: "Nenhuma das fotos escolhidas pode ser enviada." };

    // Um envio novo apaga o anterior: a pasta não acumula durante o dia.
    await this.limparTudo();
    const pasta = join(this.dep.pastaBase, `envio-${this.agora()}`);
    await mkdir(pasta, { recursive: true });

    const semFoto: string[] = [];
    let salvas = 0;
    const largura = String(validas.length).length;
    for (const [i, foto] of validas.entries()) {
      const nome = nomeDeArquivo(foto["nome"]);
      try {
        const resposta = await this.buscar(foto["url"] as string, { signal: AbortSignal.timeout(PRAZO_MS) });
        const tipo = (resposta.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
        const extensao = EXTENSOES[tipo];
        if (!resposta.ok || !extensao) throw new Error("Resposta inválida.");
        const bytes = Buffer.from(await resposta.arrayBuffer());
        if (bytes.length === 0 || bytes.length > LIMITE_DE_BYTES) throw new Error("Tamanho inválido.");
        // O número na frente mantém a ordem da seleção e evita nomes repetidos (e os nomes reservados do Windows).
        await writeFile(join(pasta, `${String(i + 1).padStart(largura, "0")} - ${nome}.${extensao}`), bytes);
        salvas++;
      } catch {
        semFoto.push(nome);
      }
    }

    if (salvas === 0) {
      await rm(pasta, { recursive: true, force: true });
      return { ok: false, erro: "Não foi possível baixar as fotos. Confira a internet e tente de novo." };
    }

    const erroDaPasta = await this.dep.abrirPasta(pasta);
    if (erroDaPasta) return { ok: false, erro: "As fotos foram salvas, mas não foi possível abrir a pasta." };
    // A conversa abre por último, para o WhatsApp ficar na frente com a pasta ao lado. Primeiro direto no aplicativo
    // (whatsapp://); sem ele instalado, pelo wa.me, que abre no navegador (WhatsApp Web).
    const consulta = `phone=${telefone}&text=${encodeURIComponent(texto)}`;
    try {
      await this.dep.abrirLink(`whatsapp://send?${consulta}`);
    } catch {
      try {
        await this.dep.abrirLink(`https://wa.me/${telefone}?text=${encodeURIComponent(texto)}`);
      } catch {
        return { ok: false, erro: "As fotos estão na pasta, mas não foi possível abrir o WhatsApp." };
      }
    }
    return { ok: true, fotos: salvas, semFoto };
  }

  /** Apaga os envios com mais de `validadeMs` (a pasta de cada envio vale pela data de quando foi criada). */
  async limparAntigas(validadeMs: number = VALIDADE_DAS_FOTOS_MS): Promise<void> {
    for (const nome of await this.pastas()) {
      const caminho = join(this.dep.pastaBase, nome);
      try {
        const { mtimeMs } = await stat(caminho);
        if (this.agora() - mtimeMs > validadeMs) await rm(caminho, { recursive: true, force: true });
      } catch {
        // Sumiu no meio do caminho (ou o sistema não deixou): a próxima limpeza tenta de novo.
      }
    }
  }

  /** Apaga todos os envios. */
  async limparTudo(): Promise<void> {
    for (const nome of await this.pastas()) {
      await rm(join(this.dep.pastaBase, nome), { recursive: true, force: true }).catch(() => undefined);
    }
  }

  /** Ao fechar o app: apaga tudo na hora (síncrono, porque o processo termina logo depois). */
  limparTudoAoSair(): void {
    rmSync(this.dep.pastaBase, { recursive: true, force: true });
  }

  private async pastas(): Promise<string[]> {
    try {
      return (await readdir(this.dep.pastaBase)).filter((n) => n.startsWith("envio-"));
    } catch {
      return [];
    }
  }
}
