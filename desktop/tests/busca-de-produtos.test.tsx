// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { BuscaDeProdutos } from "@/shared/pdv/BuscaDeProdutos";
import type { ProdutoParaPdv } from "@/shared/pdv/tipos";

const produto = (referencia: string, nome: string): ProdutoParaPdv => ({ produtoId: referencia, referencia, nome, imagemUrl: null, precoVarejo: 10, precoAtacado: 8, tamanhos: [{ skuId: `${referencia}-P`, tamanho: "P", saldo: 5 }] });

describe("busca de produtos", () => {
  it("um espaço lista os produtos (a busca é a sem texto) e as setas escolhem com Enter", async () => {
    const buscar = vi.fn().mockResolvedValue([produto("R1", "Pijama"), produto("R2", "Baby doll")]);
    render(<BuscaDeProdutos tipoDePreco="Varejo" buscar={buscar} aoAdicionar={vi.fn()} />);

    await userEvent.type(screen.getByLabelText("Buscar produto"), " ");
    expect(await screen.findByRole("button", { name: /^R1 · Pijama/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^R2 · Baby doll/ })).toBeInTheDocument();

    await userEvent.keyboard("{ArrowDown}{Enter}");
    await waitFor(() => expect(screen.getByLabelText("Buscar produto")).toHaveValue("R2 · Baby doll"));
  });
});
