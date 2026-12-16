// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PessoasLista } from "@/features/pessoas/PessoasLista";
import type { CadastroDePessoa } from "@/features/pessoas/cadastro";
import type { AcaoDaGrid } from "@/shared/grid/DataGrid";

const abrir = vi.fn(async () => true);
const pedirBusca = vi.fn();
let acoes: ((linha: unknown, recarregar: () => void) => AcaoDaGrid[]) | undefined;

vi.mock("@/app/navegacao", () => ({ useNavegacao: () => ({ abrir, rota: "vendas/clientes" }) }));
vi.mock("@/shared/lib/buscaPedida", () => ({ pedirBusca: (...a: unknown[]) => pedirBusca(...a) }));
vi.mock("@/shared/ui/Confirmacao", () => ({ useConfirmar: () => vi.fn() }));
vi.mock("@/shared/ui/Toasts", () => ({ useNotificar: () => vi.fn() }));
vi.mock("@/app/TelaDeListagem", () => ({
  TelaDeListagem: (p: { acoes: typeof acoes }) => {
    acoes = p.acoes;
    return <p>lista</p>;
  },
}));

afterEach(cleanup);

const cadastro = { plural: "Clientes", singular: "cliente", novo: "Novo cliente", rastreavel: true, raiz: () => "vendas/clientes" } as unknown as CadastroDePessoa;
const maria = { id: "c1", nome: "Maria", ativo: true };

describe("rastrear lançamentos pela lista de clientes", () => {
  it("abre cada tela já buscando pelo cliente", async () => {
    render(<PessoasLista cadastro={cadastro} />);
    const filhos = acoes!(maria, () => {}).find((a) => a.id === "rastrear")!.filhos!;

    expect(filhos.map((f) => f.rotulo)).toEqual(["Rastrear vendas", "Rastrear encomendas", "Rastrear títulos"]);
    for (const filho of filhos) {
      render(<button onClick={filho.aoClicar}>{filho.rotulo}</button>);
      await userEvent.click(screen.getByRole("button", { name: filho.rotulo }));
    }

    expect(abrir.mock.calls).toEqual([["vendas/vendas"], ["encomendas/encomendas"], ["financeiro/contas-a-receber"]]);
    expect(pedirBusca.mock.calls).toEqual([["vendas", "Maria"], ["encomendas", "Maria"], ["contas-a-receber", "Maria"]]);
  });
});
