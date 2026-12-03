# Qualificação Técnica — Cockpit Gestão

**Entrega:** adaptação mobile de 02/12/2026, baseada no snapshot fornecido do módulo. Versão 1.0.0: marco inicial do versionamento formal. Homologação em produção pendente.

## 1. Finalidade

Consulta e gestão de famílias de materiais e serviços, requisitos documentais e vínculos CNAE. O módulo também oferece análise de fornecedor, pesquisa de atividades econômicas, sugestões de vínculos e reanálise jurídica. A interface auxilia a análise administrativa; não substitui a decisão do responsável nem constitui parecer jurídico automático.

## 2. Funcionalidades

| Área | Recursos |
|---|---|
| Famílias | Busca por código, descrição ou documento; filtros de tipo, quantidade de CNAEs, terceirização e pendências; seis famílias por página. |
| Detalhes | Documentos obrigatórios/elegíveis, ramo, CNAEs, itens da família, resumo para WhatsApp. |
| Gestão | Formulário de família, documentos, vínculos e replicação de CNAEs para famílias selecionadas. |
| Fornecedor | Importação de cartão CNPJ em PDF ou HTML, pré-análise e apresentação de famílias relacionadas. |
| CNAE | Consulta manual, catálogo, pesquisa textual, vínculos, consulta IBGE, identificação e reanálise de códigos extintos. |
| Sugestões | Proposição, validação e análise de afinidade; motor de auditoria e sugestões em lote. |
| Reanálise jurídica | Fila, filtros, histórico, fundamentação sugerida por IA, validação de documentos, ciência de alterações e gestão de bases legais. |
| Exportações | JSON por ramo/backup, CSV do catálogo, Excel da qualificação; recursos de geração de documentos conforme os fluxos existentes. |

## 3. Estrutura e responsabilidades

```text
apps/qualificacao/
  index.html                    # estrutura, modais estáticos, Tailwind e dependências
  script.js                     # estado principal, famílias, catálogo e integração
  analisador_cnpj.js             # leitura e análise de documentos de fornecedor
  cnae_busca.js                  # índice textual, normalização e ranqueamento
  motor_cnae.js                  # regras de sugestão e auditoria
  script_reanalise_juridica.js    # fila, fundamentação, validação e histórico
  mobile.css                    # apresentação exclusiva mobile
  mobile.js                     # adaptação reversível do DOM e modo imersivo
  cnae.json
  subclasses.json
  qualificacao_tecnica.json
  relacionados_dictionary.json
  archives/                     # dicionários auxiliares e icons.js
  README.md
```

Os JSONs foram preservados sem inspeção de registros. A descrição de seu uso decorre das referências no JavaScript, não de auditoria do conteúdo.

### Dependências

- Tailwind via CDN, fontes Inter e Merriweather; tema escuro por classe `dark`.
- Supabase JS v2, `../../assets/auth.js`, `window.supabaseClient`; motor também importa cliente via esm.sh.
- PDF.js 2.16.105, jsPDF 2.5.1, html2pdf.js 0.10.1, JSZip 3.10.1 e XLSX 0.18.5.
- `../gerador/docs-qual-tec.json` para documentos válidos; não incluído no snapshot.
- API IBGE `https://servicodados.ibge.gov.br/api/v2/cnae/subclasses` e consulta individual por código.
- Executar por HTTP(S), não por file://, devido a módulos ES e fetch.

## 4. Estado e fluxo principal

`initApp()` busca `qualificacao_tecnica` em páginas de 1000 registros e carrega dicionários em paralelo. Mapeia as colunas do banco para `familyData`; `filteredData`, `currentPage` e `itemsPerPage` controlam a grade. `applyFilters()` e `renderGrid()` mantêm filtros e paginação. `openFamilyForm()` abre edição; a persistência existente usa upsert. `abrirModalDetalheFamilia()` gera detalhe dinamicamente. Não duplicar esses estados em interfaces alternativas.

`atualizarPendenciasCienciaGrid()` e `sincronizarDocumentosFamiliaPrincipal()` são pontes para atualizar a grade após alterações da reanálise sem recarregar a página. Preservar IDs e handlers inline, pois os módulos os utilizam diretamente.

### Pesquisa e análise CNAE

