# Central PDF — Cockpit Gestão

**Versão documentada:** 0.3.3 · 1º de dezembro de 2026  
**Local no repositório:** `apps/pdf/README.md`  
**Situação:** candidata à homologação funcional.  
**Base documental:** inspeção dos cinco arquivos do pacote Central-PDF-0.3.2.zip e seu CHANGELOG.md. Os serviços compartilhados e o ambiente autenticado não integram esse pacote.

## 1. Finalidade

A Central PDF é um módulo web integrado ao Cockpit Gestão para visualizar, organizar, editar e exportar documentos PDF e converter imagens. O processamento ocorre predominantemente no navegador; o armazenamento no Drive interno do Cockpit é opcional e depende de ação explícita. O módulo não é um editor de texto original de PDFs nem um assinador criptográfico.

## 2. Funcionalidades

| Área | Recursos e comportamento |
|---|---|
| Entrada | Seleção múltipla de PDF, JPG/JPEG e PNG; arrastar arquivos; abrir PDF do Drive; combinar arquivos e adicionar ao documento atual. Imagens são convertidas em páginas A4 com orientação conforme proporção. |
| Visualização | Página atual, miniaturas, navegação anterior/próxima, zoom, ajuste ao espaço disponível e tela cheia quando suportada pelo navegador. |
| Organização | Selecionar todas ou intervalos (`1,3-5`); extrair PDF, dividir em ZIP de PDFs individuais, excluir, duplicar, girar 90°, mover páginas. Não permite excluir todas as páginas. |
| Pesquisa | Busca textual por página, sem distinção de maiúsculas/minúsculas, com trecho e navegação ao resultado. Não executa OCR. |
| Personalização | Marca-d’água textual com tamanho, cor, ângulo, opacidade e escopo; atualização e remoção da marca criada na sessão; numeração de páginas; inserção de texto e imagem. |
| Assinaturas | Desenhar por mouse/toque, digitar em fonte cursiva ou importar PNG/JPG/WebP; tratamento de imagem, recorte, rotação, remoção de fundo, brilho/contraste; posicionar elemento e incorporar ao PDF. |
| Meus elementos | Biblioteca de assinaturas, rubricas, carimbos e imagens; visualizar sob demanda, inserir, baixar PNG e enviar à lixeira conforme ações disponíveis. |
| Exportação | Baixar PDF; exportar páginas em JPG/PNG dentro de ZIP (96, 144 ou 200 dpi); compactação por rasterização JPEG. |
| Histórico de edição | Desfazer/refazer por snapshots em memória. Não é histórico persistente de versões. |
| Drive | Abrir arquivos acessíveis e salvar nova cópia com nome e pasta escolhidos. Não sobrescreve automaticamente o original. |
| Continuidade | Documentos recentes, fixação, remoção, limpeza, cache local opcional e oferta de salvamento ao fechar. |

### 2.1 Regras de operação

- Intervalo vazio usa a página atual nas operações de seleção; divisão e exportação de imagens usam todas as páginas quando não há intervalo. Numeração atua em todas as páginas.
- Operações que alteram o PDF podem invalidar assinaturas digitais. A confirmação geral de risco é mantida por documento; ações específicas, como compactar e remover marca textual, podem pedir confirmação adicional.
- A compactação transforma páginas em imagens, perdendo texto pesquisável, links, formulários e assinaturas. Se não reduzir o tamanho, mantém o documento anterior.
- A marca-d’água de imagem usa o fluxo de inserção de imagem; não possui o mesmo estado editável da marca textual.
- Elementos visuais incorporados não constituem assinatura digital ICP-Brasil. Preserve o original assinado.

## 3. Arquitetura e arquivos

```text
Cockpit Gestão (host / sessão / tema / auditoria)
├── assets/
│   ├── auth.js       # sessão e cliente Supabase
│   ├── dialogs.js    # diálogos compartilhados
│   └── storage.js    # serviço de arquivos
└── apps/pdf/
    ├── index.html    # estrutura e controles originais
    ├── css/styles.css    # estilos base e desktop
    ├── js/script.js     # motor, estado, operações, integração e recentes
    ├── css/mobile.css    # apresentação mobile e estilos compartilhados de recentes
    ├── js/mobile.js     # adaptador de interação mobile
    └── README.md     # este documento
```

