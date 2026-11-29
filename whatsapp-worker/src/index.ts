import { lerConfiguracao } from "./config.js";
import { criarBaixadorDeFotos } from "./baixador-de-fotos.js";
import { OPCOES_PADRAO } from "./fila-de-envio.js";
import { GerenciadorDeSessoes } from "./gerenciador-de-sessoes.js";
import { RelatorDaApi } from "./relator-da-api.js";
import { criarServidor } from "./servidor.js";
import { ArmazemDeSessoesEmDisco, FabricaDeSessaoWhatsappWeb } from "./sessao-whatsapp-web.js";

const config = lerConfiguracao(process.env);

const gerenciador = new GerenciadorDeSessoes(
  new FabricaDeSessaoWhatsappWeb({
    pastaDeSessoes: config.pastaDeSessoes,
    semSandbox: config.semSandbox,
    baixar: criarBaixadorDeFotos({ urlDaApi: config.urlDaApi }),
    ...(config.caminhoDoChromium ? { caminhoDoChromium: config.caminhoDoChromium } : {}),
  }),
  new ArmazemDeSessoesEmDisco(config.pastaDeSessoes),
  new RelatorDaApi({ urlDaApi: config.urlDaApi, segredo: config.segredo }),
  { ...OPCOES_PADRAO, minimoMs: config.esperaMinimaMs, maximoMs: config.esperaMaximaMs, baixar: criarBaixadorDeFotos({ urlDaApi: config.urlDaApi }) },
);

const servidor = criarServidor(gerenciador, config.segredo);
servidor.listen(config.porta, config.endereco, () => {
  console.log(`[worker] Ouvindo em http://${config.endereco}:${config.porta}`);
  void gerenciador.restaurar().then((n) => console.log(`[worker] ${n} sessão(ões) salva(s) reaberta(s).`));
});

let desligando = false;
const desligar = (sinal: string): void => {
  if (desligando) return;
  desligando = true;
  console.log(`[worker] ${sinal}: fechando as sessões...`);
  servidor.close();
  void gerenciador.pararTudo().finally(() => process.exit(0));
};
process.on("SIGINT", () => desligar("SIGINT"));
process.on("SIGTERM", () => desligar("SIGTERM"));
// Fechar o terminal (parar o F5) manda SIGHUP: sem isto os navegadores ficariam abertos.
process.on("SIGHUP", () => desligar("SIGHUP"));