`cnae_busca.js`: `carregarSubclasses`, `construirIndice`, `buscarPorTexto`, `explicarCasamento`, `sugerirCnaesParaFamilia`, `sugerirFamiliasParaCnae`. Normalização e ranqueamento são compartilhados. `motor_cnae.js`: `rodarRegra1` a `rodarRegra4`, `calcularFamiliasParaCnae`, `rodarMotorCNAE`. Sugestões não devem ser confundidas com vínculo validado. Não alterar pesos, regras ou fontes em uma mudança de layout.

## 5. Integrações e persistência

Referências observadas no código (não representam inventário completo do esquema SQL):

| Recurso Supabase | Uso |
|---|---|
| `qualificacao_tecnica` | famílias, documentos e CNAEs |
| `cnae_catalogo` | catálogo |
| `itens_por_familia` | consulta de itens |
| `sugestoes_cnae_familia` | sugestões e status |
| `base_legal_documento`, `base_legal_documento_historico` | base legal e histórico |
| `qualificacao_reanalise_juridica`, `qualificacao_reanalise_historico` | reanálise e eventos |
| `qualificacao_documento_alteracoes` | alterações e ciência |
| `vw_fila_reanalise`, `vw_documento_alteracoes_pendentes` | consultas consolidadas |

Edge Functions chamadas: `analisar-afinidade-cnae`, `gerar-base-legal-documento`, `gerar-fundamentacao-legal`. Contratos internos, políticas RLS, migrations e segredos não vieram no ZIP. Não presumir autorização pelo frontend.

Integração com Cockpit: sessão `cockpit_auth_token`, tema `cockpit_theme`, mensagem `THEME_CHANGE`, envio de `STATS_RESPONSE` e `REGISTRAR_LOG` ao pai. O código de autenticação compartilhado e o host não foram alterados.

## 6. Permissões e segurança

`applyFamilyRoleRestrictions()` oculta `.admin-only` para não administradores e `.cgcf-manager-only` para quem não é admin nem responsável de coordenação contendo CGCF. Usa `cockpit_user_role`, `cockpit_user_coordenacao`, `cockpit_user_responsavel`. As classes são mantidas nos controles originais inclusive no mobile. Ocultação de UI não é autorização: conferir RLS e funções no backend em ambiente de homologação. Não inserir chaves privilegiadas no frontend. Não expor cartões CNPJ ou dados de fornecedor em logs de diagnóstico. Não introduzir alert/confirm/prompt nativos; utilizar os diálogos existentes.

## 7. Responsividade — padrão Cockpit Gestão

### Arquitetura

O desktop continua usando o HTML e Tailwind originais. `mobile.css` tem media query de até 850 CSS px e seletores sob `.qt-mobile`; `mobile.js` usa o mesmo `matchMedia`. O breakpoint acompanha a Central PDF e considera a largura do iframe, não a identidade do dispositivo. Não há mudança no motor de negócio.

### Experiência mobile

- Cabeçalho compacto com busca e botão de filtros. Os filtros originais são recolhíveis, preservando valores e listeners.
- Grade de famílias em uma coluna, espaçamento menor, títulos legíveis e ações com áreas de toque maiores.
- Rodapé com paginação existente e navegação inferior: Analisar CNPJ, Consultar CNAEs e Mais opções (conforme perfil).
- Menu administrativo original abre acima do rodapé. Não há atalhos duplicados nem bypass de permissão.
- Modais estáticos e dinâmicos recebem limites de altura, rolagem interna, campos maiores e reorganização de grades. Tabela de catálogo mantém rolagem horizontal local para preservar colunas.
- Modo imersivo ao abrir overlays: eleva o iframe de mesma origem acima da interface do host; ao fechar todos os overlays, retorna ao layout normal. Não muda o documento pai permanentemente. Se o host não permitir acesso, mantém layout local.
- Tema claro/escuro original, área segura inferior e toasts acima da navegação.

### Implementação e reversibilidade

`enable()` move os próprios nós DOM para o painel de filtros e a navegação, guardando comentários marcadores na posição original. Não clona IDs nem substitui handlers. `disable()` remove elementos auxiliares, restaura nós em ordem inversa e remove classes e estilo temporário do host. `MutationObserver` acompanha modais dinâmicos; `requestAnimationFrame` agrupa atualizações. `pagehide` restaura o host; `pageshow` reavalia o estado. O menu é fechado ao sair do modo mobile para não manter posicionamento antigo.

### Reutilização em outros módulos

