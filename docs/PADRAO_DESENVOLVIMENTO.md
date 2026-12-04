# Padrão de Desenvolvimento — Cockpit Gestão
**Versão do padrão: 1.0.0**

Documento normativo interno de desenvolvimento e manutenção de módulos. Aplicar a novos módulos e a atualizações relevantes dos existentes, sem introduzir alterações fora do escopo solicitado.

## 1. Princípios
- Preservar funcionalidades e interface desktop previamente validadas.
- Priorizar experiência mobile próxima de um aplicativo nativo, sem duplicar regras de negócio.
- Manter interfaces consistentes, código organizado e dados confiáveis.
- Separar implementação, validação técnica e validação em produção.
- Nunca inserir segredos, credenciais, tokens, dados pessoais ou detalhes desnecessários de infraestrutura em documentação ou exemplos.

## 2. Checklist obrigatório

### Análise inicial
- [ ] Identificar telas, fluxos, dependências e integrações.
- [ ] Mapear permissões e pontos de gravação.
- [ ] Identificar riscos de regressão, duplicidades e código legado.
- [ ] Conferir a integração com o portal (rotas, iframe, tema e permissões).

### Responsividade
- [ ] Preservar desktop; aplicar CSS mobile em media query de até 850 px.
- [ ] Testar 320, 360, 390, 768, 850 px e desktop.
- [ ] Eliminar overflow horizontal global; permitir rolagem localizada quando necessária.
- [ ] Adaptar tabelas a cartões quando útil, preservando dados e ações.
- [ ] Alvos de toque preferencialmente de 44 x 44 px; campos com 16 px no mobile.
- [ ] Modais com cabeçalho/rodapé acessíveis, conteúdo rolável, altura dinâmica e teclado virtual.
- [ ] Validar barras fixas, safe areas, textos longos, botões e tema claro/escuro.
- [ ] Testar dentro do iframe e evitar sobreposição do chatbot e de controles globais.

### Organização e manutenção
- [ ] Organizar arquivos por responsabilidade (css/, js/, data/, assets/, sql/ quando necessário).
- [ ] Manter recursos compartilhados em assets/ do portal.
- [ ] Verificar referências HTML, imports, fetch, caminhos relativos e referências externas.
- [ ] Identificar arquivos antigos a remover somente após validação; não eliminar dependências usadas.
- [ ] Não duplicar fontes de dados ou lógica de negócio.

### Experiência e documentação do usuário
- [ ] Estados claros de carregamento, vazio, sucesso, erro e recuperação.
- [ ] Não utilizar alert(), confirm() ou prompt() nativos; usar modais/toasts integrados.
- [ ] Confirmar explicitamente operações destrutivas.
- [ ] Modal O que há de novo responsivo, reapresentável, uma vez por versão relevante.
- [ ] Criar/atualizar data/guia.json e disponibilizar seu PDF no modal.
- [ ] Manter guia em linguagem prática, sem informações sensíveis; validar PDF.

### Segurança e integridade
- [ ] Validar autenticação e autorização efetiva no servidor; UI não é controle de segurança.
- [ ] Validar e escapar entradas e saídas de dados; evitar injeção.
- [ ] Priorizar fonte única; não usar fallback desatualizado silenciosamente.
- [ ] Preservar históricos, trilhas de auditoria e permissões.
- [ ] Prévia, confirmação, transação e relatório para alterações em massa, quando aplicável.
- [ ] Não publicar segredos nem usar credenciais administrativas no frontend.
- [ ] Testar permissões de perfis distintos e falhas sem prejudicar produção.

### Versionamento, documentação e entrega
- [ ] Definir versão MAJOR.MINOR.PATCH e manter metadado HTML, README e interface consistentes.
- [ ] Versionar URLs CSS/JS/dados e do iframe do portal quando necessário.
- [ ] Atualizar notas de novidades apenas para mudanças relevantes.
- [ ] README com finalidade, funções, arquitetura, dependências, integrações, dados, segurança, responsividade, manutenção, limitações e histórico.
- [ ] Verificar sintaxe, referências, pacote e testes funcionais.
- [ ] Entregar pacote cumulativo e instruções de instalação, limpeza e rollback.
- [ ] Confirmar deploy bem-sucedido e testar a versão efetivamente publicada.

