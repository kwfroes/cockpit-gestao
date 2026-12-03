# Cockpit Gestão

Portal modular de apoio às atividades de cadastro de fornecedores, gestão operacional e capacitação, com foco no CAF Digital. Mantido por Kevin Fróes.

> Documentação inicial baseada no snapshot de 02/12/2026. Descreve a arquitetura existente; propostas de reorganização estão identificadas separadamente. Rodada 3 da versão 2.0.0: login, tema único, responsividade e cache. Homologação com backend real pendente.

## Arquitetura

Aplicação web estática em HTML, CSS e JavaScript, organizada como um portal que autentica usuários e carrega módulos independentes em iframes de mesma origem. Utiliza Supabase para autenticação, dados e funções remotas. Não há processo de build obrigatório identificado para o portal; o package.json declara a dependência xlsx.

```mermaid
flowchart TD
    U[Usuário] --> P[index.html]
    P --> M[main.js]
    M --> A[assets/auth.js]
    A --> S[Supabase]
    M --> F[Aplicativos em iframes]
    F --> A
    F --> D[assets/storage.js]
    D --> W[Worker de armazenamento]
    P --> B[Sr. Cockpit]
    B --> S
```

## Estrutura atual

| Caminho | Responsabilidade |
|---|---|
| index.html | Login, CAPTCHA, solicitação de cadastro, recuperação e troca obrigatória de senha |
| cockpit.html | Portal autenticado, menu, abas, modais, notificações e assistente |
| assets/login.js | Controlador da tela de login |
| assets/session.js | Leitura de sessão e perfil, dados auxiliares e redirecionamentos |
| assets/css/login.css | Estilos exclusivos do login |
| main.js | Sessão, perfis, permissões, rotas, iframes, tema, notificações, configurações e perfil |
| assets/css/theme.css | Tema compartilhado, cópia integral do CSS original |
| assets/css/cockpit.css | Regras anteriormente inline no HTML, extraídas sem alterações |
| theme.css | Encaminhamento de compatibilidade via @import; não duplica regras |
| assets/auth.js | Inicialização do cliente Supabase e reaproveitamento da instância do pai nos iframes |
| assets/dialogs.js | Diálogos compartilhados |
| assets/storage.js | Cliente de armazenamento de arquivos, independente da janela ChatStorage |
| assets/chatbot.js | Lógica do assistente Sr. Cockpit |
| assets/img/ | Imagens do assistente e da capacitação |
| assets/json/ | Dados compartilhados, incluindo hierarquia SRL |
| icons/ | Ícones, logotipo e manifesto do portal |
| apps/ | Aplicativos independentes |
| p/index.html | Visualizador de apresentações por slug, com modo de prévia |
| package.json e package-lock.json | Dependências npm e versões resolvidas |

## Catálogo de aplicativos

| Rota | Diretório em apps/ | Finalidade |
|---|---|---|
| #home | home | Página inicial e atalhos |
| #dashboard | dashboard | Indicadores e análise operacional |
| #gerador | gerador | Geração de mensagens CAF |
| #contratos | contratos | Acompanhamento de contratos |
| #conversor | conversor | Conversão e tratamento de dados |
| #pdf | pdf | Central PDF: organização e edição de documentos |
| #legislacao | legislacao | Consulta de atos normativos |
| #demandas | demandas | Gestão de demandas |
| #qualificacao | qualificacao | Qualificação técnica, CNAE e análises |
| #regmap | regmap | Regularidade por localidade |
| #usuarios | usuarios | Gestão de usuários |
| #vistoria | vistoria | Vistorias físicas |
| #quiz | quiz | Quiz interativo |
| #chatstorage | chatstorage | Drive e chat |
| #capacitacao | capacitacao | Academia CGCF, aulas, exercícios e certificados |
| #apresentacoes | apresentacoes | Gestão de páginas de apresentação |
| #painel | painel-admin | Painel administrativo |