1. Inventariar ações, IDs, permissões e estados antes de alterar layout.
2. Manter motor e desktop intactos; adicionar CSS e JS mobile independentes.
3. Reutilizar controles reais, sem duplicar lógica ou dados.
4. Aplicar breakpoint consistente, alvos de toque de aproximadamente 44 px, navegação inferior quando útil e painéis contextuais.
5. Usar modo imersivo somente quando a tarefa exige espaço; restaurar host e DOM ao sair.
6. Testar mudança de orientação, teclado virtual, tema, perfis e modais sobrepostos. Não forçar fechamento por gesto em formulários com alterações pendentes.

## 8. Publicação e rollback

Para a versão 1.1.0 publicar `index.html`, `mobile.css`, `mobile.js`, `script.js`, `cnae_avancado.js`, `cnae_avancado.css` e `README.md` em `apps/qualificacao/`. O `script.js` deriva do ZIP original enviado; antes de substituir, conferir se o repositório não contém alterações posteriores. O diff funcional previsto está no arquivo `script-1.1.0.patch` (referência, não publicar; alternativamente aplicar o patch ao script atual e não substituir o script inteiro). Versionamento e cache: `?v=1.1.0`. Rollback para 1.0.7: restaurar HTML, script, CSS/JS mobile e README da versão anterior; remover os dois novos arquivos. Não alterar JSONs nem executar migrações.

## 9. Homologação e manutenção

- Desktop: comparar grade, filtros, paginação, formulários e todos os modais com versão anterior; testar largura superior a 850 px e redimensionamento durante edição.
- Mobile: 320, 360, 390, 430 e 850 px; retrato/paisagem, teclado, rolagem, menu, filtros, troca de tema, toasts, fechamento e retorno do iframe.
- Perfis: usuário comum, gestor CGCF e admin; verificar visibilidade e autorização real no backend.
- Operações: consulta, edição de família, replicação, análise PDF/HTML, sugestões, catálogo, CNAE extinto, fila jurídica, ciência, histórico, exportações e erros de rede.
- Se faltar dado, verificar console/rede, sessão, dependências externas e RLS. Se faltar controle mobile, conferir seletores de `mobile.js`, classes de permissão e DOM original. Se houver sobreposição, verificar z-index e ancestrais do iframe no host.

## 10. Limitações e histórico

02/12/2026: primeira adaptação mobile isolada. A verificação local confirma sintaxe do adaptador e preservação dos arquivos originais, não homologação visual ou funcional em navegador autenticado. O host não foi fornecido; modo imersivo depende de sua estrutura. Modais complexos e teclado virtual podem exigir refinamentos após capturas reais. Não foi implementado fechamento por gesto, pois vários fluxos editam dados e precisam respeitar seus controles de saída. Nenhum conteúdo JSON foi analisado, nenhuma política de backend foi auditada e nenhuma alteração foi publicada diretamente.

Manter este README junto ao código e atualizar contratos, dependências, decisões, testes e limitações a cada mudança relevante.


## Versão 1.0.1 — refinamento mobile

- Lista de famílias com rolagem independente dentro de `#family-grid`, usando altura disponível do iframe, flex e `min-height:0`. O bloqueio legado do body deixa de impedir a lista; modais visíveis bloqueiam a lista separadamente. Não altera a função legada de rolagem no desktop.
- Cabeçalho, paginação, cards e navegação compactados; filtros com indicador e ação de recolher.
- Catálogo: indicadores e ações recolhíveis; tabela original apresentada como cards via CSS, mantendo todas as células e ações.
- Menu Mais opções com fechamento explícito e modo imersivo; restauração ao fechar.
- Testar em aparelho real: rolar até a sexta família, abrir/fechar modais, filtros, paginação, catálogo, permissões, tema claro/escuro e retorno ao desktop. A causa exata do bloqueio anterior ainda requer confirmação em produção.
- Publicação incremental dos quatro arquivos; nenhum JSON ou motor funcional alterado.


## Versão 1.0.2 — correção de sobreposição

