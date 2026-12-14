import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { BrowserWindow, app, dialog, ipcMain, nativeImage, safeStorage, session, shell, type IpcMainInvokeEvent } from "electron";
import type { RequisicaoApi, ResultadoAcao } from "@comum/tipos";
import { ConfigLocal, RefreshTokenGuardado } from "./armazenamento";
import { autoUpdater } from "electron-updater";
import { GerenteDeAtualizacao } from "./atualizacao";
import { AtualizadorDoMac } from "./atualizador-mac";
import { apagar, extrair, podeSubstituir, trocarAoFechar } from "./troca-do-app";
import { csp, navegacaoPermitida, remetenteConfiavel } from "./csp";
import { writeFile } from "node:fs/promises";
import { caminhoEmDocumentos } from "./pasta-de-documentos";
import { resultadoDaImpressao, salvarPdf } from "./pdf";
import { EscutaDeEventos } from "./eventos-de-whatsapp";
import { consultarCep, listarCidades, Localizador } from "./enderecos";
import { normalizarServidor, servidorPadrao } from "./servidor";
import { GerenteDeSessao } from "./sessao";
import { consultarVersao, instaladorNoServidor } from "./versao";

const desenvolvimento = !app.isPackaged;

app.setName("ClezarERP");

/**
 * Ícone do app. No instalador (macOS e Windows) o electron-builder gera os ícones a partir de build/icon.png (no macOS,
 * de build/icon-mac.png, que tem margem transparente como o Dock espera); em desenvolvimento eles não estão no pacote,
 * então vêm direto da pasta do projeto (Dock e janela).
 */
const arquivoDoIcone = join(app.getAppPath(), "build", process.platform === "darwin" ? "icon-mac.png" : "icon.png");
const iconeDeDesenvolvimento = desenvolvimento && existsSync(arquivoDoIcone) ? nativeImage.createFromPath(arquivoDoIcone) : undefined;

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

let janela: BrowserWindow | null = null;

function origemApp(): string {
  return desenvolvimento && process.env["ELECTRON_RENDERER_URL"]
    ? process.env["ELECTRON_RENDERER_URL"]
    : pathToFileURL(join(__dirname, "../renderer/index.html")).href;
}

const config = new ConfigLocal(
  join(app.getPath("userData"), "config.json"),
  // Em desenvolvimento, CLEZAR_SERVIDOR (definida no launch.json) evita perguntar o endereço da API a cada execução.
  servidorPadrao(app.isPackaged, import.meta.env.MAIN_VITE_SERVIDOR_PADRAO, process.env["CLEZAR_SERVIDOR"]),
);
// Definido no início do app: a checagem de disponibilidade do cofre do sistema é assíncrona.
let cofreDisponivel = false;
const refreshGuardado = new RefreshTokenGuardado(join(app.getPath("userData"), "sessao.bin"), {
  disponivel: () => cofreDisponivel,
  cifrar: (texto) => safeStorage.encryptStringAsync(texto),
  decifrar: async (dados) => {
    const { result, shouldReEncrypt } = await safeStorage.decryptStringAsync(dados);
    return { texto: result, recifrar: shouldReEncrypt };
  },
});

let sessao: GerenteDeSessao;
const localizador = new Localizador(fetch, app.getVersion());

// Eventos ao vivo dos números de WhatsApp (QR code, status): o main abre a conexão com a API (só ele tem o token) e repassa ao renderer.
const escutaDeWhatsapp = new EscutaDeEventos({
  abrir: (sinal) => sessao.abrirFluxo("/api/whatsapp/eventos", sinal),
  emitir: (evento) => janela?.webContents.send("whatsapp:evento", evento),
  esperar: (ms) => new Promise((resolver) => setTimeout(resolver, ms)),
});
let usuarioDaEscuta = "";

function criarSessao(): GerenteDeSessao {
  return new GerenteDeSessao({
    fetch: (entrada, init) => fetch(entrada, { ...init, signal: AbortSignal.timeout(30_000) }),
    fetchSemPrazo: (entrada, init) => fetch(entrada, init),
    servidor: () => config.servidor(),
    refreshGuardado,
    agora: () => Date.now(),
    emitir: (estado) => {
      janela?.webContents.send("sessao:mudou", estado);
      // Só reabre os eventos quando muda quem está logado ou a empresa (não a cada renovação de token).
      const chave = `${estado.autenticado}:${estado.empresaAtivaId ?? ""}`;
      if (chave !== usuarioDaEscuta) {
        usuarioDaEscuta = chave;
        escutaDeWhatsapp.reiniciar();
      }
    },
  });
}