Documentação específica: [Central PDF](apps/pdf/README.md) e [Qualificação Técnica](apps/qualificacao/README.md). Os demais módulos devem ganhar READMEs próprios gradualmente.

## Autenticação, autorização e navegação

O index.html é a página independente de login. assets/login.js autentica e encaminha para cockpit.html, preservando o hash. O main.js inicia checkSession() com assets/session.js, recupera sessão Supabase, consulta profiles e popula dados auxiliares em sessionStorage. O portal bloqueia a interface até validar a sessão. Login com senha usa signInWithPassword. O fluxo verifica status, papel, allowed_apps e necessidade de troca de senha. A navegação usa hashes (por exemplo, #qualificacao), mantém referências aos iframes abertos e envia mensagens para integração entre módulos.

A autenticação central é compartilhada: assets/auth.js reutiliza window.parent.supabaseClient quando disponível. Preservar essa relação, a mesma origem, identificadores DOM utilizados pelos scripts e ordem de carregamento.

O marcador cockpit_auth_token e permissões em sessionStorage são controles de interface, não uma fronteira de segurança. A autorização real precisa ser aplicada nas políticas RLS, funções remotas e serviço de arquivos. Não é possível confirmar essas políticas pelo snapshot do front-end. Nunca inserir chaves de serviço ou segredos em arquivos públicos. Não registrar senhas nem tokens.

### Contratos de integração

- THEME_CHANGE: tema enviado aos iframes.
- PDF_OPEN_FILE: abertura de arquivo na Central PDF; há sincronização de prontidão do iframe.
- STORAGE_CHANGED: atualização da visualização de arquivos do ChatStorage.
- REGISTRAR_LOG: solicitação de registro de evento.
- UPDATE_NOTIFICATIONS: solicitação de atualização de notificações.
- Aplicativos que alteram window.parent.location.hash dependem da navegação do host.

Ao modificar mensagens, conferir remetente, origem, tipo, payload e autorização, além de testar ambos os participantes. Manter a origem explícita em postMessage.

## Serviços e dependências externas

Inventário do código fonte, não auditoria de disponibilidade ou configuração do servidor.

| Integração | Uso observado |
|---|---|
| Supabase Auth, Database, Storage e Edge Functions | Sessão, perfis, permissões, registros, avatares, dados operacionais |
| api_registrar_evento (RPC) | Registro de eventos |
| gerenciar-usuarios (Edge Function) | Operações de usuários |
| cockpit-ai (Edge Function) | Assistente Sr. Cockpit |
| Cloudflare Worker de armazenamento | Drive, upload e download via cliente compartilhado |
| Worker de arquivos públicos | Apresentações |
| Open-Meteo | Meteorologia no portal |
| UI Avatars | Avatares |
| BrasilAPI, Minha Receita e IBGE | Consultas em Qualificação Técnica/Vistoria |
| Receita Federal | Referências e consultas relacionadas a CNPJ |
| api-cockpit-python.onrender.com | Serviço auxiliar do Conversor |
| Google Generative Language API | Referência no código do Dashboard; revisar proteção de credenciais |
| QR Server | QR codes no Dashboard |
| CDNs (jsDelivr, cdnjs, Tailwind, SheetJS, esm.sh, Google Fonts) | Bibliotecas e fontes |

Bibliotecas do portal: Tailwind via CDN, Supabase JS v2, Cropper.js 1.5.13, Marked e DOMPurify. Cada app pode incluir outras bibliotecas; registrar versões em seu README. Fixar dependências CDN em versões verificadas sempre que viável.

Tabelas citadas pelo portal e clientes compartilhados incluem profiles, sistema_logs, pedidos_acesso, demandas_logs, contratos, demandas, sugestoes_cnae_familia e storage_arquivos; bucket avatars. O esquema, políticas, funções e infraestrutura de backend não estão documentados integralmente neste ZIP.

## Desenvolvimento local

1. Clonar ou extrair o repositório.
2. Na raiz, iniciar servidor HTTP local: `python3 -m http.server 8000`.
3. Abrir http://localhost:8000/ no navegador. Evitar file:// devido a módulos, fetch e iframes.
4. Usar conta de teste e ambiente autorizado. O código possui referências ao backend remoto: executar localmente não significa estar isolado da produção.
5. Se for necessário instalar a dependência npm, usar `npm ci`. Isso não substitui dependências carregadas por CDN.
6. Não alterar JSONs de negócio ou executar migrações para mudanças puramente visuais.

## Padrão de responsividade do Cockpit

Objetivo: experiência de aplicativo no celular sem regressão no desktop validado.

- Reaproveitar a mesma lógica de negócio e o mesmo DOM funcional; evitar duplicar formulários ou controles com IDs iguais.
- Aplicar ajustes mobile por media queries específicas do componente. O portal já possui regras em 639,98 px e 350 px; módulos podem usar limites próprios conforme conteúdo.
- Testar 320, 360, 390, 414 e 768 px, orientação horizontal, além de desktop em 1024, 1366 e 1920 px.
- Evitar rolagem horizontal da tela. Tabelas extensas podem ter contêiner de rolagem próprio ou apresentação em cartões quando adequado.
- Em layouts flex/grid com rolagem interna, definir min-height: 0, min-width: 0 e overflow-y: auto na região correta. Evitar que cabeçalhos fixos cubram textos e ações.
- Usar altura dinâmica do viewport (100dvh com fallback), áreas seguras e espaço para teclado virtual quando necessário.
- Manter ações proporcionais, com área de toque preferencial de 44 px, rótulos claros, foco visível e botões de fechamento acessíveis.
- Preservar tema claro/escuro, contraste, estados de carregamento, vazios, erros e animação reduzida.
- Menus, notificações, modais e Sr. Cockpit não devem extrapolar a largura disponível ou encobrir ações essenciais.
- Utilizar diálogos do Cockpit em vez de alert(), confirm() e prompt() nativos para novas interfaces.
- Validar aplicativos dentro do iframe, não apenas abertos isoladamente; o viewport do módulo pode diferir do da janela principal.
- Referências práticas: READMEs da Central PDF e da Qualificação Técnica.

## Versionamento, cache e publicação

Publicação estática pelo repositório GitHub. Verificar o caminho base usado pelo GitHub Pages; preferir referências relativas para recursos internos.

Adotar SemVer por portal e por aplicativo, sem assumir que todos compartilham a mesma versão. O ciclo de reorganização adota a versão 2.0.0; as etapas 1 e 2 não representam a release final. Usar a primeira release estrutural como marco de versionamento, com tag Git e changelog. Atualizar referências CSS/JS com versão quando necessário e evitar substituir arquivos mais recentes por snapshots antigos.

O service worker da Home usa network-first para seus arquivos estáticos e limpa somente seus caches conhecidos. O manifesto raiz usa caminhos relativos para GitHub Pages. Não presumir suporte offline integral.

## Reorganização (rodada 3 implementada; homologação pendente)

```text
index.html                # Login
cockpit.html              # Portal autenticado
main.js                   # Lógica do portal, inicialmente preservada
theme.css                 # Compatibilidade de caminhos antigos durante transição
assets/
  auth.js
  dialogs.js
  storage.js
  chatbot.js
  css/
    theme.css             # Tema compartilhado
    login.css            # Regras exclusivas do login
    cockpit.css          # Estrutura e componentes do portal
    mobile.css           # Regras responsivas do portal
  img/
  json/
apps/                     # CSS e JS exclusivos permanecem nos respectivos módulos
icons/
p/
README.md
```

1. Criar branch de refatoração e registrar referências visuais desktop/mobile.
2. Extrair CSS inline do index.html sem alterar ordem/cascata, conferir URLs relativas. Manter theme.css antigo como encaminhamento ou migrar todas as referências de forma atômica.
3. Separar login e portal somente após extrair o fluxo comum de sessão e perfil. Não copiar simplesmente o HTML: main.js depende de IDs de ambas as telas.
4. No login, encaminhar sessão válida ao portal; no portal, verificar sessão e permissões antes de carregar iframes. Preservar rotas antigas com hash, troca obrigatória de senha e logout.
5. Manter assets/auth.js e demais caminhos compartilhados até que todos os consumidores estejam mapeados. Não reorganizar CSS interno de cada aplicativo nesta fase.
6. Homologar e publicar de forma atômica, atualizar documentação/versão e manter rollback para o commit anterior.

## Checklist de homologação

- Login válido, inválido, captcha, usuário inativo, troca obrigatória de senha, expiração da sessão, atualização de página e logout.
- Acesso direto ao portal e às rotas antigas; permissões de administrador e usuário comum.
- Todas as 17 rotas, troca e fechamento de abas, tema e notificações.
- Perfil, edição de avatar, diálogos e Sr. Cockpit.
- Drive e Central PDF: abertura por arquivo, upload, download e atualização de disponibilidade.
- Apresentações públicas e prévias, Home e instalação PWA quando aplicável.
- Verificar console, erros HTTP, recursos de CDN e caminhos relativos.
- Comparar desktop com baseline; testar mobile real, teclado aberto, rolagem, áreas seguras e toque.
- Confirmar políticas de backend em ambiente autorizado; não testar destrutivamente em produção.

## Manutenção

Em cada alteração, registrar data, versão, arquivos afetados, mudança funcional/visual, dependências, testes realizados e procedimento de rollback. Manter o README raiz como mapa do ecossistema e detalhes de negócio nos módulos. Não documentar credenciais nem informações pessoais desnecessárias.

Licença e regras de distribuição: não há licença identificada no snapshot; confirmar com o mantenedor antes de redistribuir.


## Login — rodada 3

- Olhinho acessível alterna o tipo do campo de senha.
- Manter conectado marcado por padrão: Supabase usa localStorage; ao desmarcar, usa sessionStorage na aba (navegadores podem restaurar sessões de abas). Não grava a senha. Aplicativos em iframe reutilizam o cliente do portal.
- Sem chave do Turnstile, o CAPTCHA artesanal aparece após três falhas nesta aba. É somente uma barreira de interface, não defesa contra bots. Não habilitar a proteção Supabase sem configurar o widget.
- Com chave do Turnstile, o login envia options.captchaToken. O CAPTCHA artesanal fica desativado. Em falhas de widget, não tenta login sem token.
- Tema único em assets/css/theme.css; Home e Legislação apontam para ele. theme.css da raiz é apenas @import para HTML antigo em cache.

### Ativar Turnstile (configuração externa pendente)

1. Criar widget Managed no Cloudflare Turnstile com os hostnames reais do portal. Para testes, usar ambiente separado.
2. Inserir somente a **site key pública** em assets/login-config.js, propriedade turnstileSiteKey.
3. Em Supabase Auth, ativar CAPTCHA selecionando Turnstile e inserir a **secret key** no painel, nunca no GitHub.
4. Coordenar as duas configurações em ambiente de teste primeiro, verificar todos os fluxos Supabase Auth (incluindo recuperação e eventual geração de senhas pela função remota), depois publicar. A função gerenciar-usuarios não foi alterada.
5. Testar autenticação com token válido/expirado, falha de rede, troca obrigatória, logout e usuários inativos. Para rollback, desativar a configuração CAPTCHA do Supabase em conjunto com a reversão do front-end.

Referências: https://supabase.com/docs/guides/auth/auth-captcha e https://developers.cloudflare.com/turnstile/

### Homologação rodada 3

Testar a sessão com a opção marcada e desmarcada, recarregamento e fechamento/reabertura da aba, alternância da senha, três falhas e recuperação. Verificar 320–768 px, notificações, menu, abas, modais e Sr. Cockpit, além do desktop. Nenhuma migração de banco ou alteração dos JSONs.