- Grid mobile com linhas de altura intrínseca (`grid-auto-rows: max-content`) e cards sem altura percentual. Preserva rolagem independente e conteúdo integral.
- Cabeçalhos de modais sem quebra do botão de fechar; menu Mais opções com título e fechamento compacto.
- Fila de trabalho com filtros, ações e indicadores recolhíveis, mantendo controles originais e permissões.
- Formulário de família mais compacto, ações sticky ao alcançar o rodapé; gerenciamento de documentos com contraste e espaçamento ajustados; catálogo mais compacto.
- Alterações restritas ao breakpoint de 850 px. Testar em navegador real: sobreposição, rolagem, filtros, ações administrativas, teclado, tema e desktop.
- A posição do assistente flutuante na tela principal depende do host e não foi alterada nesta versão.
- Nenhum JSON ou motor funcional modificado. Validação estática não equivale a homologação.

## Versão 1.0.3 — consultas mobile

- Análise CNPJ: abas Famílias e CNAEs; solicitação oculta somente até 850 px. Dados cadastrais recolhíveis, indicador de relacionamento e rodapé compacto com relatórios agrupados. Novo PDF mantém o seletor original; Filtrar lista mantém a ação original.
- Consulta IBGE: código formatado apenas na apresentação, hierarquia recolhível, abas compactas e rolagem do corpo. Notas preserva o conteúdo de Observações.
- Adaptador observa a criação dinâmica dos resultados, preserva os controles originais e restaura os rótulos e posições ao sair do breakpoint. Nenhum JSON ou motor alterado.
- Homologar consultas por PDF/API/manual, abas, relatórios, filtros, vínculos, pesquisas sucessivas, temas e transição desktop/mobile. Testes de sintaxe não substituem homologação autenticada.

## Versão 1.0.4 — refinamento da análise de CNPJ

- Remove o padding superior do contêiner rolável e estende a barra sticky de pesquisa e abas até as bordas, com fundo opaco nos dois temas e camada superior aos resultados. O resumo continua rolável.
- Compacta títulos, códigos, etiquetas e espaçamentos dos cards; preserva alvos de toque de 44 px nas ações principais. Melhora o contraste de Relatórios no tema escuro.
- Ajusta a tipografia da abertura da análise documental. Alterações exclusivamente CSS mobile (até 850 px); JavaScript funcional e dados intactos. Atualiza referências de cache para 1.0.4.
- Homologar no celular: rolar ambas as abas, conferir ausência de texto acima da pesquisa, expandir compatibilidades, selecionar CNAEs, abrir relatórios e conferir ambos os temas. Verificar desktop sem regressão. Rollback: restaurar os quatro arquivos da versão 1.0.3.

## Versão 1.0.5 — refinamento transversal mobile

- Breakpoint mantido em 850 px. Cabeçalhos com título flexível e fechamento à direita; ações de confirmação lado a lado, com fallback em telas muito estreitas. Áreas de toque de 44 px e campos editáveis de 16 px, com rolagem independente nos modais de confirmação.
- Fila de trabalho: filtros de largura uniforme, ações em duas colunas, dropdown de status no fluxo para evitar recorte. Filtros inicialmente recolhidos conforme adaptador existente.
- Gerenciamento de documentos: resumo de novo documento compacto, ações distribuídas, títulos menores. Consulta IBGE: vínculos em linha e busca com placeholder curto.
- Formulário de família: código e remoção do CNAE na mesma linha, descrição abaixo, autocomplete com quebra de texto. A função original `openFamilyForm` adiciona uma linha vazia após os vínculos existentes; o adaptador mobile remove somente essa linha automática quando há outras linhas, sem remover linhas preenchidas nem impedir a inclusão manual. Nova família mantém a linha inicial. O wrapper é restaurado ao sair do breakpoint; uma edição já aberta mantém seu estado.
- Revisão adicional de exclusão, rejeição, sugestões, exportação e pesquisa manual. Nenhum JSON, API, permissão ou script de domínio alterado. Não foram introduzidos diálogos nativos.
- Validação local: sintaxe JS, integridade ZIP e comparação de HTML com 1.0.4 (somente versão). Homologação visual e funcional em navegador real, com autenticação, ainda necessária.
- Checklist: testar 320/360/390/430/850 px e desktop acima de 850 px; temas claro/escuro; teclado aberto; dropdown de status; editar família com e sem CNAEs, adicionar/remover manualmente, autocomplete, salvar/cancelar; validar/excluir/rejeitar em ambiente de teste; exportar e alternar orientação. Conferir rolagem e ausência de sobreposição. Não executar operações destrutivas na base de produção para homologar.
- Publicação: substituir os quatro arquivos em `apps/qualificacao/`; rollback para os quatro arquivos da versão 1.0.4. Manter demais arquivos existentes.