// No macOS o executável fica em ClezarERP.app/Contents/MacOS/. Sem assinatura da Apple, quem atualiza é o nosso atualizador.
const pacoteDoApp = dirname(dirname(dirname(app.getPath("exe"))));
const trocaNoMac = process.platform === "darwin" && app.isPackaged && podeSubstituir(pacoteDoApp);
const atualizadorDoSistema = trocaNoMac
  ? new AtualizadorDoMac({
      buscar: fetch,
      versaoAtual: app.getVersion(),
      arquitetura: process.arch,
      pasta: join(app.getPath("userData"), "atualizacao"),
      apagar,
      extrair,
      substituirESair: (pacoteNovo) => {
        trocarAoFechar(pacoteNovo, pacoteDoApp);
        app.quit();
      },
    })
  : autoUpdater;

const atualizacao = new GerenteDeAtualizacao(
  atualizadorDoSistema,
  process.platform === "win32" || trocaNoMac,
  (estado) => janela?.webContents.send("atualizacao:mudou", estado),
  (mensagem) => console.warn(mensagem),
);

/** Registra um canal IPC que só aceita mensagens vindas da própria janela do app. */
function canal<A extends unknown[], R>(nome: string, tratador: (...args: A) => R | Promise<R>): void {
  ipcMain.handle(nome, (evento: IpcMainInvokeEvent, ...args: unknown[]) => {
    if (!remetenteConfiavel(evento.senderFrame?.url, origemApp())) {
      throw new Error("Remetente não confiável.");
    }
    return tratador(...(args as A));
  });
}

async function definirServidor(entrada: unknown): Promise<ResultadoAcao> {
  const resultado = normalizarServidor(String(entrada));
  if (!resultado.ok) return resultado;

  try {
    const r = await fetch(`${resultado.url}/health/live`, { signal: AbortSignal.timeout(8_000) });
    if (!r.ok) return { ok: false, erro: "O servidor respondeu, mas não parece ser o ClezarERP." };
  } catch {
    return { ok: false, erro: "Não foi possível conectar a esse endereço." };
  }

  if (config.servidor() !== resultado.url) {
    await sessao.sair();
    config.definirServidor(resultado.url);
  }
  janela?.webContents.send("sessao:mudou", sessao.estado());
  if (app.isPackaged) atualizacao.iniciar(resultado.url);
  return { ok: true };
}

/**
 * O servidor responde? Serve à tela "Conectando ao servidor": o app pode abrir antes da API subir (F5 em desenvolvimento, servidor
 * reiniciando) e espera em vez de mostrar erro no login. Quando responde e há sessão guardada, ela é retomada aqui.
 */
async function servidorDisponivel(): Promise<boolean> {
  const base = config.servidor();
  if (!base) return false;
  try {
    const r = await fetch(`${base}/health/live`, { signal: AbortSignal.timeout(2_000) });
    if (!r.ok) return false;
  } catch {
    return false;
  }
  if (!sessao.estado().autenticado) await sessao.restaurar();
  return true;
}

/** Último link de download informado pelo servidor: o renderer só pede para abrir, não escolhe o endereço. */
let linkDeDownload = "";

async function versaoExigida() {
  const base = config.servidor();
  if (!base) return null;
  const situacao = await consultarVersao(base, app.getVersion());
  if (!situacao) return null;
  // Sem link configurado no servidor, baixa o instalador que ele mesmo publica.
  const link = situacao.link || instaladorNoServidor(base, process.platform);
  linkDeDownload = link;
  return { ...situacao, link };
}

/** `restauracao`: a sessão anterior ainda sendo retomada. O renderer só recebe o estado depois, para não piscar o login. */
function registrarCanais(restauracao: Promise<unknown>): void {
  canal("servidor:definir", (url: unknown) => definirServidor(url));
  canal("servidor:disponivel", () => servidorDisponivel());
  canal("servidor:versao", () => versaoExigida());
  canal("servidor:baixar", async () => {
    const servidor = config.servidor();
    const link = linkDeDownload || (servidor ? instaladorNoServidor(servidor, process.platform) : "");
    if (link) await shell.openExternal(link);
  });
  canal("sessao:estado", async () => {
    await restauracao;
    return sessao.estado();
  });
  canal("sessao:login", (login: unknown, senha: unknown) => sessao.login(String(login), String(senha)));
  canal("sessao:selecionar-empresa", (id: unknown) => sessao.selecionarEmpresa(String(id)));
  canal("sessao:trocar-senha", (atual: unknown, nova: unknown) => sessao.trocarSenha(String(atual), String(nova)));
  canal("sessao:sair", () => sessao.sair());
  canal("api:requisitar", (req: unknown) => sessao.requisitar(req as RequisicaoApi));
  canal("impressao:salvar-pdf", (nome: unknown) =>
    salvarPdf(String(nome), {
      escolherDestino: async (sugerido) => {
        if (!janela) return null;
        const escolha = await dialog.showSaveDialog(janela, { defaultPath: caminhoEmDocumentos(app.getPath("documents"), sugerido), filters: [{ name: "PDF", extensions: ["pdf"] }] });
        return escolha.canceled ? null : (escolha.filePath ?? null);
      },
      imprimir: () => janela!.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true }),
      gravar: (caminho, conteudo) => writeFile(caminho, conteudo),
      mostrar: (caminho) => shell.showItemInFolder(caminho),
    }),
  );
  canal(
    "impressao:imprimir",
    () => new Promise((resolver) => janela!.webContents.print({ printBackground: true }, (ok, motivo) => resolver(resultadoDaImpressao(ok, motivo)))),
  );
  canal("endereco:cep", (cep: unknown) => consultarCep(cep));
  canal("endereco:localizar", (endereco: unknown) => localizador.localizar((endereco ?? {}) as Record<string, unknown>));
  canal("endereco:cidades", (uf: unknown) => listarCidades(uf));
  canal("whatsapp:ouvir", () => escutaDeWhatsapp.iniciar());
  canal("whatsapp:parar", () => escutaDeWhatsapp.encerrar());
  // Só no dev, que não verifica atualização: CLEZAR_ATUALIZACAO=manual|baixando|pronta mostra o aviso.
  const simulado = desenvolvimento ? process.env["CLEZAR_ATUALIZACAO"] : undefined;
  canal("atualizacao:estado", () => (simulado ? { status: simulado, versao: "9.9.9" } : atualizacao.estado()));
  canal("atualizacao:instalar", () => atualizacao.instalar());
}

