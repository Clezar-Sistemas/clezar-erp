// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { AvisoDeAtualizacao } from "@/app/AvisoDeAtualizacao";
import type { EstadoAtualizacao } from "@comum/tipos";

afterEach(cleanup);

test("o aviso fecha e volta quando a situação muda", async () => {
  let mudar: (estado: EstadoAtualizacao) => void = () => undefined;
  Object.assign(window, {
    clezar: {
      atualizacao: {
        estado: () => Promise.resolve({ status: "baixando", versao: "0.1.2" }),
        aoMudar: (ouvinte: typeof mudar) => {
          mudar = ouvinte;
          return () => undefined;
        },
      },
    },
  });
  render(<AvisoDeAtualizacao />);

  fireEvent.click(await screen.findByRole("button", { name: "Fechar aviso" }));
  expect(screen.queryByRole("status")).toBeNull();

  act(() => mudar({ status: "pronta", versao: "0.1.2" }));
  expect(screen.getByRole("button", { name: "Reiniciar e atualizar" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Fechar aviso" })).toBeNull();
});
