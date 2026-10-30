/**
 * Consulta de endereço: CEP no ViaCEP e posição no mapa no Nominatim (OpenStreetMap). As chamadas saem do
 * processo principal, para endereços fixos (o renderer não tem acesso à internet), e só com o que o usuário
 * pediu na tela: um CEP, ou um endereço para localizar. Nada é consultado enquanto se digita.
 */

import type { EnderecoParaLocalizar, ResultadoCep, ResultadoCidades, ResultadoLocalizacao } from "@shared/tipos";

type Buscar = (url: string, init?: RequestInit) => Promise<Response>;

const LIMITE_DE_TEXTO = 200;
const PRAZO_MS = 8_000;
/** O Nominatim pede no máximo 1 consulta por segundo. */
const INTERVALO_DO_MAPA_MS = 1_100;

const limpo = (texto: unknown) => (typeof texto === "string" ? texto.trim().slice(0, LIMITE_DE_TEXTO) : "");

async function buscarJson(buscar: Buscar, url: string, cabecalhos: Record<string, string> = {}): Promise<unknown> {
  const resposta = await buscar(url, { headers: { Accept: "application/json", ...cabecalhos }, signal: AbortSignal.timeout(PRAZO_MS) });
  if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
  return resposta.json();
}

export async function consultarCep(entrada: unknown, buscar: Buscar = fetch): Promise<ResultadoCep> {
  const cep = typeof entrada === "string" ? entrada.replace(/\D/g, "") : "";
  if (cep.length !== 8) return { ok: false, erro: "Informe um CEP com 8 dígitos." };
  try {
    const dados = (await buscarJson(buscar, `https://viacep.com.br/ws/${cep}/json/`)) as Record<string, unknown>;
    if (dados["erro"]) return { ok: false, erro: "CEP não encontrado. Preencha o endereço manualmente." };
    return {
      ok: true,
      logradouro: limpo(dados["logradouro"]),
      bairro: limpo(dados["bairro"]),
      cidade: limpo(dados["localidade"]),
      uf: limpo(dados["uf"]).toUpperCase().slice(0, 2),
    };
  } catch {
    return { ok: false, erro: "Não foi possível consultar o CEP agora. Preencha o endereço manualmente." };
  }
}

const cidadesPorUf = new Map<string, string[]>();

/** Municípios da UF no IBGE. A lista quase não muda: fica guardada até fechar o programa. */
export async function listarCidades(entrada: unknown, buscar: Buscar = fetch, guardadas = cidadesPorUf): Promise<ResultadoCidades> {
  const uf = typeof entrada === "string" ? entrada.trim().toUpperCase() : "";
  if (!/^[A-Z]{2}$/.test(uf)) return { ok: false, erro: "Informe a UF." };
  const guardada = guardadas.get(uf);
  if (guardada) return { ok: true, cidades: guardada };
  try {
    const dados = await buscarJson(buscar, `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${uf}/municipios?orderBy=nome`);
    const cidades = (Array.isArray(dados) ? dados : []).map((d) => limpo((d as Record<string, unknown>)["nome"])).filter(Boolean);
    if (cidades.length === 0) return { ok: false, erro: "Nenhuma cidade encontrada para essa UF." };
    guardadas.set(uf, cidades);
    return { ok: true, cidades };
  } catch {
    return { ok: false, erro: "Não foi possível carregar as cidades agora. Digite o nome da cidade." };
  }
}

export class Localizador {
  private ultima = 0;

  constructor(
    private readonly buscar: Buscar = fetch,
    private readonly versao = "0",
    private readonly agora: () => number = Date.now,
    private readonly dormir: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  ) {}

  /** Tenta o endereço completo e, se o mapa não o conhece, a rua sem o número. No máximo duas consultas. */
  async localizar(entrada: Partial<EnderecoParaLocalizar>): Promise<ResultadoLocalizacao> {
    const e = { logradouro: limpo(entrada.logradouro), numero: limpo(entrada.numero), bairro: limpo(entrada.bairro), cidade: limpo(entrada.cidade), uf: limpo(entrada.uf) };
    if (!e.cidade || (!e.logradouro && !e.bairro)) return { ok: false, erro: "Informe ao menos a rua (ou o bairro) e a cidade para localizar no mapa." };

    const tentativas = [
      [e.logradouro && e.numero ? `${e.logradouro}, ${e.numero}` : e.logradouro, e.bairro, e.cidade, e.uf, "Brasil"],
      [e.logradouro, e.cidade, e.uf, "Brasil"],
    ].map((partes) => partes.filter(Boolean).join(", "));

    try {
      for (const consulta of [...new Set(tentativas)]) {
        await this.respeitarIntervalo();
        const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=br&q=${encodeURIComponent(consulta)}`;
        const achados = (await buscarJson(this.buscar, url, { "User-Agent": `ClezarERP/${this.versao}`, "Accept-Language": "pt-BR" })) as { lat?: string; lon?: string }[];
        const [primeiro] = Array.isArray(achados) ? achados : [];
        const latitude = Number(primeiro?.lat);
        const longitude = Number(primeiro?.lon);
        if (primeiro && Number.isFinite(latitude) && Number.isFinite(longitude) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180) {
          return { ok: true, latitude, longitude };
        }
      }
      return { ok: false, erro: "Endereço não encontrado no mapa. Confira a rua e a cidade." };
    } catch {
      return { ok: false, erro: "Não foi possível consultar o mapa agora. Tente de novo em instantes." };
    }
  }

  private async respeitarIntervalo(): Promise<void> {
    const espera = this.ultima + INTERVALO_DO_MAPA_MS - this.agora();
    if (espera > 0) await this.dormir(espera);
    this.ultima = this.agora();
  }
}