## 3. Estrutura de referência

```text
assets/js/guide-pdf.js
docs/PADRAO_DESENVOLVIMENTO.md
apps/nome-do-app/
  index.html
  README.md
  css/
    mobile.css
    release-notes.css
  js/
    main.js
    release-notes.js
  data/
    guia.json
  assets/   (opcional)
  sql/      (opcional)
```

Preservar caminhos de recursos externos. Imports ES resolvem relativamente ao módulo; fetch relativo resolve relativamente ao documento. Arquivos SQL são de instalação, nunca carregados pelo navegador. Não mover arquivos compartilhados sem analisar consumidores.

## 4. Versionamento
- MAJOR: mudança incompatível relevante.
- MINOR: nova funcionalidade compatível.
- PATCH: correções e pequenas melhorias.
- Atualizar URLs versionadas de arquivos modificados. A URL do documento do módulo também pode precisar de versão no mapa de rotas do Cockpit para impedir cache de HTML antigo.
- Confirmar a publicação do último commit em Actions e testar com cache renovado. Um commit verificado não comprova que o deploy foi bem-sucedido.
- Preferir um commit coerente com todos os arquivos de uma entrega.

## 5. Motor de guias do usuário

O motor compartilhado é carregado no HTML:

```html
<script src="../../assets/js/guide-pdf.js?v=1.2.0"></script>
```

No clique do botão, chamar `await CockpitGuidePDF.download('data/guia.json?v=VERSAO', {expectedVersion:'VERSAO'})`. Mostrar carregamento, tratar erro e permitir nova tentativa. A dependência jsPDF é carregada sob demanda; o motor reutiliza uma instância já disponível. O PDF é produzido no navegador, sem enviar o conteúdo do guia a um serviço remoto. A biblioteca, quando necessária, é obtida de uma CDN. O arquivo JSON deve estar na mesma origem.

### Schema v1
```json
{
  "schema_version": 1,
  "app": "Nome do módulo",
  "version": "1.0.0",
  "objetivo": "Finalidade em linguagem clara.",
  "secoes": [
    {
      "titulo": "Como utilizar",
      "texto": "Introdução opcional.",
      "passos": ["Primeiro passo.", "Segundo passo."],
      "dicas": ["Dica opcional."],
      "advertencias": ["Advertência opcional."]
    }
  ]
}
```

Campos obrigatórios: schema_version, app, version, objetivo, secoes não vazias; cada seção exige título e texto ou passos. Dicas e advertências são opcionais. O guia acompanha a versão funcional; uma mudança de interface que afete o uso requer revisão. Se não houver mudança de instruções, basta confirmar a validade e atualizar a versão. Não incluir dados reais de usuários, informações internas, credenciais ou capturas com informações pessoais. Preferir instruções curtas, títulos claros e ordem de uso.

O motor controla paginação A4, tipografia, listas, caixas de dica/atenção, cabeçalho, rodapé, data e versão. O PDF não precisa ser gerado nem armazenado no Git ou no banco. Validar o download, acentuação, quebra de página e conteúdo em mobile e desktop.

## 6. Critérios de aceite

Um módulo é implementado quando o código e documentação estão prontos. É tecnicamente validado quando os testes estáticos/funcionais aplicáveis passam; é concluído somente após validação real em produção ou homologação autorizada. Registrar explicitamente testes não realizados e limitações. Não declarar uma operação de banco testada se apenas houve análise estática.

## 7. Histórico do padrão
- 1.0.0: práticas consolidadas de Central PDF, Qualificação Técnica, Gerenciamento de Usuários e portal; guia JSON com motor compartilhado.

## 8. Manual de utilização — padrão 2.0

Substitui o guia de referência rápida quando o módulo tiver funcionalidades suficientes para exigir treinamento. O leitor presumido nunca utilizou o módulo. O manual é independente do README técnico e das notas de atualização.