O módulo usa HTML, CSS e JavaScript nativos, com módulos ES e importações CDN. Não há etapa de build no pacote. O iframe deve operar na mesma origem do host para as integrações atuais.

| Dependência | Versão / contrato |
|---|---|
| PDF.js (`pdfjs-dist`) | 4.10.38; renderização, extração de texto e worker `pdf.worker.min.mjs` |
| pdf-lib | 1.17.1; leitura, criação, cópia e alteração de páginas, fontes e imagens |
| JSZip | 3.10.1; exportações agrupadas |
| Supabase | `window.supabaseClient`, fornecido pelo `auth.js`; versão do SDK não consta no pacote |
| CockpitDialogs | `ask`, `info`; confirmações e mensagens compartilhadas |
| CockpitStorage | `listFiles`, `download`, `upload`, `trash`; implementação externa |
| APIs do navegador | Canvas, Blob, File, IndexedDB, Pointer Events, Touch Events, MutationObserver, Fullscreen API, `crypto.randomUUID()` |

As bibliotecas PDF são importadas do jsDelivr durante `init()`. A ausência de rede/CDN pode impedir a inicialização; processamento local não significa funcionamento offline garantido. Para implantação institucional, avaliar hospedagem local e revisão de dependências.

## 4. Autenticação, integração e segurança

`validate()` exige execução dentro do Cockpit e consulta `auth.getUser()` e a tabela `profiles` (`name`, `role`, `status`, `allowed_apps`, `precisa_trocar_senha`). Bloqueia perfil inativo, troca de senha pendente ou usuário não administrador sem `#pdf`. `run()` revalida antes de operações e usa `busy` para evitar concorrência. `lock()` limpa estado e interface em encerramento ou mudança de sessão.

### 4.1 Contratos com o host

| Interface | Direção / finalidade |
|---|---|
| `THEME_CHANGE` | Host → iframe; aplica classe `dark` no elemento raiz |
| `PDF_OPEN_FILE` | Host → iframe; recebe `id` string e abre via serviço de armazenamento |
| `PDF_READY` | iframe → host; inicialização autorizada concluída |
| `PDF_STORAGE_CHANGED` | iframe → host; notifica alteração no armazenamento |
| `REGISTRAR_LOG` | iframe → host; payload com `acao` prefixada `PDF_`, `detalhes`, `appOrigem: CENTRAL_PDF` |
| `window.pdfHasUnsavedChanges()` | Consulta pelo host; retorna `dirty || busy` |
| `pdf-document-name` | Evento DOM interno; nome atual para barra mobile |
| `pdf-mobile-reorder` | Evento DOM interno; `{from,to}` com páginas base 1, validado no motor |

Mensagens recebidas verificam origem e remetente (`parent`); envios usam `location.origin`. Não ampliar para `*` sem revisão de segurança. A autorização do front-end não substitui RLS e validações do backend. O código do Worker, políticas SQL e implementação de `CockpitStorage` não foram inspecionados nesta versão; verificar separadamente antes de alterar regras de acesso.

### 4.2 Privacidade

- O Drive é o armazenamento interno do Cockpit, não uma integração direta com Google Drive neste código.
- Pasta padrão de documentos: `/Central PDF/Documentos/`. Categorias consultadas na biblioteca: `pdf_assinatura`, `pdf_rubrica`, `pdf_carimbo`, `pdf_imagem`.
- `saveDrive()` chama `CockpitStorage.upload(blob, {nome,caminho,...})`; `openStored(id)` usa `download(id)` e valida o tipo/nome do PDF. Permissões efetivas devem ser garantidas pelo serviço.
- Cache IndexedDB não é criptografado. Separação por ID de conta é lógica, não isolamento contra scripts da mesma origem ou acesso ao perfil do navegador.
- Não usar cache persistente em equipamento compartilhado. Logout limpa memória, mas não apaga automaticamente o histórico persistido.
- Não inserir credenciais privilegiadas no front-end. Evitar registrar conteúdo de PDFs, assinaturas ou tokens em logs.

## 5. Motor de documentos (`script.js`)

### 5.1 Estado principal