## Versão 1.0.6 — ações internas compactas

- Catálogo: sugestões e resultados de pesquisa com descrição separada dos indicadores, ação Vincular à direita e fundo visual compacto.
- Mesmo tratamento nas sugestões da consulta IBGE e nos candidatos de CNAE por família. Aprovação/rejeição e confirmações de remoção recebem padding e tipografia compactos.
- Área real de toque mínima de 44 CSS px; fundo do botão Vincular reduzido por borda transparente de 5 px. Ações principais e rodapés não foram reduzidos.
- Regras exclusivamente em `mobile.css`, sob `.qt-mobile` e media query até 850 px. Nenhum handler, algoritmo de similaridade ou JSON alterado. `mobile.js` permanece idêntico ao da 1.0.5.
- Homologar: vincular/desvincular, sugestões, confirmação, estados desabilitados, tema claro/escuro, larguras 320–850 px e desktop. A validação visual em navegador autenticado permanece pendente.

### Inventário complementar de APIs

| Serviço | Endpoint / operação | Consumidor |
|---|---|---|
| IBGE | GET `https://servicodados.ibge.gov.br/api/v2/cnae/subclasses` e `.../subclasses/{codigo}` | script.js |
| BrasilAPI | GET `https://brasilapi.com.br/api/cnpj/v1/{cnpj}` | script.js, consultarCnpjEmFontesPublicas |
| Minha Receita | GET `https://minhareceita.org/{cnpj}` | script.js, fallback de CNPJ |
| Supabase | functions.invoke: `analisar-afinidade-cnae` | script.js |
| Supabase | functions.invoke: `gerar-base-legal-documento`, `gerar-fundamentacao-legal` | script_reanalise_juridica.js |

As consultas públicas acima não enviam credenciais explícitas no código. CNPJ: limite local de cinco consultas por minuto, timeout de 12 segundos por fonte, fallback BrasilAPI → Minha Receita em falhas transitórias; 400 e 404 encerram a tentativa. Alternativa: anexar comprovante PDF/HTML. O limite local não representa a cota oficial dos provedores. Documentação de referência: https://brasilapi.com.br/docs e https://servicodados.ibge.gov.br/api/docs/cnae. Custos, cotas externas, SLA, modelos de IA e implementação das Edge Functions não foram verificados; não presumir gratuidade contratual ou disponibilidade. Inventário baseado no snapshot original dos scripts, sem inspeção do backend.


## Versão 1.0.7 — telas secundárias e catálogo

- Catálogo: seletor de situação em largura total, botões Indicadores/Ações compactos, cartões com metadados alinhados e áreas de toque de 44 px; alertas e indicadores expandidos têm rolagem quando necessário.
- Itens de compra por família: busca e paginação preservadas, lista com altura flexível e rolagem própria.
- Reanálise de CNAEs extintos: instruções, candidatos, busca, substituição e remoção preservados; ações organizadas e área de leitura independente.
- Validação de sugestões: cabeçalhos e ações compactos; IA, aprovação e rejeição continuam sob controle das funções e permissões originais.
- Exportação por ramo: pesquisa, tamanho da fatia, ranking e botões JSON/ZIP adaptados; nenhuma alteração na exportação.
- Parecer técnico, descrição de ramo, sugestão de CNAE e vínculo em lote: cabeçalhos, conteúdo e rodapés ajustados.
- Detalhe de reanálise jurídica: conteúdo rolável, ações de sugerir fundamentação e validar preservadas.
- Motor de CNAE: apresentação do progresso e do resumo compactada, sem alterar execução ou fechamento automático.

Todas as novas regras estão sob `@media (max-width:850px)` e `.qt-mobile`. A única mudança em JS é o rótulo mobile do botão Ações. Nenhum JSON ou script funcional foi incluído no pacote.

### Homologação adicional

Testar em 320, 360, 390 e 850 px, orientação vertical/horizontal, tema claro/escuro; confirmar pesquisa, paginação e últimos registros de itens; expandir indicadores e ações do catálogo; verificar textos longos, estados vazios, erros, botões desabilitados, permissões de usuário/gestor e modais aninhados. Validar operações administrativas apenas em ambiente de teste. Testar também desktop acima de 850 px e retorno após redimensionamento.

