# 0008 — Armazenamento de imagens

**Status:** aceita

## Decisão
Fotos de produto ficam no **Cloudflare R2**, não no mini PC (pouco armazenamento). O banco guarda só a chave do objeto.

- Acesso por `IArmazenamentoDeImagens`, como o fiscal no ADR 0005; o R2 pode ser trocado sem reescrever o resto.
- **Provedor pelo ambiente** (revisto em 2026-12-13): no desenvolvimento, só a pasta local, servida em `/imagens`, mesmo com o R2 cadastrado. Fora dele, só o R2; sem ele a API sobe (para ser possível cadastrá-lo), mas recusa o envio de imagem com uma mensagem ao usuário. Nada é gravado no disco do servidor.
- **Bucket de leitura pública**: a tela mostra a foto direto pelo endereço público, sem passar pela API. O nome do arquivo é um GUID, impossível de adivinhar. Se um dia a foto precisar de privacidade, a interface permite trocar por links assinados sem mexer no banco.
- O banco guarda **só a chave** (`empresa_id/arquivo.jpg`), nunca o endereço completo: assim trocar o domínio do R2, ou migrar de dev para produção, não obriga a reescrever linhas. A API devolve a `url` pronta no DTO; o desktop não precisa saber qual provedor está ativo.
- Envio em JSON (`dadosBase64`), já reduzido pelo desktop; o servidor confere o tipo pelos primeiros bytes (JPEG, PNG ou WebP), aceita até 3 MB e grava com cache longo (`immutable`: o arquivo nunca muda).
- A CSP do desktop libera `https:` e `blob:` só em `img-src` (as prévias das fotos escolhidas), nunca para script nem conexão.
- **Pasta no bucket**: o que vier no endereço da API depois do domínio (`.../r2.cloudflarestorage.com/pasta`) é a pasta onde as imagens ficam, e entra no endereço público. Sem nada, ficam na raiz. Trocar a pasta não move as imagens já enviadas.
- **Endereço direto**: se a chave guardada já é um endereço `http(s)://...` (ex.: `https://picsum.photos/seed/R1001-0/800/1000`), ela vale como está: `UrlDe` a devolve sem mudar, e não há arquivo para ler nem apagar. Serve para testar e homologar; os dados de exemplo (`infra/db/exemplo.sql`) usam isso nas fotos dos produtos.
- Chave com prefixo `empresa_id/`, mantendo o isolamento entre empresas.
- Credenciais do R2 só por configuração/segredo, nunca no repositório. Também podem ser cadastradas na Administração (integração Cloudflare R2, ADR 0011), cifradas no banco; fora do desenvolvimento, a integração ativa tem prioridade sobre `Armazenamento:Provedor`.
- Cada Produto tem **uma foto principal e até 9 extras (10 no total)**.
- Cada Empresa pode ter **uma logo** (PNG, JPEG ou WebP, até 512 KB), enviada pela Administração no próprio pedido de cadastro. Chave `empresa_id/logo-….`; o endereço vai na sessão (`EmpresaResumo.LogoUrl`) e aparece no Início da barra lateral. Troca de logo vale para o usuário na próxima renovação da sessão. A empresa também guarda uma cor (`#rrggbb`, opcional), que vai pelo mesmo caminho.
- **Foto de pessoa**: o **usuário** (a própria, em "Minha conta") e o **cliente** podem ter uma foto (JPEG, PNG ou WebP, até 1 MB; o desktop a reduz a 512 px). Chave `empresa_id/foto-….` no cliente e `usuarios/{id}/foto-….` no usuário, que não é de empresa nenhuma. A do cliente vai no próprio pedido do cadastro, como a logo; a do usuário tem rota própria (`/api/conta/foto`) e chega na sessão.
- O desktop redimensiona e comprime a foto antes do envio (máx. ~1600 px), para reduzir custo e tempo de upload.

## Consequências
- Ver foto exige internet, ao contrário do resto do sistema, que roda pela rede privada. Aceitável para 2–3 usuários por empresa.
- Custo: ~US$ 0,015/GB-mês, 10 GB grátis, sem cobrança por saída de dados.