| Variável | Responsabilidade |
|---|---|
| `bytes` | PDF atual, incluindo marca textual renderizada |
| `baseBytes` | PDF base para reconstrução da marca textual |
| `doc` | Documento de visualização PDF.js |
| `page`, `zoom`, `name` | Página base 1, escala e nome sem extensão |
| `authorized`, `busy`, `dirty` | Autorização, operação em andamento e alterações |
| `undo`, `redo` | Snapshots do documento |
| `watermarkState` | Configuração da marca textual ativa |
| `documentRiskAccepted` | Aceite de risco por documento |
| `renderTask`, `renderVersion`, `thumbVersion` | Cancelamento e controle de renderizações obsoletas |
| `savedDriveBytes`, `downloadedBytes` | Referências da versão salva/enviada para download |

### 5.2 Fluxo de execução

```text
init → validate → importar bibliotecas → loadRecents → update
controle data-act → run → validate → action / importFiles
alteração → mutate → installBase → renderWatermark → install
install → loadViewer → snapshot → substituir estado → draw / makeThumbs
```

| Função | Ponto de manutenção |
|---|---|
| `update()` | Sincroniza controles desabilitados, visibilidade, contagem, zoom, progresso e evento de nome. |
| `importFiles(files,append)` | Valida tamanho/formato, combina páginas, converte imagens e registra abertura. |
| `install()` | Instala novo PDF, controla histórico, cancela renderização anterior e destrói viewer antigo. |
| `draw()`, `makeThumbs()`, `go()` | Renderização principal, miniaturas e navegação. |
| `selected()`, `subset()`, `move()` | Validação de intervalos, cópia e reordenação; índices internos base 0. |
| `mutate()` | Aplica operação ao PDF base e remapeia marca textual quando necessário. |
| `renderWatermark()`, `installBase()`, `remapWatermark()` | Reconstroem marca textual sem acumular a anterior; preservam escopo em mudanças de páginas. |
| `signatureEditor()`, `positionObject()`, `placeImage()`, `insertText()` | Criação/tratamento e incorporação de elementos. |
| `editorDialog()` | Modal HTML personalizado, com retorno assíncrono. |
| `raster()`, `download()` | Conversão de página em canvas e entrega de arquivos ao navegador. |

### 5.3 Limites definidos no código

| Limite | Valor |
|---|---|
| Documento/operação de importação | 150 MiB (`MAX_BYTES`) |
| Histórico undo | Até 8 snapshots e 120 MiB estimados de buffers únicos (`HISTORY_BYTES`) |
| Zoom | 20% a 300%, passos de 25 pontos percentuais |
| Rasterização | Fator de redução calculado para aproximadamente 16 milhões de pixels por página |
| Imagem importada no editor | 20 MiB; redimensionamento para até 1.800 px no maior lado |
| Marca textual | 8–180 pt |

Esses limites não garantem consumo máximo de RAM: bibliotecas, canvases, miniaturas e ZIPs podem criar buffers adicionais. Testar documentos grandes em aparelhos modestos.

### 5.4 Marca-d’água: cuidado em futuras alterações

Não aplicar uma nova marca textual sobre `bytes` já marcado. Usar `baseBytes` e `watermarkState` para gerar a versão renderizada. Ao excluir, duplicar ou mover páginas, manter o mapeamento de índices. Após salvar e reabrir, a marca anterior está incorporada ao arquivo e não é reconhecida como marca editável da sessão. Compactação também incorpora a marca à imagem; desfazer é a alternativa enquanto o snapshot existir.

## 6. Documentos recentes e encerramento (0.3.2)

### 6.1 Persistência

Banco IndexedDB `cockpit-pdf-recents`, versão 1, object store `accounts`, chave de cada registro = ID do usuário autenticado. Valor: `{persistLocal, rows}`. Cada item pode conter `key`, `id` (Drive), `name`, `pages`, `at` (timestamp em ms), `pinned` e `blob` (PDF local).

- Até 20 registros, cinco inicialmente visíveis; fixados primeiro, depois ordem decrescente de última abertura.
- Cache de blobs de até 50 MiB por usuário, com descarte de blobs excedentes; o registro pode ficar indisponível para reabertura.
- `persistRecents()` persiste referências Drive sempre e registros locais somente quando `persistLocal` estiver ativo. Sem autorização, os locais ficam na memória da sessão, inclusive seus metadados.
- `rememberRecent()` atualiza a lista; `loadRecents()` carrega a conta; `renderRecents()` cria os controles. Limpar histórico não chama exclusão do Drive.
- Chave Drive `drive:<id>`; nova importação local usa UUID. Abrir novamente pelo seletor pode gerar registros duplicados do mesmo arquivo.
- Histórico guarda a versão aberta ou referência salva, não alterações descartadas. Não há sincronização de histórico entre dispositivos.