function protegerSessaoDoNavegador(): void {
  const sessaoPadrao = session.defaultSession;
  sessaoPadrao.setPermissionRequestHandler((_contents, _permissao, resposta) => resposta(false));
  sessaoPadrao.setPermissionCheckHandler(() => false);

  // Planilhas e CSV são baixados pela tela: o diálogo já abre na mesma pasta dos PDFs.
  sessaoPadrao.on("will-download", (_evento, item) => {
    item.setSaveDialogOptions({ defaultPath: caminhoEmDocumentos(app.getPath("documents"), item.getFilename()) });
  });

  if (desenvolvimento) {
    sessaoPadrao.webRequest.onHeadersReceived((detalhes, resposta) => {
      resposta({ responseHeaders: { ...detalhes.responseHeaders, "Content-Security-Policy": [csp(true)] } });
    });
  }
}

app.on("web-contents-created", (_evento, contents) => {
  // Nenhuma janela nova no app. Só o link "Abrir no OpenStreetMap" do mapa sai, para o navegador do sistema.
  contents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://www.openstreetmap.org/")) void shell.openExternal(url);
    return { action: "deny" };
  });
  contents.on("will-attach-webview", (evento) => evento.preventDefault());
  contents.on("will-navigate", (evento, url) => {
    if (!navegacaoPermitida(url, origemApp())) evento.preventDefault();
  });
});

function criarJanela(): void {
  janela = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    show: false,
    title: "ClezarERP",
    ...(iconeDeDesenvolvimento ? { icon: iconeDeDesenvolvimento } : {}),
    backgroundColor: "#ffffff",
    // No macOS os botões de janela ficam no começo do topo do app (ver app/Layout.tsx no renderer).
    ...(process.platform === "darwin" ? { titleBarStyle: "hidden" as const, trafficLightPosition: { x: 18, y: 23 } } : {}),
    webPreferences: {
      preload: join(__dirname, "../preload/index.js"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: false,
      devTools: desenvolvimento,
    },
  });
  janela.once("ready-to-show", () => {
    // Abre o mais ampla possível (maximizada, não em tela cheia); width/height valem ao restaurar.
    janela?.maximize();
    janela?.show();
  });
  janela.on("closed", () => {
    escutaDeWhatsapp.encerrar();
    janela = null;
  });

  if (desenvolvimento && process.env["ELECTRON_RENDERER_URL"]) {
    void janela.loadURL(process.env["ELECTRON_RENDERER_URL"]);
  } else {
    void janela.loadFile(join(__dirname, "../renderer/index.html"));
  }
}

app.on("second-instance", () => {
  if (janela) {
    if (janela.isMinimized()) janela.restore();
    janela.focus();
  }
});

app.whenReady().then(async () => {
  cofreDisponivel = await safeStorage.isAsyncEncryptionAvailable();
  sessao = criarSessao();
  protegerSessaoDoNavegador();
  // A janela não espera o servidor: com ele lento ou fora do ar, o app ficava até 30 s sem aparecer.
  registrarCanais(sessao.restaurar().catch((erro: unknown) => console.warn("Não foi possível retomar a sessão.", erro)));
  if (iconeDeDesenvolvimento) app.dock?.setIcon(iconeDeDesenvolvimento);
  criarJanela();
  if (app.isPackaged) atualizacao.iniciar(config.servidor());
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) criarJanela();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