- Explicar finalidade, acesso, interface, nomes reais dos controles, permissões em linguagem operacional, interpretação de resultados, procedimentos, exemplos, alertas e solução de problemas.
- Não mencionar infraestrutura, banco de dados, funções SQL, APIs, código, credenciais, identificadores técnicos ou dados pessoais no manual.
- Informações técnicas ficam exclusivamente no README. Notas de atualização resumem mudanças relevantes, sem duplicar o manual.
- Usar exemplos fictícios, sem orientar mudanças em produção durante treinamento. Incluir glossário e perguntas frequentes quando pertinentes.
- Atualizar a revisão do manual a cada alteração documental relevante. Preservar a versão funcional se não houver alterações de comportamento.
- Validar conteúdo, download, paginação, sumário, tema, compatibilidade mobile e desktop.

### Schema 2 (motor 1.2.0)

```json
{
  "schema_version": 2,
  "app": "Nome do módulo",
  "version": "1.0.0",
  "revisao_manual": "2.0",
  "objetivo": "Finalidade para o usuário.",
  "secoes": [
    {
      "titulo": "Primeiro acesso",
      "blocos": [
        {"tipo": "texto", "texto": "Apresentação."},
        {"tipo": "subtitulo", "texto": "Como acessar"},
        {"tipo": "passos", "itens": ["Primeiro passo.", "Segundo passo."]},
        {"tipo": "tabela", "linhas": [["Botão", "Finalidade"]]},
        {"tipo": "exemplo", "texto": "Situação fictícia."},
        {"tipo": "interface", "texto": "Localização do controle."},
        {"tipo": "dica", "texto": "Orientação."},
        {"tipo": "atencao", "texto": "Cuidado operacional."}
      ]
    }
  ]
}
```

Também aceita blocos de tipo lista, com itens. O sumário é calculado na geração, com números de páginas reais. O motor mantém compatibilidade com schema 1. Ilustrações por enquanto consistem em descrições e caixas de interface; não incorpora capturas externas. A logo é embutida no motor. Não é necessário armazenar PDFs gerados.

### Publicação

Preferir um único commit contendo motor, referências HTML e JSONs. Se publicar por pastas, publicar o motor primeiro, atualizar referências HTML e conferir a disponibilidade antes de substituir JSONs schema 1 por schema 2. Evitar que clientes antigos consumam o novo schema durante a transição. Manter versão funcional e revisão documental distintas.

- 1.1.0 do padrão: manuais completos, schema 2 e motor 1.2.0.

## 9. Novidades — componente compartilhado (motor 1.0.0)

Todos os módulos devem utilizar `assets/js/release-notes.js` e `assets/css/release-notes.css`. Proibida a duplicação da estrutura HTML ou dos estilos do modal. O padrão visual (motor 1.2.0) tem cabeçalho externo com ícone e versão abaixo do título, corpo sem cartão interno, ações de manual e confirmação verde-esmeralda em largura total.

Cada módulo mantém `data/novidades.json` com os campos app, version, novidades (lista de textos) e manual (data/guia.json). A versão deve permanecer consistente com a configuração do módulo e com o manual. Títulos de capítulos não devem ter numeração manual: o motor PDF já numera os capítulos.

Após inicialização autorizada, criar uma instância com CockpitReleaseNotes.create({moduleId,version,trigger,allowed}), associar o botão a open() e chamar check(). O callback allowed é obrigatório quando o módulo puder perder autorização sem recarregar a página. Em caso de bloqueio, chamar close(). O motor usa texto seguro, registra leitura por módulo e versão e permite reabertura manual. Não guarda dados pessoais. Introduções específicas permanecem separadas.

Publicar os assets compartilhados antes dos adaptadores. Não remover arquivos antigos até conferir que não existem referências. Testar abertura automática, fechamento, reabertura, geração do manual, falha de rede, tema claro/escuro e larguras de 320 e 390 px. Alterações puramente visuais não precisam gerar nova notificação.

### Visualização do manual (novidades 1.1.0 / guia 1.3.0)

O motor compartilhado disponibiliza Visualizar manual e Baixar PDF. O motor do guia gera um Blob e nome de arquivo através de generate(); save() baixa o mesmo documento e download() preserva a API anterior. O visualizador carrega PDF.js 4.10.38 sob demanda, apresenta uma página de cada vez e mantém o download disponível se a renderização falhar. Em telas pequenas ocupa a área inteira. Ao fechar, encerra a renderização e libera os recursos do documento. Não criar visualizadores locais. Testar com internet e também falha de carregamento do renderizador.
