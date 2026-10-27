import createClient from "openapi-fetch";
import type { paths } from "./schema";

/**
 * Cliente tipado da API. Os tipos vêm de ../docs/openapi/openapi.json (npm run gerar:api).
 * `obterToken` devolve o access token atual; a renovação via refresh token entra com o shell do app.
 */
export function criarClienteApi(baseUrl: string, obterToken: () => string | undefined) {
  const cliente = createClient<paths>({ baseUrl });

  cliente.use({
    onRequest({ request }) {
      const token = obterToken();
      if (token) {
        request.headers.set("Authorization", `Bearer ${token}`);
      }
      return request;
    },
  });

  return cliente;
}
