/** Marca a página enquanto a janela não está em uso, para o CSS pausar as animações (styles/mascote.css). */
export function pausarEmSegundoPlano(janela: Window = window): () => void {
  const marcar = (emSegundoPlano: boolean) => janela.document.documentElement.toggleAttribute("data-em-segundo-plano", emSegundoPlano);
  const sair = () => marcar(true);
  const voltar = () => marcar(false);
  janela.addEventListener("blur", sair);
  janela.addEventListener("focus", voltar);
  return () => {
    janela.removeEventListener("blur", sair);
    janela.removeEventListener("focus", voltar);
  };
}
