import { useEffect, useState, type ReactNode } from "react";
import { ehMac } from "@/app/atalhos";
import { ToggleTema } from "@/app/ToggleTema";
import { useAtualizacao } from "@/app/useAtualizacao";
import { AbrindoOSistema } from "@/features/hub/Telas";
import { BarraDeProgresso } from "@/shared/ui/BarraDeProgresso";
import { Button } from "@/shared/ui/button";
import { CartaoDeEntrada } from "@/shared/ui/CartaoDeEntrada";
import { Cenario } from "@/shared/ui/Cenario";
import { Marca } from "@/shared/ui/Mascote";
import type { SituacaoDaVersao } from "@comum/tipos";

/** Quanto se espera o servidor antes de dizer que não há conexão: menos que isso é só o app abrindo. */
export const ESPERA_ANTES_DE_AVISAR_MS = 2_500;

/** O app não fala com o servidor (rede fora, servidor reiniciando): espera sozinho e segue quando ele responder. */
export function SemConexao() {
  const [demorou, setDemorou] = useState(false);
  useEffect(() => {
    const espera = setTimeout(() => setDemorou(true), ESPERA_ANTES_DE_AVISAR_MS);
    return () => clearTimeout(espera);
  }, []);

  if (!demorou) return <AbrindoOSistema />;
  return (
    <Manutencao titulo="Sem conexão">
      <p className="text-suave">Não conseguimos falar com o sistema. Confira a internet deste computador.</p>
      <p role="status" className="flex items-center gap-2 text-suave">
        <span aria-hidden="true" className="size-4 animate-spin [animation-timing-function:steps(8)] rounded-full border-2 border-borda border-t-primaria" />
        Tentando de novo…
      </p>
    </Manutencao>
  );
}

/** O servidor não aceita mais esta versão: nada do sistema abre até atualizar. */
export function AtualizacaoObrigatoria({ situacao }: { situacao: SituacaoDaVersao }) {
  const estado = useAtualizacao();
  const baixar = () => void window.clezar.servidor.baixarNovaVersao();
  const verificar = () => void window.clezar.atualizacao.verificar();

  // Quem chega aqui não pode esperar a verificação periódica.
  useEffect(verificar, []);

  if (estado.status === "baixando") {
    return (
      <Manutencao titulo="Atualização necessária">
        <p className="text-suave">Estamos baixando a versão nova. Não precisa fazer nada.</p>
        <BarraDeProgresso valor={estado.progresso} rotulo="Download da atualização" />
        <p role="status">{estado.progresso}%</p>
      </Manutencao>
    );
  }

  if (estado.status === "pronta") {
    return (
      <Manutencao titulo="Tudo pronto">
        <p className="text-suave">Reinicie para concluir a atualização.{ehMac() ? "" : " O Windows pode pedir a senha de administrador."}</p>
        <Button className="h-11" onClick={() => void window.clezar.atualizacao.instalar()}>
          Reiniciar e atualizar
        </Button>
      </Manutencao>
    );
  }

  if (estado.status === "falhou") {
    return (
      <Manutencao titulo="Não deu para atualizar">
        <p className="text-suave">Tente de novo. Se continuar, fale com o administrador.</p>
        <Button className="h-11" onClick={verificar}>
          Tentar de novo
        </Button>
        {situacao.link && (
          <Button variante="fantasma" onClick={baixar}>
            Baixar o instalador
          </Button>
        )}
      </Manutencao>
    );
  }

  return (
    <Manutencao titulo="Atualização necessária">
      <p className="text-suave">Baixe e instale a versão nova para continuar.</p>
      {situacao.link ? (
        <>
          <ol className="list-decimal pl-5 text-suave">
            <li>Baixe o instalador.</li>
            <li>Feche o ClezarERP.</li>
            <li>{ehMac() ? "Abra o arquivo e arraste o ClezarERP para Aplicativos." : "Abra o arquivo e siga os passos."}</li>
          </ol>
          <Button className="h-11" onClick={baixar}>
            Baixar a versão nova
          </Button>
        </>
      ) : (
        <p className="font-medium">Peça o novo instalador ao administrador.</p>
      )}
    </Manutencao>
  );
}

/** O cartão das telas de entrada com a coruja em manutenção: sem campos, só o que está acontecendo e o que fazer. */
function Manutencao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <main className="relative isolate flex h-full items-center justify-center p-6">
      <Cenario />
      <div className="arrastavel absolute inset-x-0 top-0 h-14" aria-hidden="true" />
      <ToggleTema className="canto-da-janela absolute top-4" />
      <CartaoDeEntrada manutencao>
        <div className="flex flex-col gap-3">
          <Marca className="text-xl" />
          <h1 className="text-2xl font-semibold">{titulo}</h1>
          {children}
        </div>
      </CartaoDeEntrada>
    </main>
  );
}
