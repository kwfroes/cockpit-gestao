# Gerenciamento de Usuários — Cockpit Gestão

**Versão 1.0.3** — organização e responsividade inicial documentada.

## Finalidade

Módulo administrativo para gerenciar contas, acessos aos aplicativos, solicitações de cadastro e consultar registros de auditoria do Cockpit. É carregado no portal principal; não constitui um serviço de autenticação independente.

## Funcionalidades

- Listas de usuários ativos e inativos.
- Cadastro e edição de perfis, nível de acesso, lotação, aplicativos autorizados e vínculos com painéis.
- Foto de perfil opcional com recorte e otimização.
- Ativação e inativação de contas, redefinição administrativa de senha e tratamento de solicitações pendentes.
- Gerenciamento de cotas de armazenamento e limpeza de arquivos de contas inativas mediante confirmação.
- Indicadores de uso do armazenamento.
- Consulta da trilha de auditoria, com filtros por texto, aplicativo e período.
- Tema claro/escuro sincronizado com o Cockpit.

## Estrutura

```text
apps/usuarios/
├── index.html
├── README.md
├── css/
│   └── mobile.css
└── js/
    └── main.js
```

O HTML define as telas, os formulários e os modais. O JavaScript controla renderização, eventos, consultas, chamadas a serviços e feedback. Estilos mobile são carregados separadamente. O módulo utiliza o cliente compartilhado de autenticação do portal e um arquivo compartilhado de hierarquia organizacional.

## Componentes e APIs

| Componente | Finalidade |
|---|---|
| HTML, CSS e JavaScript (ES modules) | Interface e comportamento |
| Tailwind CSS via CDN | Estilos base e tema |
| Cropper.js | Recorte de imagem de perfil |
| Supabase JS v2 | Sessão, consultas, armazenamento, funções remotas e auditoria |
| Serviço de armazenamento integrado | Operações de arquivos do Cockpit Drive |
| postMessage | Sincronização de tema com a janela principal |

As operações administrativas dependem de autorização efetiva no backend. A verificação de sessão na interface e a visibilidade dos controles não substituem as políticas de acesso, funções autorizadas e validação de identidade no servidor.

Os detalhes de infraestrutura, URLs privadas, identificadores de projeto, chaves, tokens, credenciais, dados pessoais, esquemas administrativos e configurações de produção não fazem parte desta documentação. Não registrar senhas, tokens ou dados pessoais desnecessários em logs, capturas de teste ou no README.

## Responsividade — padrão Cockpit

- Ponto de adaptação: largura de viewport até 850 px; funcionamento também dentro do iframe do portal.
- Desktop: as tabelas, classes originais e fluxos administrativos são preservados.
- Mobile: as tabelas de usuários, solicitações e auditoria são exibidas como cartões com rótulos e quebra de textos longos.
- Abas com rolagem horizontal independente quando necessário, sem alargar o documento.
- Ações com alvos de toque de pelo menos 44 px, ícones existentes e rótulos.
- Campos em formulários com fonte de 16 px, altura confortável, largura limitada ao contêiner e quebra de textos.
- Modais de cadastro e edição com cabeçalho e rodapé preservados; apenas a área central rola.
- Confirmações, recorte de foto e listas de permissões limitados à altura disponível; adaptação com unidades dinâmicas de viewport.
- Avisos integrados, sem alertas nativos. A limpeza de armazenamento usa diálogo personalizado com confirmação explícita.
- Rótulos dos cartões são atributos `data-label` nos mesmos elementos da tabela, sem duplicar a base de dados ou ações.
- Tema aplica as mesmas cores sem criar lógica mobile paralela.

### Práticas para outros módulos

1. Manter a marcação e funções desktop existentes.
2. Criar CSS separado e restrito a media queries.
3. Preferir layout fluido e rolagem vertical; evitar overflow horizontal global.
4. Dimensionar ações e formulários para toque e testar teclado virtual.
5. Manter feedback e confirmações integrados ao tema.
6. Versionar caminhos de CSS/JS e documentar alterações.

## Instalação e manutenção

Copie o conteúdo do pacote para `apps/usuarios/`, preservando os demais arquivos externos e a estrutura compartilhada do portal. O HTML já aponta para `js/main.js` e `css/mobile.css` com cache versionado. Após testar, remova a cópia antiga de `main.js` da raiz do módulo. Não alterar o cliente compartilhado de autenticação, as políticas, os serviços ou os dados do banco para instalar esta versão.

## Checklist de testes

- [ ] Desktop: comparar todas as quatro listagens e ações com a versão anterior.
- [ ] Mobile e tablet (320, 360, 390, 768 e 850 px): verificar cartões, abas, textos longos e rolagem.
- [ ] Testar tema claro e escuro, dentro do Cockpit e em janela de módulo autorizada.
- [ ] Abrir cadastro, edição, aprovação, confirmação de status, redefinição de senha e recorte; verificar que os botões estão acessíveis.
- [ ] Cancelar limpeza de armazenamento sem executar a operação; testar qualquer exclusão apenas em conta de homologação com dados descartáveis.
- [ ] Testar permissões do usuário e filtros de auditoria em ambiente autorizado.
- [ ] Conferir Network/Console para erros de caminho e execução.

## Histórico

### 1.0.0
- Estrutura inicial versionada em css/ e js/.
- Inclusão de viewport e remoção de importação duplicada do Tailwind.
- Cartões mobile, formulários roláveis, abas e ações adaptadas.
- Confirmação personalizada de limpeza de arquivos.
- Documentação técnica sem segredos ou dados pessoais.

Validação da entrega: sintaxe JavaScript, referências locais, estrutura de tabelas e integridade do pacote. Testes visuais em aparelhos e operações no backend dependem do ambiente autorizado.

### 1.0.1
- Central PDF disponível para concessão e edição de acesso, aprovação de solicitações e lista automática de administradores.

### 1.0.2 — O que há de novo

Modal automático após a inicialização do módulo, uma vez por versão no navegador. O link junto ao título abre novamente as novidades. Para futuras versões com alterações relevantes, atualize o identificador e a lista em `js/release-notes.js`, a versão visível e os parâmetros de cache no HTML. O estilo independente fica em `css/release-notes.css`. O armazenamento local guarda somente o identificador da última versão visualizada, sem dados de perfil.

### 1.0.3 — Guia de utilização
O arquivo data/guia.json é a fonte do guia do usuário. O motor compartilhado assets/js/guide-pdf.js gera o PDF localmente com jsPDF, carregado apenas no download. O botão permanece no modal O que há de novo. O guia deve acompanhar a versão funcional do módulo e não incluir dados pessoais, chaves ou detalhes internos. Atualize também as notas de versão e caminhos de cache. Instale o motor na raiz do Cockpit, não dentro do módulo.

## Manual de utilização — revisão 2.0

O arquivo `data/guia.json` passa a utilizar schema 2, com capítulos, blocos de texto, listas, tabelas e exemplos. Motor compartilhado 1.2.0; o schema 1 permanece suportado. A versão funcional do módulo foi preservada; a revisão do manual é independente. O acesso continua pelo modal O que há de novo. O manual é dirigido ao usuário final e não contém detalhes de infraestrutura.