### 6.2 Fechamento

`action('clear')` chama `confirmClose()` antes de destruir o documento. Se `savedDriveBytes === bytes` ou `downloadedBytes === bytes`, fecha diretamente. Caso contrário, modal oferece salvar nova cópia no Drive, baixar, fechar sem salvar ou continuar editando. Cancelamento e falha no upload preservam o documento. Download iniciado não comprova gravação efetiva pelo sistema operacional.

**Limite de integração:** fechar a aba externa do Cockpit ainda usa o contrato `pdfHasUnsavedChanges()`; não passa necessariamente pelo novo modal. Recarregar ou fechar o navegador perde edições em memória. Substituir documento pela abertura de outro tem confirmação própria baseada em `dirty`. Não confundir esses fluxos com o botão Voltar/Fechar do módulo.

## 7. Padrão de responsividade — referência para os demais módulos

### 7.1 Princípio arquitetural

A Central PDF adota uma apresentação mobile dedicada sobre o mesmo motor funcional. O objetivo não é simplesmente reduzir o desktop: é reorganizar as ações conforme o contexto, mantendo um único conjunto de regras de negócio. Este capítulo distingue a implementação atual das recomendações reutilizáveis.

| Camada | Responsabilidade |
|---|---|
| HTML e motor comum | IDs, ações `data-act`, estado, permissões, validações e operações |
| CSS base | Tema, layout convencional, estilos de controles |
| CSS mobile | Breakpoints, densidade, painéis, áreas de toque, visibilidade |
| JS mobile | Proxies de ações, adaptação DOM, gestos e ciclo de entrada/saída |

### 7.2 Implementação atual

- Breakpoint comum de 850 px (`matchMedia('(max-width:850px)')` e CSS); refinamento adicional até 360 px. CSS base também contém regras até 480/850 px e a partir de 851 px. A largura observada é a do iframe, não necessariamente a tela física.
- `toggle()` instala/remove `mobile-home`, `mobile-top`, `mobile-nav` e `mobile-panel`; `sync()` acompanha `.has-document`, `disabled`, `hidden` e classes via MutationObserver.
- `proxy()` encaminha o clique ao controle original `data-act`; não duplica a operação. `moveInto()` usa marcadores de comentário para preservar a posição original dos controles; `restore()` os devolve ao DOM.
- Tela inicial com ação principal e três atalhos (Drive, Assinaturas, Combinar); recentes compartilhados com desktop.
- Documento aberto: barra superior compacta, nome truncado, desfazer/refazer e adicionar; navegação/zoom; barra inferior Páginas, Editar, Assinar e Salvar com SVG.
- Painéis inferiores contextuais: `open()`, `close()` e `editMenu()`; ferramentas de edição agrupadas em categorias. Rolagem interna e gesto de fechamento no cabeçalho (deslocamento superior a 55 px).
- Modo imersivo: `immersive()` injeta estilo no documento pai e aplica classe ao iframe, com `position:fixed`, `inset:0`, `100vw`, `100dvh` e z-index elevado. Não desativa o assistente no host: cobre-o visualmente. Remove estilo/classe ao fechar ou sair do breakpoint. Depende de mesma origem, estrutura e empilhamento do host.
- Zoom inicial aciona `fit`; ajuste considera largura e altura. Pinça acima de 12% de variação aciona um passo de zoom, não zoom contínuo. Duplo toque alterna ação de ampliar/ajustar; gesto horizontal troca página quando não há overflow horizontal.
- Seleção múltipla por toque prolongado de 450 ms; movimento acima de 12 px cancela a espera. Modo explícito Reorganizar usa Pointer Events e emite `pdf-mobile-reorder`. Intervalos e setas continuam disponíveis.
- Biblioteca recolhe Baixar PNG e Lixeira em menu secundário; Visualizar permanece sob demanda, sem miniaturas automáticas.
- Status não críticos esmaecem após 3,5 s no mobile; erros permanecem visíveis. Tema usa variáveis existentes e ícones SVG.

### 7.3 Receita para adaptar outro módulo

