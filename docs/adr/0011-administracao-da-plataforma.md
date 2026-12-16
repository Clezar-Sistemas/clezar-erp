# 0011 — Administração da plataforma separada do sistema

**Status:** aceita

## Contexto
Até aqui o administrador global era um usuário comum com uma marca (`AdministradorGlobal`): entrava em empresas e usava o sistema como os demais. A administração vai crescer (empresas, usuários e, no futuro, integrações com terceiros), e quem administra a plataforma não deve mexer nos dados de uma empresa.

## Decisão
- O **administrador não usa o sistema em si**: só a Administração. Ele não tem empresa; a sessão dele nunca traz empresa ativa (nem o token, mesmo que alguém peça) e `POST /api/auth/empresa` o recusa.
- A política padrão (e `ComEmpresa`) **recusa quem é administrador**; a política `Administrador` só vale para `/api/administracao/*`. O isolamento por empresa (ADR 0002) não muda: o administrador sequer chega às tabelas de negócio.
- O desktop mostra ao administrador **apenas o módulo Administração** (sem Início, sem seletor de empresa); ao usuário comum, nunca a Administração. A sessão informa `administrador` para isso.
- Módulos da Administração: **Empresas** e **Usuários** (cadastro, edição, desativação), **Integrações** e **Jobs** (abaixo). Empresa e usuário não se excluem: desativam. Conta de administrador não recebe empresa nem pode ser desativada pela API (evita ficar sem acesso).
- A Administração é também o **hub de integrações com terceiros** e das **tarefas de manutenção**:
  - **Integrações** (`/api/administracao/integracoes`): o catálogo (`CatalogoDeIntegracoes`, no código) lista o que existe (hoje Cloudflare R2 e Mercado Livre, este só preparado: guarda credenciais, ainda sem conexão) e os campos de cada uma. A tela monta o formulário pelos campos, então **integração nova = uma entrada no catálogo**, sem tela nova; o código que fala com o terceiro entra atrás de interface (como ADR 0005 e 0008). Os valores ficam na tabela global `integracoes`; **segredos são cifrados** (Data Protection, chaves em `Dados:Pasta/chaves`) e **nunca voltam** para a tela (segredo em branco mantém o salvo). Ativar exige os campos obrigatórios.
  - **Cloudflare R2 por configuração:** com a integração ativa e completa, as imagens vão para o R2 dela; sem ela, vale o armazenamento do servidor (`Armazenamento:Provedor`, ADR 0008). Vale na hora, sem reiniciar.
  - **Jobs** (`/api/administracao/jobs`): tarefas que só o administrador dispara, com histórico (`execucoes_de_job`). Job novo = uma classe `IJobDeAdministracao`. O primeiro é **Consultar bancos**: busca a lista na BrasilAPI e a grava em `Dados:Pasta/bancos.json`.
- **A lista de bancos passa a vir desse JSON** (a tabela `bancos` foi removida; ADR 0010): sem o job ter rodado, vale a lista embutida na aplicação. O id do banco é derivado do código COMPE (fixo). A conta bancária guarda `banco_id` (sem chave estrangeira) e `banco_nome` (cópia do nome na hora de salvar). Resposta curta demais da API (menos de 100 bancos) não substitui a lista atual.
- O primeiro administrador continua vindo do bootstrap (`Bootstrap__Login`/`Senha`); não há tela para criar outro.

- **Exceção para o próprio usuário (2026-12-01):** em Configurações → Cadastro de empresa, o usuário comum vê e edita (nome, logo, cor) **só as empresas a que está vinculado**, por `/api/administracao/minha-empresa`. Não cria, não desativa nem mexe em vínculos. A tabela `empresas` é global (sem RLS): quem separa é o filtro por vínculo em `EmpresasAdminService`; empresa alheia responde 404.

## Consequências
- Testar o sistema exige um usuário comum (o administrador não serve mais): o seeder de desenvolvimento precisa de um usuário de cada tipo.
- A edição de empresa e de usuário usa concorrência otimista (`versao`); a situação muda por `desativar`/`reativar`.
- Em produção, `Dados__Pasta` aponta para um volume (`dados` no compose): perder as chaves faz os segredos das integrações virem "não preenchidos".
- A redefinição de senha temporária segue só pela API (`POST /api/administracao/usuarios/{id}/senha-temporaria`), sem tela ainda.