Rollback desta atualização: restaurar os quatro arquivos da 1.0.6 (não remover os adaptadores mobile).


## Versão 1.1.0 — Busca avançada de CNAEs

- Entrada: Consultar CNAEs → Busca avançada; a pesquisa rápida, importação CSV e consulta individual originais permanecem.
- `cnae_avancado.js`: carrega `subclasses.json` sob demanda (uma carga própria em memória durante a sessão), normaliza códigos e texto, usa `separarObservacoes` de `cnae_busca.js`, combina os filtros e apresenta lista paginada (40 por lote) ou árvore por seção, divisão, grupo, classe e subclasse.
- Base original verificada: 1.332 subclasses únicas, 671 classes. A ausência de um código no JSON não comprova extinção. Extras do catálogo aparecem sem hierarquia oficial confirmada; filtros hierárquicos excluem esses extras.
- `script.js`: indicador de inicialização bem-sucedida e ponte `qtCnaeAdvancedSnapshot()` para leitura de `construirCatalogoCnaes()`; não cria API, não escreve no banco nem modifica os vínculos. A atualização dos vínculos consulta o estado já carregado pelo módulo, não força sincronização remota. Se indisponível, não tratar vínculos como zero; filtro de vínculos desativado.
- Pesquisa textual ignora acentos e combina termos; notas de exclusão só são pesquisadas na opção explícita. Não representa análise automática de compatibilidade técnica.
- Seleção múltipla permanece durante a sessão da tela, inclusive fora do filtro; limpar seleção explicitamente. Exportação CSV ou cópia usa os selecionados ou todos os resultados filtrados se não houver seleção. Sem histórico persistente ou vinculação em lote nesta entrega.
- Consulta individual reutiliza `reabrirBuscaIbgeDireto`, inclusive para extras; essa ação pode utilizar API externa conforme o fluxo antigo.
- `cnae_avancado.css`: escopo próprio, desktop com painel lateral e linhas em colunas; mobile até 850 px com filtros recolhíveis, cards, áreas de toque de 44 px e rolagem independente. O modal usa a estrutura `.fixed.inset-0` detectada pelo modo imersivo existente e z-index 155, abaixo da consulta individual (160).
- Homologar: filtros independentes e encadeados, arroz/milho/trigo na classe 01113, notas negativas, extras e falha de carga, vínculos, árvore, CSV, seleção, retorno de detalhes, tema e redimensionamento, permissões e regressão do desktop.
- Teste de navegador local bloqueado pela política do ambiente (ERR_BLOCKED_BY_ADMINISTRATOR); testes de sintaxe e dados não substituem homologação autenticada. Repositório remoto não acessível para conferir alterações posteriores ao ZIP.

## Versão 1.1.1 — Boas-vindas e novidades

- Correção do CSS mobile: a regra genérica de cabeçalho não deve transformar a apresentação em uma linha flex.
- Modal responsivo, com rolagem e ação de confirmação proporcional.
- Novidades por release, independentes da opção de ocultar a apresentação. Após confirmar, o ID é salvo em localStorage (`qualificacao_last_seen_release`), por navegador. O link no cabeçalho permite consultar novamente.
- Para uma atualização relevante, editar `release-notes.js`: atualizar `id`, `version` e a lista de mudanças voltada ao usuário. Para correções internas sem novidades, preservar o ID. Atualizar a versão e cache-busting no HTML.
- Publicar em apps/qualificacao: index.html, script.js, mobile.css, welcome.css, release-notes.js e README.md. Nenhum JSON modificado.
- Homologar: 320–850 px, desktop, tema escuro/claro, introdução oculta e release ainda não vista, confirmação, recarga e abertura manual.

## Versão 1.1.2 — Catálogo e busca avançada

- Acesso direto à busca avançada no Catálogo de CNAEs (fora do painel Ações), além da pesquisa manual.
- A tela avançada restaura o modal de origem ao fechar. Hierarquia normalizada para IDs numéricos/textuais, preservando zeros iniciais dos códigos de subclasse.
- Ações mobile lado a lado com rótulos curtos, áreas de toque de 44 px e rótulos completos para leitores de tela. Desktop preserva os rótulos originais.
- Publicar os arquivos do pacote em apps/qualificacao. Nenhum JSON modificado. Homologar ambas as entradas, filtros em cascata, consulta individual e retorno ao catálogo.
