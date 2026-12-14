import { expect, it } from "vitest";
import { instaladorPublicado } from "../src/main/versao";

it("aponta para o instalador de nome fixo do último Release", () => {
  const base = "https://github.com/Clezar-Sistemas/clezar-erp/releases/latest/download";
  expect(instaladorPublicado("darwin")).toBe(`${base}/ClezarERP.dmg`);
  expect(instaladorPublicado("win32")).toBe(`${base}/ClezarERP-Setup.exe`);
  expect(instaladorPublicado("linux")).toBe("");
});
