// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { AvisoDeAtualizacao } from "@/app/AvisoDeAtualizacao";
import type { EstadoAtualizacao } from "@comum/tipos";

afterEach(cleanup);

const instalar = vi.fn(async () => undefined);
const baixarNovaVersao = vi.fn(async () => undefined);

function montar(recolhido = false) {
  let mudar: (estado: EstadoAtualizacao) => void = () => undefined;
  Object.assign(window, {
    clezar: {
      servidor: { baixarNovaVersao },
      atualizacao: {
        estado: () => Promise.resolve({ status: "nenhuma" }),
        aoMudar: (ouvinte: typeof mudar) => {
          mudar = ouvinte;
          return () => undefined;
        },
        instalar,
      },
    },
  });
  render(<AvisoDeAtualizacao recolhido={recolhido} />);
  return (estado: EstadoAtualizacao) => act(() => mudar(estado));
}

test("acompanha o download e oferece reiniciar, sem mostrar a versão", async () => {
  const mudar = montar();
  await act(async () => {});
  expect(screen.queryByRole("status")).toBeNull();

  mudar({ status: "baixando", versao: "0.1.2", progresso: 30 });
  expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("30");
  expect(screen.queryByText(/0\.1\.2/)).toBeNull();

  mudar({ status: "pronta", versao: "0.1.2" });
  fireEvent.click(screen.getByRole("button", { name: "Reiniciar e atualizar" }));
  expect(instalar).toHaveBeenCalledOnce();

  mudar({ status: "falhou", versao: "0.1.2" });
  expect(screen.queryByRole("status")).toBeNull();
});

test("na barra recolhida vira um ícone que faz a mesma coisa", async () => {
  const mudar = montar(true);
  await act(async () => {});

  mudar({ status: "manual", versao: "0.1.2" });
  fireEvent.click(screen.getByRole("button", { name: "Baixar atualização" }));

  expect(baixarNovaVersao).toHaveBeenCalledOnce();
});
