import createClient from "openapi-fetch";
import type { paths } from "@shared/api/schema";
import type { ClezarBridge } from "@shared/tipos";

const SEM_CORPO = new Set([101, 204, 205, 304]);

/**
 * Cliente tipado da API (tipos gerados do contrato OpenAPI). O renderer não faz rede: cada requisição
 * atravessa a ponte e o processo principal anexa o token e fala com o servidor configurado.
 */
export function criarClienteApi(ponte: ClezarBridge["api"]) {
  return createClient<paths>({
    baseUrl: "http://clezar.invalid",
    fetch: async (requisicao: Request) => {
      const url = new URL(requisicao.url);
      const resposta = await ponte.requisitar({
        metodo: requisicao.method,
        caminho: `${url.pathname}${url.search}`,
        cabecalhos: Object.fromEntries(requisicao.headers.entries()),
        corpo: ["GET", "HEAD"].includes(requisicao.method) ? undefined : await requisicao.text(),
      });
      return new Response(SEM_CORPO.has(resposta.status) ? null : resposta.corpo, {
        status: resposta.status,
        headers: resposta.cabecalhos,
      });
    },
  });
}
