import { describe, expect, it } from "vitest";
import { lerAlteracoes } from "@/features/auditoria/alteracoes";

describe("lerAlteracoes", () => {
  it("criado traz só o valor novo", () => {
    expect(lerAlteracoes('{"Nome":"Ana","Ativo":true}', "Criado")).toEqual([
      { campo: "Nome", depois: "Ana" },
      { campo: "Ativo", depois: "true" },
    ]);
  });

  it("excluído traz só o valor final como 'antes'", () => {
    expect(lerAlteracoes('{"Nome":"Ana"}', "Excluido")).toEqual([{ campo: "Nome", antes: "Ana" }]);
  });

  it("alterado traz antes e depois, com nulo como traço", () => {
    expect(lerAlteracoes('{"Nome":{"antes":"Ana","depois":"Bia"},"Telefone":{"antes":null,"depois":"4199"}}', "Alterado")).toEqual([
      { campo: "Nome", antes: "Ana", depois: "Bia" },
      { campo: "Telefone", antes: "—", depois: "4199" },
    ]);
  });

  it("JSON inválido ou fora do formato vira nulo (a tela mostra o texto cru)", () => {
    expect(lerAlteracoes("não é json", "Criado")).toBeNull();
    expect(lerAlteracoes("[1,2]", "Criado")).toBeNull();
  });
});
