// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BarraDeModulos } from "@/app/BarraDeModulos";
import { modulosVisiveis } from "@/app/modulos";
import { logoDoPedido } from "@/features/administracao/empresas/EmpresasRotas";

const barra = (logoDaEmpresa?: string | null) =>
  render(<BarraDeModulos modulos={modulosVisiveis(false)} rota="inicio" aoEscolher={() => {}} expandida={false} logoDaEmpresa={logoDaEmpresa} />);

describe("logo da empresa", () => {
  it("fica no Início da barra lateral", () => {
    barra("http://x/imagens/e1/logo.png");
    expect(screen.getByRole("button", { name: "Início" }).querySelector("img")).toHaveAttribute("src", "http://x/imagens/e1/logo.png");
  });

  it("com logo, o Início marcado não ganha a cor do módulo", () => {
    barra("http://x/imagens/e1/logo.png");
    const classes = screen.getByRole("button", { name: "Início" }).className.split(" ");
    expect(classes).toContain("bg-realce");
    expect(classes).not.toContain("bg-primaria");
  });

  it("sem logo, o Início continua com a casa", () => {
    barra(null);
    const inicio = screen.getByRole("button", { name: "Início" });
    expect(inicio.querySelector("img")).toBeNull();
    expect(inicio.querySelector("svg")).not.toBeNull();
  });

  it("no cadastro: arquivo novo vai em base64, remover vai vazio e a que está não é reenviada", () => {
    expect(logoDoPedido("data:image/png;base64,iVBOR")).toBe("iVBOR");
    expect(logoDoPedido("")).toBe("");
    expect(logoDoPedido("http://x/imagens/e1/logo.png")).toBeNull();
  });
});