1. Registrar layout desktop atual, fluxos críticos e capturas de referência antes de modificar.
2. Identificar tarefas primárias e secundárias; escolher navegação inferior apenas quando ela beneficiar o fluxo.
3. Manter IDs e ações comuns. Criar adaptador mobile que encaminhe ações aos controles existentes, sem duplicar autorização ou persistência.
4. Usar o mesmo breakpoint no CSS e JS. Testar mudança de largura sem recarregar a página.
5. Reorganizar ferramentas em painéis contextuais; evitar formulários extensos abertos por padrão. Usar áreas de toque de pelo menos 44 px como meta, rótulos acessíveis e SVG com `currentColor`.
6. Usar `min-height:0`, `min-width:0`, flex/grid e rolagem interna para evitar cortes. Considerar `100dvh`, teclado virtual e `env(safe-area-inset-bottom)` conforme o host.
7. Para áreas de trabalho intensivas, oferecer modo imersivo reversível. Preferir contrato centralizado do host para futuros módulos em vez de múltiplos estilos injetados no pai.
8. Gestos devem complementar botões, não substituí-los. Tratar cancelamento, conflitos com rolagem e acessibilidade por teclado.
9. Restaurar DOM, foco, listeners, classes e estilos ao sair do modo mobile ou desmontar o módulo. Não deixar alterações globais residuais.
10. Testar temas claro/escuro, retrato/paisagem, desktop e dispositivos reais. Não declarar ausência de regressões apenas porque o CSS base não mudou.

### 7.4 Exemplo conceitual reutilizável (não é código adicional da versão)

```js
const mobile = matchMedia('(max-width:850px)');
function adapt() {
  if (mobile.matches) enableMobilePresentation();
  else restoreDesktopPresentation();
}
mobile.addEventListener('change', adapt);
adapt();
// Ao desmontar: remover listener e restaurar apresentação.
```

Evitar `alert()`, `confirm()` e `prompt()` nativos. Usar diálogos e toasts integrados ao tema. Acessibilidade, foco, contraste, áreas seguras e teclado virtual são requisitos de homologação, não garantias já comprovadas.

## 8. Publicação e manutenção

1. Criar branch e preservar versão anterior dos cinco arquivos.
2. Substituir somente `apps/pdf/` com a versão desejada; manter serviços compartilhados compatíveis. A 0.3.2 não inclui migração SQL ou Worker.
3. Atualizar versão visível e parâmetros de cache dos arquivos alterados no HTML. `styles.css` permanece referenciado como 0.2.5 na versão documentada.
4. Publicar via HTTPS no ambiente de teste; acessar pelo Cockpit com usuário autorizado.
5. Executar a matriz abaixo antes de promover para produção. Em regressão, restaurar o conjunto completo de arquivos da versão anterior; considerar que IndexedDB pode manter dados da versão nova.
6. Atualizar README e CHANGELOG no mesmo commit. Registrar mudanças de contratos, schema local, limites, dependências e testes.

### 8.1 Diagnóstico rápido

| Sintoma | Verificação inicial |
|---|---|
| Módulo não abre | Console/rede, CDN, `auth.js`, sessão, `profiles`, `#pdf`, iframe |
| Drive não salva | `CockpitStorage.upload`, autenticação, permissões, cota, rede e resposta do serviço |
| Recentes não persistem | IndexedDB, consentimento, conta atual, quota do navegador, modo privado |
| Marca textual duplicada | Fluxo `baseBytes` → `renderWatermark` → `installBase` |
| Miniaturas antigas | Tokens `thumbVersion`, `renderVersion`, cancelamento e destruição do viewer |
| Painel mobile vazio/cortado | Seletores, marcadores DOM, `restore()`, overflow e breakpoint |
| Assistente sobre documento | Iframe, mesma origem, stacking context, clipping do host e `immersive()` |
| Zoom lento/travamento | Dimensões do canvas, tamanho do PDF, memória, renderizações simultâneas |
| Desktop alterado após rotação | `toggle()`, restauração de controles, CSS fora de media queries |

## 9. Matriz de homologação

Marcar somente após executar; nenhuma caixa abaixo representa teste realizado nesta documentação.

