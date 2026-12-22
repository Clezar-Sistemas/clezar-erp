// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BarraDeModulos } from "@/app/BarraDeModulos";
import { SeletorDeEmpresa } from "@/app/SeletorDeEmpresa";
import { modulosVisiveis } from "@/app/modulos";
import { imagemDoPedido as logoDoPedido } from "@/shared/form/CampoDeImagem";

const empresa = (logoUrl: string | null) => ({ id: "e1", nome: "Sono Leve", logoUrl, cor: null });

describe("logo da empresa", () => {
  it("o Início da barra lateral é só a casinha, mesmo com logo", () => {
    render(<BarraDeModulos modulos={modulosVisiveis(false)} rota="inicio" aoEscolher={() => {}} expandida={false} />);
    const inicio = screen.getByRole("button", { name: "Início" });
    expect(inicio.querySelector("img")).toBeNull();
    expect(inicio.querySelector("svg")).not.toBeNull();
    expect(inicio.className.split(" ")).toContain("bg-primaria");
  });

  it("aparece redonda ao lado do nome da empresa no topo", () => {
    render(<SeletorDeEmpresa empresas={[empresa("http://x/imagens/e1/logo.png")]} ativaId="e1" aoTrocar={() => {}} />);
    const logo = document.querySelector("img")!;
    expect(logo).toHaveAttribute("src", "http://x/imagens/e1/logo.png");
    expect(logo.className).toContain("rounded-full");
    expect(screen.getByText("Sono Leve")).toBeInTheDocument();
  });

  it("sem logo, mostra só o nome", () => {
    render(<SeletorDeEmpresa empresas={[empresa(null)]} ativaId="e1" aoTrocar={() => {}} />);
    expect(document.querySelector("img")).toBeNull();
  });

  it("no cadastro: arquivo novo vai em base64, remover vai vazio e a que está não é reenviada", () => {
    expect(logoDoPedido("data:image/png;base64,iVBOR")).toBe("iVBOR");
    expect(logoDoPedido("")).toBe("");
    expect(logoDoPedido("http://x/imagens/e1/logo.png")).toBeNull();
  });
});
