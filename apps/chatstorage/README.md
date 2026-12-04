# Cockpit Drive — Cockpit Gestão

Versão 1.0.0 — Fluxo de Melhorias 2.0.

## Finalidade
Módulo integrado ao Cockpit para gestão de arquivos e pastas, armazenamento, compartilhamento individual, lixeira, mensagens gerais e privadas, anexos e pré-visualização.

## Estrutura
- `index.html`: interface, modais e dependências.
- `css/style.css`: estilos originais.
- `css/mobile.css`: ajustes responsivos até 850 px.
- `css/release-notes.css`: painel de novidades e manual.
- `js/script.js`: lógica existente, autenticação, eventos e operações.
- `js/release-notes.js`: controle de leitura por versão, reabertura e geração do manual.
- `data/guia.json`: conteúdo do manual de utilização (schema 2).

## Componentes e APIs
| Componente | Finalidade |
|---|---|
| HTML, CSS, JavaScript | Interface e eventos |
| Tailwind CSS | Utilitários e tema |
| Supabase JS v2 | Sessão, perfis, metadados, compartilhamentos, mensagens e realtime |
| CockpitStorage (compartilhado) | Transferências e acesso a arquivos |
| CockpitDialogs (compartilhado) | Confirmações de ações |
| JSZip e docx-preview | Pré-visualização Word |
| APIs de arquivos, Blob e URL | Pré-visualização e download |
| postMessage | Integração com portal e Central PDF |
| CockpitGuidePDF 1.2.0 | Geração do manual sob demanda |

O módulo utiliza os componentes compartilhados existentes em assets. Não há mudança de schema, permissões, quotas, política de acesso ou armazenamento nesta entrega. A autorização efetiva depende do servidor; não substitua validações por controles visuais. Não publique credenciais, dados de usuários ou tokens.

## Responsividade
Desktop preserva a tabela de cinco colunas e chat lateral. Até 850 px, arquivos são exibidos em cartões com metadados e ações, a barra de ferramentas quebra em linhas e as mensagens ocupam um painel sobre o Drive, inicialmente fechado. O estado anterior do chat desktop é restaurado ao retornar à largura maior. A área de arquivos e o feed têm rolagem independente; o FAB reserva espaço na lista; controles e modais têm dimensões adequadas ao toque. Abaixo de 480 px, cabeçalho e cota se distribuem em duas linhas. Tema claro/escuro continua sincronizado com o portal.

## Versionamento
Atualize em conjunto os parâmetros v= dos recursos locais, a versão do painel, a constante release em release-notes.js e o campo version do manual. O painel abre após inicialização autenticada e é marcado como visto ao fechar, por navegador e versão. Reabertura pelo botão Novidades. Atualizações relevantes devem revisar o manual. O motor PDF compartilhado deve existir em assets/js/guide-pdf.js e aceitar schema 2.

## Testes antes do push
- Abra pela raiz do Cockpit via servidor HTTP local e faça login.
- Em desktop e larguras de 320, 390, 768 e 850 px, teste navegação, busca, rolagem, FAB e modais; teste também 851 px.
- Alterne tema, orientação e chat; confira que o conteúdo não fica oculto.
- Verifique envio, compartilhamento, download, pré-visualização, cópia de arquivo, lixeira/restauração e mensagens com dados descartáveis e contas de teste autorizadas.
- Teste o painel Novidades, manual PDF e persistência após recarregar; confirme que a versão do manual corresponde à da interface.
- Remova os antigos script.js e style.css da raiz do módulo somente após verificar as referências e a publicação.
