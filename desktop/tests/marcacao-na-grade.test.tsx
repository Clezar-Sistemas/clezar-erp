// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DataGrid } from "@/shared/grid/DataGrid";

vi.mock("@/app/navegacao", () => ({ useNavegacao: () => ({ abrir: vi.fn() }), useAbaAtiva: () => true, useNavegacaoOpcional: () => null }));

const linhas = [
  { id: "1", nome: "Ana" },
  { id: "2", nome: "Bia" },
];

function Tela() {
  return (
    <DataGrid
      chave="teste"
      titulo="Teste"
      colunas={[{ id: "nome", titulo: "Nome", celula: (l: (typeof linhas)[number]) => l.nome }]}
      carregar={async () => ({ itens: linhas, total: 2 })}
      idDaLinha={(l) => l.id}
      selecao={{ rotulo: (l) => l.nome, acoes: [{ id: "x", rotulo: "Fazer", aoClicar: vi.fn() }] }}
    />
  );
}

describe("linhas marcadas", () => {
  it("a ação fica na barra, apagada até marcar, e digitar desmarca as linhas", async () => {
    render(<Tela />);
    const marcar = await screen.findByLabelText("Ana");
    const fazer = screen.getByRole("button", { name: "Fazer" });
    expect(fazer).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(marcar);
    expect(fazer).toHaveAttribute("aria-disabled", "false");
    expect(screen.getByRole("group", { name: "Linhas marcadas" })).toHaveTextContent("1 marcada");
    expect(screen.queryByText("1-2 de 2 itens")).toBeNull();

    await userEvent.type(screen.getByLabelText("Buscar"), "b");
    expect(screen.queryByText("1 marcada")).toBeNull();
    expect(screen.getByText("1-2 de 2 itens")).toBeInTheDocument();
    expect(fazer).toHaveAttribute("aria-disabled", "true");
  });
});