- [ ] Admin, usuário com `#pdf`, sem permissão, inativo e troca de senha pendente; logout e troca de conta.
- [ ] PDF local, imagem única, combinação, anexação, drag-and-drop e abertura Drive.
- [ ] Intervalos válidos/inválidos, extração, divisão, exclusão total bloqueada, duplicação, rotação e reordenação.
- [ ] Desfazer/refazer, limites de histórico, marca textual aplicar/atualizar/remover e remapeamento de páginas.
- [ ] Pesquisa em PDF textual e digitalizado; exportação JPG/PNG e compactação com/sem redução.
- [ ] Assinatura desenhada/digitada/importada, tratamento, posicionamento, biblioteca e privacidade entre contas.
- [ ] Salvar Drive, cancelar modal, falha de upload, cota excedida, download e descarte.
- [ ] Recentes: fixar, remover, limpar, reabrir, limite de 20, cache 50 MiB, consentimento ligado/desligado, troca de usuário e recarga.
- [ ] Fechar pelo módulo e pela aba externa; confirmar diferenças de comportamento; preservar original assinado.
- [ ] Mobile: 320/360/390/430 px, tablet e desktop; testar 850/851 px e orientação durante edição.
- [ ] Modo imersivo e restauração do host; assistente sem sobreposição; painéis e rolagem; zoom, pinça, toque prolongado e arraste.
- [ ] Temas, foco, teclado virtual, leitor de tela, áreas seguras e contraste; desktop antes/depois.
- [ ] PDFs grandes, rede instável, CDN indisponível, IndexedDB bloqueado e navegador sem suporte a tela cheia.

## 10. Limitações e dívida técnica

- Sem OCR, edição do texto original, assinatura criptográfica, camadas persistentes ou histórico sincronizado. Não presumir suporte a PDFs protegidos por senha ou preservação de formulários/recursos avançados.
- O código de recentes usa referência de buffer para reconhecer a versão salva; desfazer/refazer e salvamento concorrente merecem testes específicos. O download não é confirmação de persistência.
- O cache local não é criptografado; histórico pode conter nomes sensíveis. Revisar política de retenção, limpeza em logout e dispositivos compartilhados conforme contexto institucional.
- O modo imersivo depende do host; centralizar futuramente um contrato de entrada/saída imersiva e tratamento de desmontagem.
- `mobile.css` contém estilos de recentes aplicáveis também ao desktop; preservar essa distinção ao reorganizar arquivos. O CSS base inalterado não elimina regressões de JS/DOM.
- Código atual é compacto, com muitas funções em linhas longas. Recomenda-se formatar e modularizar gradualmente, com testes, evitando refatoração ampla sem necessidade.
- Não há suíte automatizada ou arquivos de backend neste ZIP. Changelog registra testes de sintaxe e integridade, mas homologação autenticada e regressão visual continuam pendentes. Esta documentação não executou testes funcionais nem modificou o código.

## 11. Evolução registrada

| Versão | Marco |
|---|---|
| 0.3.0 | Primeira adaptação mobile dedicada, barras e painéis contextuais |
| 0.3.1 | Modo imersivo, SVG, categorias, gestos, seleção e reorganização |
| 0.3.2 | Recentes, cache opcional, oferta de salvamento ao fechar, refinamentos visuais |

## 12. Convenção documental para novos módulos

Manter um `README.md` por módulo com finalidade, funcionalidades, regras de negócio, arquitetura, dependências, contratos de integração, dados e segurança, responsividade, publicação, diagnóstico, testes, limitações e histórico. Usar nomes reais de funções e arquivos; separar comportamento implementado de proposta futura. Manter `CHANGELOG.md` para alterações por versão e registrar decisões arquiteturais relevantes quando necessário.

A documentação deve acompanhar o código, não substituí-lo: atualizar sempre que mudar comportamento, dependência, permissão, contrato ou persistência.

## Versão 0.3.3 — Guia de utilização

Guia em `data/guia.json` (schema 1), gerado sob demanda pelo motor compartilhado `../../assets/js/guide-pdf.js?v=1.1.1` (jsPDF 2.5.1). Acesso pelo modal O que há de novo, exibido uma vez por versão quando o módulo é aberto com acesso autorizado; disponível novamente pelo botão de novidades. Sem alterações de regras de negócio. Homologar download em desktop e mobile.

## Manual de utilização — revisão 2.0

O arquivo `data/guia.json` passa a utilizar schema 2, com capítulos, blocos de texto, listas, tabelas e exemplos. Motor compartilhado 1.2.0; o schema 1 permanece suportado. A versão funcional do módulo foi preservada; a revisão do manual é independente. O acesso continua pelo modal O que há de novo. O manual é dirigido ao usuário final e não contém detalhes de infraestrutura.
