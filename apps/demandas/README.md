# Gestão de Demandas — Cockpit Gestão

Versão 1.0.0 — primeira rodada do Fluxo de Melhorias 2.0.

## Finalidade
Acompanhar atividades, atribuir responsáveis, registrar ciência, prazos, conclusão, passos, lembretes e automações recorrentes. Relatórios individuais em PDF e Excel e notificações de ações.

## Estrutura
- index.html: interface e formulários.
- css/base.css: estilos existentes e ajustes gerais.
- css/mobile.css: adaptação até 850 px.
- js/main.js: consultas, filtros, regras preexistentes, edição e exportação.
- js/release-notes.js: adaptador do componente compartilhado.
- data/novidades.json e data/guia.json: conteúdo versionado.

## Integração
Aplicação filha do portal, com autenticação compartilhada, tema por mensagem e eventos de auditoria já existentes. Requer Tailwind, html2pdf, SheetJS e cliente Supabase já usados pelo módulo; motor compartilhado de novidades 1.2.0 e guia 1.3.0.

## Dados e segurança
Mantidas as tabelas existentes de demandas, passos, recorrências, perfis e histórico. Nenhuma alteração de schema ou política. A interface não substitui autorização de banco; conferir políticas efetivas antes de publicação. O filtro de acesso original continua baseado em nome e coordenação; recomenda-se futura migração para identificadores estáveis e revisão de RLS. As gravações múltiplas existentes não são transacionais. A edição agora bloqueia salvamento enquanto os passos não forem carregados com sucesso. Textos de cartões, notificações e relatórios são escapados. Não há dados pessoais ou credenciais na documentação.

## Filtros
A carga inicial continua limitada a 150 demandas ativas; concluídas e canceladas são consultadas sob demanda, sujeitas ao limite de respostas configurado no servidor. Busca e ordenação operam sobre os registros carregados, não sobre todo o banco. Prazo de hoje não é atraso.

## Instalação
Copiar apps/demandas preservando os caminhos, sem substituir os assets compartilhados. Confirmar presença dos motores centrais e autenticação. Após validar, remover o antigo apps/demandas/script.js se não houver referências. Para reversão restaurar o index.html e script.js anteriores juntos. Nenhum SQL necessário.

## Testes
Sintaxe JS, consistência de JSON e referências locais verificadas. Validar com perfis reais em homologação: criar/editar, passos, ciência, conclusão, recorrências, lembretes, exportações, notificações, tema e manual em desktop e celular. Sem acesso ao backend de produção nesta revisão.
