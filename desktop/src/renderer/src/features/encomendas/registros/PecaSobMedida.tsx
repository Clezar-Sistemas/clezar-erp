import { useState, type FormEvent } from "react";
import { CampoMoeda } from "@/shared/inputs/CampoMoeda";
import { Button } from "@/shared/ui/button";
import { Campo } from "@/shared/ui/Campo";
import { Input } from "@/shared/ui/campos";
import { Dialogo } from "@/shared/ui/Dialogo";
import { IconeMais } from "@/shared/ui/icones";
import { pecaSobMedida, quantidadeDigitada, type LinhaDaEncomenda } from "./valores";

/** O botão e a janela para pedir o que não está no cadastro: descreve a peça, a quantidade e o preço combinado. */
export function PecaSobMedida({ aoAdicionar }: { aoAdicionar: (linha: LinhaDaEncomenda) => void }) {
  const [aberta, setAberta] = useState(false);
  const [descricao, setDescricao] = useState("");
  const [tamanho, setTamanho] = useState("");
  const [quantidade, setQuantidade] = useState("1");
  const [preco, setPreco] = useState(0);
  const pecas = quantidadeDigitada(quantidade);
  const valida = descricao.trim() !== "" && pecas > 0 && preco > 0;

  function fechar() {
    setAberta(false);
    setDescricao("");
    setTamanho("");
    setQuantidade("1");
    setPreco(0);
  }

  function adicionar(e: FormEvent) {
    e.preventDefault();
    // O envio sobe pela árvore do React até o formulário da tela, que registraria a encomenda.
    e.stopPropagation();
    if (!valida) return;
    aoAdicionar(pecaSobMedida({ descricao, tamanho, quantidade: pecas, preco }));
    fechar();
  }

  return (
    <>
      <Button type="button" variante="contorno" tamanho="pequeno" className="gap-1 self-start" onClick={() => setAberta(true)}>
        <IconeMais className="size-4" /> Peça fora do cadastro
      </Button>
      {aberta && (
        <Dialogo aberto aoFechar={fechar} titulo="Peça fora do cadastro">
          <form className="mt-4 flex flex-col gap-3" noValidate onSubmit={adicionar}>
            <Campo rotulo="Descrição">{(id) => <Input id={id} data-foco-inicial="" maxLength={200} value={descricao} onChange={(e) => setDescricao(e.target.value)} />}</Campo>
            <Campo rotulo="Tamanho (opcional)">{(id) => <Input id={id} maxLength={40} value={tamanho} onChange={(e) => setTamanho(e.target.value)} />}</Campo>
            <Campo rotulo="Quantidade">{(id) => <Input id={id} inputMode="numeric" autoComplete="off" value={quantidade} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setQuantidade(e.target.value.replace(/\D/g, "").slice(0, 5))} />}</Campo>
            <Campo rotulo="Preço por peça">{(id) => <CampoMoeda id={id} valor={preco} aoMudar={setPreco} />}</Campo>
            <Button type="submit" className="self-end" disabled={!valida}>
              Adicionar à encomenda
            </Button>
          </form>
        </Dialogo>
      )}
    </>
  );
}
