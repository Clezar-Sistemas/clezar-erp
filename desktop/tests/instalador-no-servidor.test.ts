import { expect, it } from "vitest";
import { instaladorNoServidor } from "../src/main/versao";

it("aponta para o instalador de nome fixo que o servidor publica", () => {
  expect(instaladorNoServidor("https://erp.exemplo", "darwin")).toBe("https://erp.exemplo/updates/ClezarERP.dmg");
  expect(instaladorNoServidor("https://erp.exemplo", "win32")).toBe("https://erp.exemplo/updates/ClezarERP-Setup.exe");
  expect(instaladorNoServidor("https://erp.exemplo", "linux")).toBe("");
});
