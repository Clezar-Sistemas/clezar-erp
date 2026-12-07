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

describe("busca da grade com linhas marcadas", () => {
  it("recolhe para a lupa, reabre ao clicar e digitar desmarca as linhas", async () => {
    render(<Tela />);
    await userEvent.click(await screen.findByLabelText("Ana"));
    expect(screen.getByText("1 marcada")).toBeInTheDocument();

    const lupa = screen.getByRole("button", { name: "Abrir a busca" });
    await userEvent.click(lupa);
    expect(screen.getByLabelText("Buscar")).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Abrir a busca" })).toBeNull();
    // Reaberta, a marcação continua até a pessoa digitar.
    expect(screen.getByText("1 marcada")).toBeInTheDocument();

    await userEvent.keyboard("b");
    expect(screen.queryByText("1 marcada")).toBeNull();
  });
});
