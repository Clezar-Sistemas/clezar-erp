import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

function gravarAtomico(arquivo: string, conteudo: string | Buffer): void {
  mkdirSync(dirname(arquivo), { recursive: true });
  const temporario = `${arquivo}.tmp`;
  writeFileSync(temporario, conteudo, { mode: 0o600 });
  renameSync(temporario, arquivo);
}

export class ConfigLocal {
  /** `padrao`: servidor usado enquanto nenhum foi escolhido. */
  constructor(
    private readonly arquivo: string,
    private readonly padrao: string | null = null,
  ) {}

  servidor(): string | null {
    try {
      const dados = JSON.parse(readFileSync(this.arquivo, "utf8")) as { servidor?: unknown };
      return typeof dados.servidor === "string" ? dados.servidor : this.padrao;
    } catch {
      return this.padrao;
    }
  }

  definirServidor(url: string): void {
    gravarAtomico(this.arquivo, JSON.stringify({ servidor: url }));
  }
}

/**
 * Refresh token num arquivo que só o usuário lê. Sem o cofre do sistema de propósito: no macOS sem assinatura da Apple ele pede
 * a senha do Keychain (ADR 0003). A senha do usuário nunca é guardada.
 */
export class RefreshTokenGuardado {
  constructor(private readonly arquivo: string) {}

  async ler(): Promise<string | null> {
    try {
      return readFileSync(this.arquivo, "utf8") || null;
    } catch {
      return null;
    }
  }

  async gravar(token: string | null): Promise<void> {
    if (token !== null) gravarAtomico(this.arquivo, token);
    else rmSync(this.arquivo, { force: true });
  }
}
