const supabase = window.supabaseClient;
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
function visualId(d) { const t = new Date(d.data_criacao); return 'REQ-'+t.getFullYear()+[t.getMonth()+1,t.getDate(),t.getHours(),t.getMinutes()].map(x=>String(x).padStart(2,'0')).join(''); }
function daysUntil(value) { if (!value) return null; const now=new Date(); const today=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()); return (Date.parse(value+'T00:00:00Z')-today)/86400000; }
const active = d => !['Concluído','Cancelado'].includes(d.status);


// Estado Global
let demandas = [];
window.tempSubDemandas = [];
let perfisUsuarios = [];
let currentUserCoord = '';
let isUserCoordManager = false;
const currentUserRole = sessionStorage.getItem('cockpit_user_role') || 'user';
const currentUserName = sessionStorage.getItem('cockpit_user_realname') || 'Usuário';
let recorrenciaEditandoId = null;
let subReady = false;
let subRequest = 0;
let historicoCarregado = false; 

// Listeners Base
document.addEventListener("DOMContentLoaded", initApp);
document.getElementById('search-input').addEventListener('input', renderDemandas);
document.getElementById('filter-status').addEventListener('change', async (e) => {
    // Se o usuário quer ver os concluídos e o banco ainda não os baixou
    if (['Concluído','Cancelado'].includes(e.target.value) && !historicoCarregado) {
        // Exibe o Toast para ele saber que o sistema está trabalhando
        if (typeof showToast === 'function') showToast("Carregando histórico completo...", "info");
        
        // Carrega todas as demandas da história
        await fetchDemandas(true); 
    } else {
        renderDemandas();
    }
});
document.getElementById('filter-prioridade').addEventListener('change', renderDemandas);
for (const id of ['filter-prazo','sort-demandas']) document.getElementById(id).addEventListener('change',renderDemandas);
document.getElementById('clear-filters').addEventListener('click',()=>{
  for(const id of ['search-input','filter-status','filter-prioridade','filter-prazo']) document.getElementById(id).value='';
  document.getElementById('sort-demandas').value='recente'; renderDemandas();
});

// Theme Listener do Cockpit
window.addEventListener("message", (e) => {
    if (e.data && e.data.type === "THEME_CHANGE") {
        document.documentElement.classList.toggle("dark", e.data.theme === "dark");
    }
});

async function initApp() {
    // 1. Carrega os usuários para o Select de "Atribuir a"
    await carregarUsuarios();
    
    // 2. Carrega as demandas respeitando o nível de acesso
    await fetchDemandas();

    // 3. Carrega as notificações antigas (se existirem)
    carregarNotificacoes()

    // 4. Carrega notificações realtime (via Supabase Realtime)
    configurarRealtimeNotificacoes();
    try { if ((await supabase.auth.getSession()).data.session) window.DemandasNews?.ready(); } catch(e) { console.warn('Novidades indisponíveis',e); }
}



async function carregarUsuarios() {
    const { data, error } = await supabase
        .from('profiles')
        .select('id, name, coordenacao, responsavel')
        .eq('status', 'ativo')
        .order('name');
        
    if (error) {
        console.error("Erro ao buscar usuários:", error);
        return;
    }

    perfisUsuarios = data;

    const myProfile = perfisUsuarios.find(u => u.name === currentUserName);
    if (myProfile) {
        currentUserCoord = myProfile.coordenacao || '';
        isUserCoordManager = myProfile.responsavel || false;
    }

    const select = document.getElementById('f-responsavel');
    const selectSub = document.getElementById('nova-sub-responsavel');
    const selectCoord = document.getElementById('f-coordenacao');
    const listaSetores = document.getElementById('lista-setores-sec');
    const listaResps = document.getElementById('lista-resps-sec');

    // 1. Limpa as opções e define estado de espera
    if(select) select.innerHTML = '<option value="">Selecione o setor principal primeiro</option>';
    if(selectSub) selectSub.innerHTML = '<option value="">Responsável</option>';
    if(selectCoord) selectCoord.innerHTML = '<option value="">Selecione o setor principal</option>';
    if(listaSetores) listaSetores.innerHTML = '';
    if(listaResps) listaResps.innerHTML = '<div class="p-2 text-xs text-slate-500">Selecione um setor adicional primeiro</div>';

    const coordUnicas = new Set();

    data.forEach(user => {
        // Apenas subdemandas carregam todos os usuários por padrão
        if(selectSub) selectSub.innerHTML += `<option value="${user.id}">${esc(user.name)}</option>`;
        
        if (user.coordenacao && user.coordenacao.trim() !== '' && user.coordenacao !== '-') {
            coordUnicas.add(user.coordenacao.trim());
        }
    });

    Array.from(coordUnicas).sort().forEach(coord => {
        if(selectCoord) selectCoord.innerHTML += `<option value="${esc(coord)}">${esc(coord)}</option>`;
        
        if (listaSetores) {
            // Adicionado "window.atualizarResponsaveisAdicionais()" no onchange
            listaSetores.innerHTML += `
                <label class="flex items-center gap-2 p-1.5 hover:bg-slate-100 dark:hover:bg-slate-700 rounded cursor-pointer transition-colors text-sm text-slate-700 dark:text-slate-200">
                    <input type="checkbox" value="${esc(coord)}" class="cb-setor rounded border-slate-300 text-blue-600 focus:ring-blue-500" onchange="atualizarLabelMultiplo('lista-setores-sec', 'btn-text-setores'); window.atualizarResponsaveisAdicionais()">
                    <span>${esc(coord)}</span>
                </label>
            `;
        }
    });

    // 2. Conecta o filtro automático ao Setor Principal
    if (selectCoord) {
        selectCoord.addEventListener('change', window.atualizarResponsaveisPrincipais);
    }
}

async function fetchDemandas(carregarTodas = ['Concluído','Cancelado'].includes(document.getElementById('filter-status').value)) {
    let query = supabase
        .from('demandas')
        .select('*')
        .order('data_criacao', { ascending: false });

    // LÓGICA DE LAZY LOADING: Traz apenas o que importa no dia a dia
    if (!carregarTodas) {
        query = query.neq('status', 'Concluído').neq('status', 'Cancelado').limit(150);
    }

    // Regra de Acesso: Usuário comum ou Responsável de Coordenação
    if (currentUserRole !== 'admin') {
        let stringFiltro = `solicitante_nome.eq."${currentUserName}",responsavel_nome.eq."${currentUserName}"`;
        
        // Se for responsável por uma coordenação, também vê todas daquela coordenação
        if (isUserCoordManager && currentUserCoord) {
            stringFiltro += `,coordenacao.eq."${currentUserCoord}"`;
        }
        
        query = query.or(stringFiltro);
    }

    const { data, error } = await query;

    if (error) {
        showToast("Erro ao carregar as demandas. Tente novamente.", "error");
        console.error(error);
        return;
    }

    demandas = data;
    historicoCarregado = carregarTodas;
    renderDemandas();
}

function toggleCampoConclusao() {
    const status = document.getElementById('f-status').value;
    const container = document.getElementById('container-conclusao');
    const campo = document.getElementById('f-resumo-conclusao');
    if (status === 'Concluído') {
        container.classList.remove('hidden');
        campo.required = true;
    } else {
        container.classList.add('hidden');
        campo.required = false;
    }
}
document.getElementById('f-status').addEventListener('change', toggleCampoConclusao);


function renderDemandas() {
    const grid = document.getElementById('demandas-grid');
    const termo = norm(document.getElementById('search-input').value);
    const statusFiltro = document.getElementById('filter-status').value;
    const prioridadeFiltro = document.getElementById('filter-prioridade').value;

    grid.innerHTML = '';

    const filtradas = demandas.filter(d => {
        const matchSearch = [d.titulo,d.id,visualId(d),d.responsavel_nome,d.solicitante_nome,d.responsavel_secundario_nome].some(v=>norm(v).includes(termo));
        const matchStatus = statusFiltro === "" ? active(d) : d.status === statusFiltro;
        const dias = daysUntil(d.prazo_limite);
        const filtro = document.getElementById('filter-prazo').value;
        const matchPrazo = !filtro || (filtro==='sem' && dias===null) || (active(d) && dias!==null && ((filtro==='atrasado' && dias<0)||(filtro==='hoje' && dias===0)||(filtro==='proximo' && dias>=0 && dias<=3)));
        const matchPrio = prioridadeFiltro === "" || d.prioridade === prioridadeFiltro;

        return matchSearch && matchStatus && matchPrio && matchPrazo;
    });

    const sort=document.getElementById('sort-demandas').value;
    const rank={'Urgente':4,'Alta':3,'Média':2,'Baixa':1};
    if(sort==='prazo') filtradas.sort((a,b)=>(daysUntil(a.prazo_limite)??Infinity)-(daysUntil(b.prazo_limite)??Infinity));
    if(sort==='prioridade') filtradas.sort((a,b)=>(rank[b.prioridade]||0)-(rank[a.prioridade]||0));
    document.getElementById('demandas-count').textContent=filtradas.length+' de '+demandas.length+' carregadas';
    if (filtradas.length === 0) {
        grid.innerHTML = `<div class="col-span-full p-8 text-center text-slate-500 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">Nenhuma demanda encontrada para os filtros atuais.</div>`;
        return;
    }

    filtradas.forEach(d => {
        const prazo = d.prazo_limite ? new Date(d.prazo_limite + 'T12:00:00Z').toLocaleDateString('pt-BR') : 'Sem prazo';
        const isAtrasado = active(d) && daysUntil(d.prazo_limite)!==null && daysUntil(d.prazo_limite)<0;
        
        const criacao = new Date(d.data_criacao);
        const idVisual = `REQ-${criacao.getFullYear()}${String(criacao.getMonth() + 1).padStart(2, '0')}${String(criacao.getDate()).padStart(2, '0')}${String(criacao.getHours()).padStart(2, '0')}${String(criacao.getMinutes()).padStart(2, '0')}`;
        
        const precisaDarCiente = (d.status === 'Pendente' && d.responsavel_nome === currentUserName);

        const statusColors = {
            'Pendente': 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
            'Em Andamento': 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
            'Concluído': 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
            'Cancelado': 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
        };
        const prioColors = {
            'Baixa': 'text-slate-500', 'Média': 'text-blue-500', 'Alta': 'text-orange-500', 'Urgente': 'text-red-600 font-bold'
        };

        // BOTÃO DE EXCLUIR APARECE APENAS PARA ADMIN
        const btnExcluir = currentUserRole === 'admin' ? `
            <button class="text-slate-400 hover:text-red-500 p-1 transition-colors" onclick="event.stopPropagation(); excluirDemanda('${d.id}')" title="Excluir (Admin)">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
            </button>
        ` : '';

        // NOVO: Botão de Editar visível para quem vê o card
        const btnEditar = `
            <button class="text-slate-400 hover:text-blue-500 p-1 transition-colors" onclick="event.stopPropagation(); abrirModalDemanda('${d.id}')" title="Editar Demanda">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"></path></svg>
            </button>
        `;

        const card = document.createElement('div');
        card.className = `demanda-card bg-white dark:bg-slate-900 p-5 rounded-xl border ${isAtrasado ? 'border-red-300 dark:border-red-800/50 shadow-[0_0_15px_rgba(239,68,68,0.1)]' : 'border-slate-200 dark:border-slate-800'} shadow-sm hover:shadow-md transition-shadow flex flex-col animate-fade-in cursor-pointer group`;
        
        // AGORA O CLIQUE NO CARD ABRE A VISUALIZAÇÃO
        card.onclick = () => abrirModalVisualizacao(d.id);
        card.tabIndex=0; card.addEventListener("keydown", e=>{if(e.target===card && ["Enter"," "].includes(e.key)){e.preventDefault();card.click();}}); 

        card.innerHTML = `
            <div class="flex justify-between items-start mb-2">
                <span class="text-xs font-mono font-bold text-slate-400 dark:text-slate-500">${idVisual}</span>
                <span class="text-[10px] uppercase font-bold tracking-widest ${prioColors[d.prioridade]}">${esc(d.prioridade)}</span>
            </div>
            
            <div class="flex justify-between items-start mb-3">
                <span class="px-2.5 py-1 rounded text-[10px] font-black uppercase tracking-wider ${statusColors[d.status]}">${esc(d.status)}</span>
            </div>
            
            <h3 class="font-bold text-slate-800 dark:text-white leading-tight mb-2 group-hover:text-blue-600 transition-colors">${esc(d.titulo)}</h3>
            <p class="text-xs text-slate-500 line-clamp-2 mb-4 flex-1">${esc(d.descricao || 'Sem descrição.')}</p>
            
            <div class="grid grid-cols-2 gap-2 text-xs border-t border-slate-200 dark:border-slate-800 pt-3">
                <div>
                    <p class="text-slate-400 uppercase text-[9px] font-bold">Solicitante</p>
                    <p class="font-medium text-slate-700 dark:text-slate-300 truncate" title="${esc(d.solicitante_nome)}">${esc(d.solicitante_nome)}</p>
                </div>
                <div>
                    <p class="text-slate-400 uppercase text-[9px] font-bold">Responsável</p>
                    <p class="font-medium text-slate-700 dark:text-slate-300 truncate" title="${esc(d.responsavel_nome || 'Não atribuído')}">${esc(d.responsavel_nome || 'Ninguém')}</p>
                </div>
            </div>
            
            <div class="mt-4 flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-3">
                <span class="text-xs ${isAtrasado ? 'text-red-500 font-bold' : 'text-slate-500'}">Prazo: ${prazo}</span>
                
                <!-- CONTAINER COM OS BOTÕES DE AÇÃO -->
                <div class="flex gap-1 bg-slate-50 dark:bg-slate-800/50 rounded-lg p-0.5 border border-slate-200 dark:border-slate-700">
                    ${btnEditar}
                    ${btnExcluir}
                </div>
            </div>
            
            ${precisaDarCiente ? `
                <div class="mt-3">
                <button onclick="event.stopPropagation(); solicitarCiente('${d.id}')" class="w-full py-2 bg-blue-50 hover:bg-blue-600 text-blue-600 hover:text-white dark:bg-blue-900/30 dark:text-blue-400 dark:hover:bg-blue-600 dark:hover:text-white font-bold rounded-lg transition-all text-xs uppercase tracking-wider shadow-sm">
                    Dar Ciente
                </button>
                </div>
            ` : ''}
        `;
        grid.appendChild(card);
    });
}

window.abrirModalDemanda = (id = null) => {
    const modal = document.getElementById('modal-demanda');
    const form = document.getElementById('form-demanda');
    const btnLembretes = document.getElementById('btn-config-lembretes');
    form.reset();
    subRequest++; subReady=!id; window.tempSubDemandas=[]; renderTempSubdemandas();
    document.getElementById('btn-save').disabled=!!id;
    document.getElementById('f-id').value = '';

    if (id) {
        const d = demandas.find(x => x.id === id);
        btnLembretes.classList.remove('hidden');
        btnLembretes.classList.add('flex');
        if (d) {
            if (d.responsavel_nome === currentUserName && !d.visualizado_em) {
                registrarVisualizacao(d);
            }
            document.getElementById('modal-title').textContent = 'Editar Demanda';
            document.getElementById('f-id').value = d.id;
            document.getElementById('f-titulo').value = d.titulo;
            document.getElementById('f-descricao').value = d.descricao;
            document.getElementById('f-status').value = d.status;
            document.getElementById('f-prioridade').value = d.prioridade;
            document.getElementById('f-prazo').value = d.prazo_limite || '';
            document.getElementById('f-obs').value = d.observacoes || '';
            
            // Atribui o setor e FORÇA A ATUALIZAÇÃO DA LISTA DE RESPONSÁVEIS
            document.getElementById('f-coordenacao').value = d.coordenacao || '';
            window.atualizarResponsaveisPrincipais();
            
            if(d.responsavel_id) document.getElementById('f-responsavel').value = d.responsavel_id;
            
            document.getElementById('f-resumo-conclusao').value = d.resumo_conclusao || ''; 

            // --- LÓGICA DE SETORES E RESPONSÁVEIS ADICIONAIS ---
            document.querySelectorAll('.cb-setor, .cb-resp').forEach(cb => cb.checked = false);

            if (d.setor_secundario) {
                const setores = d.setor_secundario.split(';');
                document.querySelectorAll('.cb-setor').forEach(cb => {
                    if (setores.includes(cb.value)) cb.checked = true;
                });
            }
            
            // FORÇA A ATUALIZAÇÃO DOS RESPONSÁVEIS ADICIONAIS ANTES DE MARCAR
            window.atualizarResponsaveisAdicionais();
            
            if (d.responsavel_secundario_id) {
                const resps = d.responsavel_secundario_id.split(';');
                document.querySelectorAll('.cb-resp').forEach(cb => {
                    if (resps.includes(cb.value)) cb.checked = true;
                });
            }

            if (typeof atualizarLabelMultiplo === 'function') {
                atualizarLabelMultiplo('lista-setores-sec', 'btn-text-setores');
                atualizarLabelMultiplo('lista-resps-sec', 'btn-text-resps');
            }

            carregarSubdemandas(id);

            document.getElementById('container-subdemandas').classList.remove('hidden');
        }
    } else {
        document.getElementById('modal-title').textContent = 'Nova Demanda';
        document.getElementById('container-subdemandas').classList.remove('hidden');
        btnLembretes.classList.add('hidden');
        btnLembretes.classList.remove('flex');
        
        document.querySelectorAll('.cb-setor, .cb-resp').forEach(cb => cb.checked = false);
        
        // Zera os filtros em Nova Demanda
        window.atualizarResponsaveisPrincipais();
        window.atualizarResponsaveisAdicionais();

        if (typeof atualizarLabelMultiplo === 'function') {
            atualizarLabelMultiplo('lista-setores-sec', 'btn-text-setores');
            atualizarLabelMultiplo('lista-resps-sec', 'btn-text-resps');
        }

        window.tempSubDemandas = [];
        renderTempSubdemandas();
    }

    toggleCampoConclusao();
    modal.classList.remove('hidden');
}

window.fecharModalDemanda = () => {
    subRequest++; subReady=false;
    document.getElementById('modal-demanda').classList.add('hidden');
    window.tempSubDemandas = []; // <--- Isso limpa a memória ao fechar!
};


window.salvarDemanda = async () => {
    if(!subReady) return showToast('Aguarde o carregamento dos passos ou reabra a demanda.', 'error');
    const btn = document.getElementById('btn-save');
    const originalText = btn.textContent;
    const id = document.getElementById('f-id').value; // Pegamos o ID aqui

    btn.textContent = 'Salvando...';
    btn.disabled = true;

    try {
        const respSelect = document.getElementById('f-responsavel');
        const respId = respSelect.value || null;
        const respNome = respSelect.value ? respSelect.options[respSelect.selectedIndex].text : null;

        // Capturando Múltiplos Setores (Checkboxes)
        const checkedSetores = Array.from(document.querySelectorAll('.cb-setor:checked'));
        const setorSecValores = checkedSetores.length > 0 ? checkedSetores.map(cb => cb.value).join(';') : null;

        // Capturando Múltiplos Responsáveis (Checkboxes)
        const checkedResps = Array.from(document.querySelectorAll('.cb-resp:checked'));
        const respSecIds = checkedResps.length > 0 ? checkedResps.map(cb => cb.value).join(';') : null;
        const respSecNomes = checkedResps.length > 0 ? checkedResps.map(cb => cb.getAttribute('data-name')).join(';') : null;

        const payload = {
            titulo: document.getElementById('f-titulo').value.trim(),
            descricao: document.getElementById('f-descricao').value.trim(),
            status: document.getElementById('f-status').value,
            prioridade: document.getElementById('f-prioridade').value,
            responsavel_id: respId,
            responsavel_nome: respNome,
            prazo_limite: document.getElementById('f-prazo').value || null,
            observacoes: document.getElementById('f-obs').value.trim(),
            coordenacao: document.getElementById('f-coordenacao').value.trim(), 
            data_atualizacao: new Date().toISOString(),
            setor_secundario: setorSecValores,
            responsavel_secundario_id: respSecIds,
            responsavel_secundario_nome: respSecNomes,
        };

        // --- NOVO: regras de conclusão ---
        const demandaExistente = id ? demandas.find(x => x.id === id) : null;
        const statusAnterior = demandaExistente ? demandaExistente.status : null;

        if (payload.status === 'Concluído') {
            const resumo = document.getElementById('f-resumo-conclusao').value.trim();
            if (!resumo) {
                showToast("Preencha o resumo da conclusão para salvar.", "error");
                btn.textContent = originalText;
                btn.disabled = false;
                return;
            }
            payload.resumo_conclusao = resumo;

            // Mantém a data original se já estava concluída; senão, marca agora
            payload.data_conclusao = (statusAnterior === 'Concluído' && demandaExistente.data_conclusao)
                ? demandaExistente.data_conclusao
                : new Date().toISOString().split('T')[0];
        } else {
            // Se foi reaberta (saiu de Concluído), limpa os campos de conclusão
            payload.resumo_conclusao = null;
            payload.data_conclusao = null;
        }

        if (!payload.titulo) throw new Error("O título é obrigatório.");

        let idFinal = id;

        // --- BLOCO ÚNICO DE SALVAMENTO ---
        if (!id) {
            // CRIANDO NOVA
            payload.solicitante_nome = currentUserName;
            const { data, error } = await supabase.from('demandas').insert([payload]).select();
            if (error) throw error;
            idFinal = data[0].id;

            // Log de atribuição
            if (respNome) {
                await supabase.from('demandas_logs').insert([{
                    demanda_id: idFinal,
                    ator_nome: currentUserName,
                    destinatario_nome: respNome,
                    mensagem: `Atribuiu uma nova demanda para você: "${payload.titulo}"`
                }]);
            }
        } else {
            // ATUALIZANDO EXISTENTE
            const { error } = await supabase.from('demandas').update(payload).eq('id', id);
            if (error) throw error;
        }

        // === NOVA LÓGICA DE NOTIFICAÇÃO PARA COORDENADORES ===
        if (payload.coordenacao) {
            // Encontra quem são os responsáveis pela coordenação desta demanda
            const coordManagers = perfisUsuarios.filter(u => 
                u.coordenacao === payload.coordenacao && 
                u.responsavel === true && 
                u.name !== currentUserName // Evita que o usuário notifique a si mesmo
            );

            if (coordManagers.length > 0) {
                const acaoTxt = !id ? "Nova demanda criada" : "Demanda atualizada";
                const logsManagers = coordManagers.map(manager => ({
                    demanda_id: idFinal,
                    ator_nome: currentUserName,
                    destinatario_nome: manager.name,
                    mensagem: `${acaoTxt} na sua coordenação (${payload.coordenacao}): "${payload.titulo}"`
                }));
                
                await supabase.from('demandas_logs').insert(logsManagers);
            }
        }

        // --- SINCRONIZAÇÃO DE SUBDEMANDAS (Lógica Upsert Separada) ---
        if (tempSubDemandas.length > 0) {
            
            // 1. Separa os itens em duas listas (Existentes vs Novos)
            const paraAtualizar = [];
            const paraInserir = [];

            tempSubDemandas.forEach(s => {
                const item = {
                    demanda_id: idFinal,
                    titulo: s.titulo,
                    prazo: s.prazo || null,
                    responsavel_id: s.responsavel_id || null,
                    responsavel_nome: s.responsavel_nome || null,
                    observacao: s.observacao || null,
                    data_atribuicao: s.data_atribuicao || null,
                    concluido: s.concluido || false
                };
                
                if (s.id) {
                    item.id = s.id;
                    paraAtualizar.push(item);
                } else {
                    paraInserir.push(item);
                }
            });

            // Cria a lista de IDs a serem protegidos da exclusão
            let idsAtuais = tempSubDemandas.filter(s => s.id).map(s => s.id);

            // 2. Envia as atualizações
            if (paraAtualizar.length > 0) {
                const { error: errUp } = await supabase.from('sub_demandas').upsert(paraAtualizar);
                if (errUp) throw new Error("Erro ao atualizar as subdemandas existentes.");
            }

            // 3. Envia os novos passos (AGORA COM .select() PARA PEGAR OS IDs)
            if (paraInserir.length > 0) {
                const { data: dadosInseridos, error: errIn } = await supabase.from('sub_demandas').insert(paraInserir).select();
                if (errIn) throw new Error("Erro ao inserir os novos passos.");
                
                // Protege os itens recém-criados adicionando seus novos IDs na lista de manter
                if (dadosInseridos) {
                    dadosInseridos.forEach(item => idsAtuais.push(item.id));
                }
            }

            // 4. Limpeza: Deleta apenas o que não está na lista protegida (idsAtuais)
            if (idsAtuais.length > 0) {
                await supabase.from('sub_demandas')
                    .delete()
                    .eq('demanda_id', idFinal)
                    .not('id', 'in', `(${idsAtuais.join(',')})`);
            } else {
                await supabase.from('sub_demandas').delete().eq('demanda_id', idFinal).not('id', 'is', null);
            }
            
        } else {
            // Se a lista está totalmente vazia, deleta tudo
            await supabase.from('sub_demandas').delete().eq('demanda_id', idFinal);
        }

        fecharModalDemanda();
        await fetchDemandas(); 
        showToast("Demanda salva com sucesso!");

        enviarLogAoPai(!id ? "CRIAR_DEMANDA" : "EDITAR_DEMANDA", {
            demanda_id: idFinal,
            titulo: payload.titulo,
            status: payload.status,
            responsavel: payload.responsavel_nome
        });

    } catch (err) {
        showToast(err.message || "Erro ao salvar a demanda.", "error");
        console.error(err);
    } finally {
        btn.textContent = originalText;
        btn.disabled = false;
    }
}

window.excluirDemanda = (id) => {
    if (currentUserRole !== 'admin') {
        showToast("Apenas administradores podem excluir.", "error");
        return;
    }

    abrirModalConfirmacao(
        "Excluir Demanda",
        "Tem certeza que deseja excluir esta demanda? Esta ação é definitiva e todos os logs associados também serão apagados.",
        "danger",
        async () => {
            const { error } = await supabase.from('demandas').delete().eq('id', id);
            if (error) {
                showToast("Erro ao excluir demanda.", "error");
                console.error(error);
            } else {
                showToast("Demanda excluída com sucesso.");
                enviarLogAoPai("EXCLUIR_DEMANDA", { demanda_id: id });
                await fetchDemandas();
            }
        }
    );
};

window.darCiente = async (idDemanda, solicitanteNome) => {
    // 1. Muda o status da demanda
    await supabase.from('demandas').update({ status: 'Em Andamento' }).eq('id', idDemanda);
    
    // 2. Dispara o Log para o Solicitante
    await supabase.from('demandas_logs').insert([{
        demanda_id: idDemanda,
        ator_nome: currentUserName,
        destinatario_nome: solicitanteNome, // Quem enviou vai receber o aviso
        mensagem: `Deu ciente e iniciou a demanda.`
    }]);

    await fetchDemandas();
    showToast("Ciente registrado com sucesso!");
};

window.carregarNotificacoes = async () => {
    // Busca logs onde o destinatário é o usuário logado
    const { data, error } = await supabase
        .from('demandas_logs')
        .select('*')
        .eq('destinatario_nome', currentUserName)
        .order('data_criacao', { ascending: false })
        .limit(20);

    if (error || !data) return;

    const lista = document.getElementById('lista-notificacoes');
    const badge = document.getElementById('badge-notificacoes');
    const nNaoLidas = data.filter(n => !n.lida).length;
    

    if (nNaoLidas > 0) {
        badge.textContent = nNaoLidas;
        badge.classList.remove('hidden');
    } else {
        badge.classList.add('hidden');
    }

    if (data.length === 0) {
        lista.innerHTML = '<p class="text-xs text-slate-400 text-center py-4">Sem notificações.</p>';
        return;
    }

    lista.innerHTML = data.map(n => `
        <div class="p-2 rounded-lg ${n.lida ? 'opacity-60' : 'bg-blue-50 dark:bg-slate-700/50'} text-xs">
            <p class="font-bold text-slate-800 dark:text-slate-200">${esc(n.ator_nome)}</p>
            <p class="text-slate-600 dark:text-slate-400">${esc(n.mensagem)}</p>
            <p class="text-[9px] text-slate-400 mt-1">${new Date(n.data_criacao).toLocaleString('pt-BR')}</p>
        </div>
    `).join('');


};

window.marcarNotificacoesLidas = async () => {
    await supabase.from('demandas_logs')
        .update({ lida: true })
        .eq('destinatario_nome', currentUserName)
        .eq('lida', false);
        
    carregarNotificacoes();
};

// ==========================================
// MÓDULO REALTIME: NOTIFICAÇÕES INSTANTÂNEAS
// ==========================================
window.configurarRealtimeNotificacoes = () => {
    const userName = sessionStorage.getItem('cockpit_user_realname');
    if (!userName) return;

    // Cria um canal de escuta exclusivo
    supabase
        .channel('notificacoes-demandas')
        .on(
            'postgres_changes',
            {
                event: 'INSERT', // Escuta apenas novas notificações
                schema: 'public',
                table: 'demandas_logs',
                filter: `destinatario_nome=eq.${userName}` // Filtro: Apenas as enviadas para mim
            },
            (payload) => {
                const novaNotificacao = payload.new;
                
                // 1. Atualizar o contador numérico (Badge) do sininho
                const badge = document.getElementById('badge-notificacoes');
                let count = parseInt(badge.textContent || '0');
                badge.textContent = count + 1;
                badge.classList.remove('hidden');
                
                // Animação para chamar a atenção
                badge.classList.add('animate-bounce');
                setTimeout(() => badge.classList.remove('animate-bounce'), 3000);

                // 2. Inserir a notificação visualmente no topo da lista do dropdown
                const lista = document.getElementById('lista-notificacoes');
                
                // Se a lista estiver vazia ou com a mensagem "Sem notificações", limpamos primeiro
                if (lista.innerHTML.includes('Sem notificações')) {
                    lista.innerHTML = '';
                }

                const notifHtml = `
                    <div class="p-2 rounded-lg bg-blue-50 dark:bg-slate-700 text-xs animate-fade-in border-l-2 border-blue-500 shadow-sm">
                        <p class="font-bold text-slate-800 dark:text-slate-200">${esc(novaNotificacao.ator_nome)}</p>
                        <p class="text-slate-600 dark:text-slate-300 mt-0.5">${esc(novaNotificacao.mensagem)}</p>
                        <p class="text-[9px] text-blue-500 mt-1 font-medium">Agora mesmo</p>
                    </div>
                `;
                
                // Insere no topo da lista
                lista.insertAdjacentHTML('afterbegin', notifHtml);

                // 3. Exibir o Toast no ecrã para aviso imediato
                if (typeof showToast === 'function') {
                    showToast(`Nova notificação de ${novaNotificacao.ator_nome}`);
                }
            }
        )
        .subscribe((status) => {
            if (status === 'SUBSCRIBED') {
                console.log("Conectado ao canal de notificações em tempo real.");
            }
        });


};

window.registrarVisualizacao = async (demanda) => {
    const agora = new Date().toISOString();
    
    // 1. Atualiza a demanda marcando a data de visualização
    const { error } = await supabase
        .from('demandas')
        .update({ visualizado_em: agora })
        .eq('id', demanda.id);

    if (!error) {
        // 2. Dispara a notificação para o solicitante saber que foi lido
        // Só notifica se quem está abrindo não for a mesma pessoa que criou
        if (demanda.solicitante_nome !== currentUserName) {
            await supabase.from('demandas_logs').insert([{
                demanda_id: demanda.id,
                ator_nome: currentUserName,
                destinatario_nome: demanda.solicitante_nome,
                mensagem: `Visualizou a demanda "${demanda.titulo}" pela primeira vez.`
            }]);
        }

        // 3. Atualiza o objeto local para não disparar novamente se ele abrir e fechar o modal hoje
        demanda.visualizado_em = agora;
    }
};

// --- MOTOR DE TOASTS (Substitui os alerts simples) ---
window.showToast = (message, type = 'success') => {
    const container = document.getElementById('toast-container');
    if (!container) return;
    
    const toast = document.createElement('div');
    const colors = type === 'success' ? 'bg-emerald-500 border-emerald-600' : (type === 'error' ? 'bg-red-500 border-red-600' : 'bg-blue-500 border-blue-600');
    const icon = type === 'success' ? '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path>' : '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>';

    toast.className = `flex items-center gap-3 px-4 py-3 rounded-lg shadow-xl text-white text-sm font-bold animate-fade-in border-b-4 ${colors}`;
    toast.innerHTML = `<svg class="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">${icon}</svg> <span>${esc(message)}</span>`;
    
    container.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(10px)';
        toast.style.transition = 'all 0.3s ease';
        setTimeout(() => toast.remove(), 300);
    }, 3500);
};

// --- MOTOR DE MODAL DE CONFIRMAÇÃO ---
window.abrirModalConfirmacao = (titulo, mensagem, tipo, acaoConfirmar) => {
    document.getElementById('confirm-title').textContent = titulo;
    document.getElementById('confirm-message').textContent = mensagem;
    
    const icon = document.getElementById('confirm-icon');
    const btn = document.getElementById('btn-confirm-action');
    
    if (tipo === 'danger') {
        icon.className = 'w-12 h-12 rounded-full flex items-center justify-center shrink-0 bg-red-100 text-red-600 dark:bg-red-900/30';
        icon.innerHTML = '<svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg>';
        btn.className = 'px-5 py-2 text-white font-bold rounded-lg transition-colors text-sm shadow-md bg-red-600 hover:bg-red-700';
    } else {
        icon.className = 'w-12 h-12 rounded-full flex items-center justify-center shrink-0 bg-blue-100 text-blue-600 dark:bg-blue-900/30';
        icon.innerHTML = '<svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>';
        btn.className = 'px-5 py-2 text-white font-bold rounded-lg transition-colors text-sm shadow-md bg-blue-600 hover:bg-blue-700';
    }

    btn.onclick = () => {
        acaoConfirmar();
        fecharModalConfirmacao();
    };

    document.getElementById('modal-confirmacao').classList.remove('hidden');
};

window.fecharModalConfirmacao = () => document.getElementById('modal-confirmacao').classList.add('hidden');

// --- NOVO "DAR CIENTE" COM MODAL ---
window.solicitarCiente = (idDemanda, solicitanteNome) => {
    solicitanteNome = solicitanteNome || demandas.find(d=>d.id===idDemanda)?.solicitante_nome;
    if(!solicitanteNome) return showToast('Solicitante não encontrado.', 'error');
    abrirModalConfirmacao(
        "Iniciar Demanda",
        `Ao confirmar, a demanda mudará para "Em Andamento" e o solicitante (${solicitanteNome}) receberá uma notificação de que o trabalho foi iniciado. Deseja prosseguir?`,
        "info",
        async () => {
            await supabase.from('demandas').update({ status: 'Em Andamento' }).eq('id', idDemanda);
            
            await supabase.from('demandas_logs').insert([{
                demanda_id: idDemanda,
                ator_nome: currentUserName,
                destinatario_nome: solicitanteNome,
                mensagem: `Aceitou e iniciou o andamento da demanda.`
            }]);

            await fetchDemandas();
            showToast("Demanda iniciada e solicitante notificado!");
        }
    );
};

// Carrega do banco para a memória apenas ao abrir o modal
async function carregarSubdemandas(demandaId) {
    const token=++subRequest;
    subReady=false;
    document.getElementById('btn-save').disabled=true;
    document.getElementById('lista-subdemandas').textContent='Carregando passos…';
    try {
        const {data,error}=await supabase.from('sub_demandas').select('*').eq('demanda_id',demandaId);
        if(token!==subRequest)return;
        if(error)throw error;
        window.tempSubDemandas=data||[];
        subReady=true;
        document.getElementById('btn-save').disabled=false;
        renderTempSubdemandas();
    } catch(e) {
        if(token!==subRequest)return;
        document.getElementById('lista-subdemandas').textContent='Não foi possível carregar os passos. Feche e reabra a demanda.';
        showToast('Falha ao carregar passos. Salvamento bloqueado para protegê-los.','error');
    }
}

// Apenas adiciona ao array, sem salvar no banco agora
window.adicionarSubdemanda = () => {
    if(!subReady)return showToast('Aguarde o carregamento dos passos.', 'error');
    const titulo = document.getElementById('nova-sub-titulo').value;
    const prazo = document.getElementById('nova-sub-prazo').value;
    const atribuicao = document.getElementById('nova-sub-atribuicao').value; // Novo
    const selectResp = document.getElementById('nova-sub-responsavel');
    const observacao = document.getElementById('nova-sub-obs').value; 
    
    const respId = selectResp.value || null;
    const respNome = selectResp.value ? selectResp.options[selectResp.selectedIndex].text : null;

    if (!titulo) return showToast("Digite o título do passo", "error");

    tempSubDemandas.push({ 
        titulo, 
        prazo: prazo || null,
        data_atribuicao: atribuicao || null, // Novo
        responsavel_id: respId,      
        responsavel_nome: respNome,  
        observacao: observacao || null, 
        concluido: false 
    });
    
    document.getElementById('nova-sub-titulo').value = '';
    document.getElementById('nova-sub-prazo').value = '';
    document.getElementById('nova-sub-atribuicao').value = '';
    document.getElementById('nova-sub-obs').value = '';
    selectResp.value = '';
    
    renderTempSubdemandas();
};

// Renderiza a interface a partir da memória (Agora anexada ao window)
window.renderTempSubdemandas = () => {
    const lista = document.getElementById('lista-subdemandas');
    lista.innerHTML = window.tempSubDemandas.map((s, index) => `
        <div class="flex flex-col gap-1 p-2 bg-slate-50 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">
            <div class="flex items-center gap-2">
                <input type="checkbox" ${s.concluido ? 'checked' : ''} onchange="window.tempSubDemandas[${index}].concluido = this.checked">
                <span class="flex-1 text-xs font-bold ${s.concluido ? 'line-through text-slate-400' : 'text-slate-700 dark:text-slate-200'}">${esc(s.titulo)}</span>
                <span class="text-[10px] text-slate-500" title="Data de Atribuição">Atr: ${s.data_atribuicao ? new Date(s.data_atribuicao + 'T12:00:00Z').toLocaleDateString('pt-BR') : '-'}</span>
                <span class="text-[10px] font-bold ${window.analisarPrazo(s.prazo).tailwind}" title="Prazo">Prz: ${s.prazo ? new Date(s.prazo + 'T12:00:00Z').toLocaleDateString('pt-BR') : '-'}</span>
                <span class="text-[10px] bg-blue-100 dark:bg-blue-800 text-blue-800 dark:text-blue-100 px-1.5 py-0.5 rounded truncate max-w-[80px]">${esc(s.responsavel_nome || '')}</span>
                
                <!-- Ícone de Mais (+) para abrir Modal de Observação -->
                <button type="button" onclick="window.abrirModalObsSub(${index})" class="text-blue-500 hover:text-blue-700 hover:bg-blue-100 dark:hover:bg-slate-700 p-1 rounded transition-colors" title="Adicionar/Editar Observação">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"></path></svg>
                </button>

                <!-- Ícone de Lixeira (Corrigido com window.renderTempSubdemandas) -->
                <button type="button" onclick="window.tempSubDemandas.splice(${index}, 1); window.renderTempSubdemandas()" class="text-red-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-slate-700 p-1 rounded transition-colors" title="Remover Passo">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                </button>
            </div>
            
            <!-- Observação: Truncada para 1 linha, expande ao clicar -->
            ${s.observacao ? `
                <div class="mt-1 ml-6 pl-2 border-l-2 border-blue-300 dark:border-blue-700 text-[10px] text-slate-500 cursor-pointer hover:text-slate-700 dark:hover:text-slate-300 transition-colors" 
                     onclick="this.querySelector('p').classList.toggle('line-clamp-1')" title="Clique para expandir/recolher">
                    <p class="line-clamp-1 italic whitespace-pre-wrap">${esc(s.observacao)}</p>
                </div>
            ` : ''}
        </div>
    `).join('');
};

// 3. Marcar como concluído
window.toggleSubdemanda = async (id, status) => {
    await supabase.from('sub_demandas').update({ concluido: status }).eq('id', id);
    // Atualiza a lista visualmente
    carregarSubdemandas(document.getElementById('f-id').value);
};

window.abrirModalVisualizacao = async (id) => {
    const d = demandas.find(x => x.id === id);
    if (!d) return;

    // Dispara a leitura se for o responsável
    if (d.responsavel_nome === currentUserName && !d.visualizado_em) {
        registrarVisualizacao(d);
    }

    // Preenche dados principais
    document.getElementById('vis-titulo').textContent = d.titulo;
    document.getElementById('vis-solicitante').textContent = d.solicitante_nome;
    
    document.getElementById('vis-descricao').textContent = d.descricao || 'Nenhuma descrição detalhada fornecida.';
    document.getElementById('vis-obs').textContent = d.observacoes || 'Nenhuma observação registrada.';
    
    document.getElementById('vis-coordenacao').innerHTML = `
        <span class="font-bold">${esc(d.coordenacao || '-')}</span>
        ${d.setor_secundario ? `<br>${d.setor_secundario.split(';').map(esc).join('<br>')}` : ''}
    `;

    document.getElementById('vis-responsavel').innerHTML = `
        <span class="font-bold">${esc(d.responsavel_nome || '-')}</span>
        ${d.responsavel_secundario_nome ? `<br>${d.responsavel_secundario_nome.split(';').map(esc).join('<br>')}` : ''}
    `;

    const statusPrazo = window.analisarPrazo(d.prazo_limite);
    document.getElementById('vis-prazo').innerHTML = `
        <span class="${statusPrazo.tailwind} font-bold">${d.prazo_limite ? new Date(d.prazo_limite + 'T12:00:00Z').toLocaleDateString('pt-BR') : 'Sem prazo'}</span>
    `;
    
    document.getElementById('btn-vis-pdf').disabled=true;
    document.getElementById('btn-vis-excel').disabled=true;

    // Cores dinâmicas para Status e Prioridade
    const statusEl = document.getElementById('vis-status');
    statusEl.textContent = d.status;
    statusEl.className = `inline-block mt-1 px-2.5 py-1 rounded text-[10px] font-black uppercase tracking-wider ${
        d.status === 'Pendente' ? 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300' :
        d.status === 'Em Andamento' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-400' :
        d.status === 'Concluído' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-400' :
        'bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-400'
    }`;

    const prioColors = {
        'Baixa': 'text-slate-500', 'Média': 'text-blue-500', 'Alta': 'text-orange-500', 'Urgente': 'text-red-600 font-bold'
    };
    document.getElementById('vis-prioridade').textContent = d.prioridade;
    document.getElementById('vis-prioridade').className = `font-medium text-sm ${prioColors[d.prioridade]}`;

    // Conectar botão de edição
    document.getElementById('btn-vis-editar').onclick = () => {
        fecharModalVisualizacao();
        abrirModalDemanda(d.id);
    };

    // Buscar e renderizar Subdemandas (Apenas visualização)
    const listaSub = document.getElementById('vis-subdemandas');
    listaSub.innerHTML = '<p class="text-xs text-slate-400 animate-pulse">Carregando passos...</p>';
    
    const { data, error } = await supabase.from('sub_demandas').select('*').eq('demanda_id', id);
    if(error){listaSub.textContent='Não foi possível carregar os passos.'; return showToast('Falha ao carregar passos.', 'error');}
    
    document.getElementById('btn-vis-pdf').onclick = () => exportarDemandaPDF(d, data);
    document.getElementById('btn-vis-excel').onclick = () => exportarDemandaExcel(d, data);
    document.getElementById('btn-vis-pdf').disabled=false;
    document.getElementById('btn-vis-excel').disabled=false;
    if (!data || data.length === 0) {
        listaSub.innerHTML = '<p class="text-xs text-slate-500 italic p-3 bg-slate-50 dark:bg-slate-900/50 rounded-lg">Nenhum passo cadastrado para esta demanda.</p>';
    } else {
        listaSub.innerHTML = data.map(s => {
            const atribFmt = s.data_atribuicao ? new Date(s.data_atribuicao + 'T12:00:00Z').toLocaleDateString('pt-BR') : '-';
            const prazoFmt = s.prazo ? new Date(s.prazo + 'T12:00:00Z').toLocaleDateString('pt-BR') : '-';
            const corPrazo = window.analisarPrazo(s.prazo).tailwind;

            return `
                <div class="flex flex-col gap-2 p-3 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm">
                    <div class="flex items-center gap-3">
                        <div class="w-5 h-5 rounded flex shrink-0 items-center justify-center ${s.concluido ? 'bg-emerald-500 text-white border-emerald-500' : 'bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-transparent'}">
                            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path></svg>
                        </div>
                        
                        <span class="flex-1 text-sm ${s.concluido ? 'line-through text-slate-400 dark:text-slate-500' : 'text-slate-700 dark:text-slate-200 font-medium'}">
                            ${esc(s.titulo)}
                        </span>
                        
                        <div class="flex flex-col items-end gap-1">
                            <span class="text-[9px] text-slate-400">Atribuído: ${atribFmt}</span>
                            <span class="text-[10px] ${corPrazo} flex items-center gap-1 font-bold">Prazo: ${prazoFmt}</span>
                            <span class="text-[10px] bg-blue-50 border border-blue-100 dark:border-blue-900/30 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400 px-2 py-0.5 rounded-full font-bold truncate max-w-[120px]">
                                ${esc(s.responsavel_nome || 'Sem resp.')}
                            </span>
                        </div>
                    </div>
                    
                    ${s.observacao ? `
                        <div class="ml-8 mt-1 p-2.5 bg-yellow-50/60 dark:bg-yellow-900/10 rounded-md border border-yellow-200/60 dark:border-yellow-900/30">
                            <p class="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap">${esc(s.observacao)}</p>
                        </div>
                    ` : ''}
                </div>
            `;
        }).join('');
    }

    // Exibe o modal
    document.getElementById('modal-visualizacao').classList.remove('hidden');
};

window.fecharModalVisualizacao = () => {
    document.getElementById('modal-visualizacao').classList.add('hidden');
};

// Adicione estas funções no final do seu script.js

window.abrirModalRecorrencias = () => {
    document.getElementById('modal-recorrencias').classList.remove('hidden');
    
    // Como os usuários já foram carregados no initApp() na variável global 'perfisUsuarios',
    // nós só precisamos popular o select novo aqui:
    const selectResp = document.getElementById('r-responsavel');
    selectResp.innerHTML = '<option value="">Sem atribuição automática</option>';
    
    perfisUsuarios.forEach(user => {
        selectResp.innerHTML += `<option value="${user.id}">${esc(user.name)}</option>`;
    });

    
    alternarCampoDia();
    carregarRecorrencias();
};

window.carregarRecorrencias = async () => {
    const lista = document.getElementById('lista-recorrencias');
    lista.innerHTML = '<p class="text-xs text-slate-500">Carregando...</p>';

    const { data, error } = await supabase
        .from('demandas_recorrentes')
        .select('*')
        .order('data_criacao', { ascending: false });

    if (error) {
        lista.innerHTML = '<p class="text-xs text-red-500">Erro ao carregar automações.</p>';
        return;
    }

    if (data.length === 0) {
        lista.innerHTML = '<p class="text-xs text-slate-500 italic">Nenhuma automação cadastrada.</p>';
        return;
    }

    lista.innerHTML = data.map(r => `
        <div class="p-3 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700 flex justify-between items-center">
            <div>
                <p class="font-bold text-sm text-slate-800 dark:text-white line-clamp-1" title="${esc(r.titulo)}">${esc(r.titulo)}</p>
                    <p class="text-[10px] text-slate-500 mt-1 uppercase font-bold tracking-wider">
                        ${r.frequencia} • ${(() => {
                            if (r.frequencia === 'Mensal') return `Todo dia ${r.dia_geracao}`;
                            const dias = {1: 'Segunda-feira', 2: 'Terça-feira', 3: 'Quarta-feira', 4: 'Quinta-feira', 5: 'Sexta-feira', 6: 'Sábado', 7: 'Domingo'};
                            return `Toda ${dias[r.dia_geracao]}`;
                        })()} • Prazo: ${r.prazo_dias} dia(s)
                    </p>
            </div>
            <div class="flex gap-2">
                <button onclick="editarRecorrencia('${r.id}')" class="text-slate-400 hover:text-blue-500 p-1" title="Editar">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"></path></svg>
                </button>
                <button onclick="alternarStatusRecorrencia('${r.id}', ${!r.ativo})" class="text-[10px] px-2 py-1 rounded font-bold ${r.ativo ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-500'}">
                    ${r.ativo ? 'Ativo' : 'Pausado'}
                </button>
                <button onclick="excluirRecorrencia('${r.id}')" class="text-slate-400 hover:text-red-500 p-1">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                </button>
            </div>
        </div>
    `).join('');
};

window.alternarCampoDia = () => {
    const freq = document.getElementById('r-frequencia').value;
    if (freq === 'Mensal') {
        document.getElementById('container-mensal').classList.remove('hidden');
        document.getElementById('container-semanal').classList.add('hidden');
    } else {
        document.getElementById('container-mensal').classList.add('hidden');
        document.getElementById('container-semanal').classList.remove('hidden');
    }
};

window.salvarRecorrencia = async () => {
    const titulo = document.getElementById('r-titulo').value.trim();
    const descricao = document.getElementById('r-descricao').value.trim();
    const frequencia = document.getElementById('r-frequencia').value;
    const prazoDias = document.getElementById('r-prazo-dias').value;

    let dia;
    if (frequencia === 'Mensal') {
        dia = document.getElementById('r-dia-mensal').value;
    } else {
        dia = document.getElementById('r-dia-semanal').value;
    }

    const selectResp = document.getElementById('r-responsavel');
    const respId = selectResp.value || null;
    const respNome = selectResp.value ? selectResp.options[selectResp.selectedIndex].text : null;

    if (!titulo || !dia) {
        showToast("Preencha o título e o dia de geração.", "error");
        return;
    }
    if (!prazoDias || parseInt(prazoDias) < 1) {
        showToast("Informe o prazo em dias para conclusão da demanda.", "error");
        return;
    }

    const payload = {
        titulo: titulo,
        descricao: descricao,
        frequencia: frequencia,
        dia_geracao: parseInt(dia),
        prazo_dias: parseInt(prazoDias),
        responsavel_id: respId,
        responsavel_nome: respNome,
        coordenacao: currentUserCoord
    };

    let error;

    if (recorrenciaEditandoId) {
        // MODO EDIÇÃO: mantém o campo "ativo" como estava, não sobrescreve
        ({ error } = await supabase.from('demandas_recorrentes').update(payload).eq('id', recorrenciaEditandoId));
    } else {
        // MODO CRIAÇÃO
        payload.ativo = true;
        ({ error } = await supabase.from('demandas_recorrentes').insert([payload]));
    }

    if (error) {
        showToast(recorrenciaEditandoId ? "Erro ao atualizar automação." : "Erro ao criar automação.", "error");
        console.error(error);
    } else {
        showToast(recorrenciaEditandoId ? "Automação atualizada com sucesso!" : "Automação criada com sucesso!");
        enviarLogAoPai(recorrenciaEditandoId ? "EDITAR_AUTOMACAO" : "CRIAR_AUTOMACAO", { 
            titulo: payload.titulo, 
            frequencia: payload.frequencia 
        });
        resetarFormularioRecorrencia();
        carregarRecorrencias();
    }
};

window.alternarStatusRecorrencia = async (id, novoStatus) => {
    await supabase.from('demandas_recorrentes').update({ ativo: novoStatus }).eq('id', id);
    enviarLogAoPai("ALTERAR_STATUS_AUTOMACAO", { automacao_id: id, status: novoStatus ? 'Ativo' : 'Pausado' });
    carregarRecorrencias();
};

window.excluirRecorrencia = (id) => {
    abrirModalConfirmacao(
        "Excluir Automação",
        "Tem certeza que deseja excluir esta automação? As demandas já geradas não serão afetadas, mas o sistema deixará de gerar novas.",
        "danger",
        async () => {
            const { error } = await supabase.from('demandas_recorrentes').delete().eq('id', id);
            
            if (error) {
                showToast("Erro ao excluir automação.", "error");
                console.error(error);
            } else {
                showToast("Automação excluída com sucesso!");
                enviarLogAoPai("EXCLUIR_AUTOMACAO", { automacao_id: id });
                carregarRecorrencias();
            }
        }
    );
};

window.resetarFormularioRecorrencia = () => {
    document.getElementById('form-recorrencia').reset();
    document.getElementById('r-frequencia').value = 'Mensal';
    alternarCampoDia();
    recorrenciaEditandoId = null;

    const btnSalvar = document.querySelector('#form-recorrencia button[onclick="salvarRecorrencia()"]');
    btnSalvar.textContent = 'Salvar Automação';
    document.querySelector('#form-recorrencia h4').textContent = 'Criar Nova Automação';
};

window.editarRecorrencia = (id) => {
    // Como já temos os dados carregados em memória via carregarRecorrencias,
    // buscamos novamente do banco para garantir dados atualizados
    supabase.from('demandas_recorrentes').select('*').eq('id', id).single()
        .then(({ data: r, error }) => {
            if (error || !r) {
                showToast("Erro ao carregar automação para edição.", "error");
                return;
            }

            recorrenciaEditandoId = r.id;

            document.getElementById('r-titulo').value = r.titulo || '';
            document.getElementById('r-descricao').value = r.descricao || '';
            document.getElementById('r-frequencia').value = r.frequencia;
            document.getElementById('r-prazo-dias').value = r.prazo_dias || '';
            document.getElementById('r-responsavel').value = r.responsavel_id || '';

            alternarCampoDia();

            if (r.frequencia === 'Mensal') {
                document.getElementById('r-dia-mensal').value = r.dia_geracao;
            } else {
                document.getElementById('r-dia-semanal').value = r.dia_geracao;
            }

            // Ajusta o botão e o título do formulário para indicar modo edição
            const btnSalvar = document.querySelector('#form-recorrencia button[onclick="salvarRecorrencia()"]');
            btnSalvar.textContent = 'Atualizar Automação';
            document.querySelector('#form-recorrencia h4').textContent = 'Editando Automação';

            // Rola até o formulário (útil em telas menores)
            document.getElementById('form-recorrencia').scrollIntoView({ behavior: 'smooth' });
        });
};

// Funções do Modal de Observação de Subdemanda
window.abrirModalObsSub = (index) => {
    const obsAtual = window.tempSubDemandas[index].observacao || '';
    document.getElementById('sub-obs-index').value = index;
    document.getElementById('sub-obs-texto').value = obsAtual;
    document.getElementById('modal-sub-obs').classList.remove('hidden');
    document.getElementById('sub-obs-texto').focus();
};

window.fecharModalObsSub = () => {
    document.getElementById('modal-sub-obs').classList.add('hidden');
};

window.salvarObsSub = () => {
    const index = document.getElementById('sub-obs-index').value;
    const texto = document.getElementById('sub-obs-texto').value.trim();
    window.tempSubDemandas[index].observacao = texto || null;
    fecharModalObsSub();
    renderTempSubdemandas(); // Atualiza a tela para mostrar o texto inserido
};

window.exportarDemandaExcel = (demanda, subdemandas) => {
    // Cria uma estrutura de linhas (Array de Arrays) para montar um relatório visual em uma única aba
    const linhas = [
        ["RELATÓRIO INDIVIDUAL DE DEMANDA"],
        [], // Linha em branco
        ["INFORMAÇÕES GERAIS"],
        ["Título", demanda.titulo],
        ["Status", demanda.status],
        ["Prioridade", demanda.prioridade],
        ["Coordenação", demanda.coordenacao || "-"],
        ["Solicitante", demanda.solicitante_nome],
        ["Responsável", demanda.responsavel_nome || "Sem atribuição"],
        ["Prazo Limite", demanda.prazo_limite ? new Date(demanda.prazo_limite + 'T12:00:00Z').toLocaleDateString('pt-BR') : "-"],
        ["Descrição", demanda.descricao || "-"],
        ["Observações Gerais", demanda.observacoes || "-"],
        ["Resumo da Conclusão", demanda.resumo_conclusao || "-"],
        [], // Linha em branco
        ["PASSOS E SUBDEMANDAS"],
        ["Título do Passo", "Responsável", "Prazo", "Status", "Observação"] // Cabeçalho da tabela de passos
    ];

    // Adiciona os passos abaixo do cabeçalho
    if (subdemandas && subdemandas.length > 0) {
        subdemandas.forEach(s => {
            linhas.push([
                s.titulo,
                s.responsavel_nome || "-",
                s.prazo ? new Date(s.prazo + 'T12:00:00Z').toLocaleDateString('pt-BR') : "-",
                s.concluido ? "Concluído" : "Pendente",
                s.observacao || "-"
            ]);
        });
    } else {
        linhas.push(["Nenhum passo cadastrado para esta demanda.", "", "", "", ""]);
    }

    // Cria a planilha e injeta as linhas
    const ws = XLSX.utils.aoa_to_sheet(linhas);

    // Ajusta a largura das colunas para facilitar a leitura no Excel
    ws['!cols'] = [
        { wch: 30 }, // Coluna A (Título do Passo / Chaves)
        { wch: 30 }, // Coluna B (Responsável / Valores)
        { wch: 15 }, // Coluna C (Prazo)
        { wch: 15 }, // Coluna D (Status)
        { wch: 60 }  // Coluna E (Observação)
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Relatório da Demanda");

    // Formata o nome do arquivo e dispara o download
    const nomeArquivo = `Demanda_${demanda.titulo.substring(0, 20).replace(/[^a-zA-Z0-9]/g, '_')}.xlsx`;
    XLSX.writeFile(wb, nomeArquivo);
    showToast("Relatório Excel gerado com sucesso!");
    enviarLogAoPai("EXPORTAR_DEMANDA", { formato: "Excel", demanda_id: demanda.id });
};

window.analisarPrazo = (dataStr) => {
    if (!dataStr) return { tailwind: 'text-slate-400', hex: '#94a3b8', label: 'Sem prazo' };
    
    const diffDias = daysUntil(dataStr);
    
    if (diffDias < 0) return { tailwind: 'text-red-600 font-black', hex: '#dc2626', label: 'Atrasado' };
    if (diffDias <= 3) return { tailwind: 'text-orange-500 font-bold', hex: '#f97316', label: 'Urgente' };
    return { tailwind: 'text-emerald-600 font-medium', hex: '#059669', label: 'No Prazo' };
};

window.exportarDemandaPDF = (demanda, subdemandas) => {
    const divExport = document.createElement('div');
    divExport.style.padding = '30px';
    divExport.style.fontFamily = 'Arial, sans-serif';
    divExport.style.color = '#333';
    
    const corPrincipal = window.analisarPrazo(demanda.prazo_limite).hex;

    let htmlContent = `
        <h2 style="color: #1e293b; border-bottom: 2px solid #e2e8f0; padding-bottom: 10px;">Relatório de Demanda</h2>
        <p><strong>Título:</strong> ${esc(demanda.titulo)}</p>
        <div style="display: flex; gap: 20px; margin-bottom: 15px;">
            <p><strong>Status:</strong> ${esc(demanda.status)}</p>
            <p><strong>Prioridade:</strong> ${esc(demanda.prioridade)}</p>
            <p><strong>Setor(es):</strong> ${esc(demanda.coordenacao || '-')} ${demanda.setor_secundario ? ', ' + demanda.setor_secundario.split(';').map(esc).join(', ') : ''}</p>
        </div>
        <div style="display: flex; gap: 20px; margin-bottom: 20px;">
            <p><strong>Solicitante:</strong> ${esc(demanda.solicitante_nome)}</p>
            <p><strong>Responsável(eis):</strong> ${esc(demanda.responsavel_nome || '-')} ${demanda.responsavel_secundario_nome ? ', ' + demanda.responsavel_secundario_nome.split(';').map(esc).join(', ') : ''}</p>
            <p><strong>Prazo Limite:</strong> <span style="color: ${corPrincipal}; font-weight: bold;">${demanda.prazo_limite ? new Date(demanda.prazo_limite + 'T12:00:00Z').toLocaleDateString('pt-BR') : '-'}</span></p>
        </div>
        
        <h4 style="margin-bottom: 5px;">Descrição</h4>
        <p style="background: #f8fafc; padding: 10px; border-radius: 5px; font-size: 14px;">${esc(demanda.descricao || 'Sem descrição.')}</p>
        
        <h4 style="margin-top: 20px; margin-bottom: 5px;">Observações Gerais</h4>
        <p style="background: #fefce8; padding: 10px; border-radius: 5px; font-size: 14px;">${esc(demanda.observacoes || 'Sem observações.')}</p>
        
        <h3 style="margin-top: 30px; border-bottom: 1px solid #e2e8f0; padding-bottom: 5px;">Passos (Subdemandas)</h3>
    `;

    if (subdemandas && subdemandas.length > 0) {
        htmlContent += `<ul style="list-style-type: none; padding: 0;">`;
        subdemandas.forEach(s => {
            const corPrazoSub = window.analisarPrazo(s.prazo).hex;
            htmlContent += `
                <li style="margin-bottom: 10px; padding: 10px; border: 1px solid #e2e8f0; border-radius: 5px;">
                    <strong style="${s.concluido ? 'text-decoration: line-through; color: #94a3b8;' : ''}">${esc(s.titulo)}</strong> 
                    (${s.concluido ? 'Concluído' : 'Pendente'})<br>
                    <span style="font-size: 12px; color: #64748b;">Resp: ${esc(s.responsavel_nome || '-')} | Atribuição: ${s.data_atribuicao ? new Date(s.data_atribuicao + 'T12:00:00Z').toLocaleDateString('pt-BR') : '-'} | Prazo: <span style="color: ${corPrazoSub}; font-weight: bold;">${s.prazo ? new Date(s.prazo + 'T12:00:00Z').toLocaleDateString('pt-BR') : '-'}</span></span>
                    ${s.observacao ? `<br><span style="font-size: 13px; font-style: italic; color: #475569;">Obs: ${esc(s.observacao)}</span>` : ''}
                </li>
            `;
        });
        htmlContent += `</ul>`;
    } else {
        htmlContent += `<p style="font-size: 14px; color: #64748b;">Nenhum passo cadastrado.</p>`;
    }

    divExport.innerHTML = htmlContent;

    const opt = {
        margin:       10,
        filename:     `Demanda_${demanda.titulo.substring(0, 15).replace(/\s/g, '_')}.pdf`,
        image:        { type: 'jpeg', quality: 0.98 },
        html2canvas:  { scale: 2 },
        jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' }
    };

    html2pdf().set(opt).from(divExport).save().then(() => showToast("PDF gerado!"));
    enviarLogAoPai("EXPORTAR_DEMANDA", { formato: "PDF", demanda_id: demanda.id });
    
};

// Atualiza o texto do botão do dropdown múltiplo
window.atualizarLabelMultiplo = (containerId, btnId) => {
    const container = document.getElementById(containerId);
    const checked = Array.from(container.querySelectorAll('input:checked'));
    const btn = document.getElementById(btnId);
    
    if (checked.length === 0) {
        btn.textContent = 'Nenhum selecionado';
        btn.classList.add('text-slate-600', 'dark:text-slate-400');
    } else if (checked.length === 1) {
        btn.textContent = checked[0].nextElementSibling.textContent;
        btn.classList.remove('text-slate-600', 'dark:text-slate-400');
    } else {
        btn.textContent = `${checked.length} selecionados`;
        btn.classList.remove('text-slate-600', 'dark:text-slate-400');
    }
};

// Fecha os dropdowns customizados se clicar fora deles
document.addEventListener('click', (e) => {
    if (!e.target.closest('#menu-setores') && !e.target.closest('button[onclick*="menu-setores"]')) {
        document.getElementById('menu-setores')?.classList.add('hidden');
    }
    if (!e.target.closest('#menu-resps') && !e.target.closest('button[onclick*="menu-resps"]')) {
        document.getElementById('menu-resps')?.classList.add('hidden');
    }
});

window.abrirModalLembretes = async (demandaId) => {
    const demanda = demandas.find(d => d.id === demandaId);
    if (!demanda) return;

    document.getElementById('lembrete-demanda-id').value = demandaId;
    
    // Configuração Default com a nova estrutura de Alvos
    let config = { 
        ativo: false, 
        tipo: "intervalado", 
        dias_intervalo: [7, 3, 1], 
        dia_inicio_continuo: 7, 
        alvos: { principal: true, secundarios: false, subdemandas: false } 
    };

    if (demanda.config_lembretes) {
        let savedConfig = typeof demanda.config_lembretes === 'string' ? JSON.parse(demanda.config_lembretes) : demanda.config_lembretes;
        
        // Compatibilidade com a versão anterior (Migração silenciosa)
        if (!savedConfig.alvos) {
            savedConfig.alvos = { 
                principal: true, 
                secundarios: savedConfig.notificar_secundarios || false, 
                subdemandas: false 
            };
        }
        config = { ...config, ...savedConfig };
    }

    // Preenche o formulário
    document.getElementById('lembrete-ativo').checked = config.ativo || false;
    document.getElementById('lembrete-tipo').value = config.tipo || 'intervalado';
    document.getElementById('lembrete-inicio-continuo').value = config.dia_inicio_continuo || 7;
    
    // Checkboxes de Alvos
    document.getElementById('alvo-secundarios').checked = config.alvos.secundarios;
    document.getElementById('alvo-subdemandas').checked = config.alvos.subdemandas;

    // Checkboxes de intervalo
    const cbs = document.querySelectorAll('.cb-dias');
    cbs.forEach(cb => {
        cb.checked = config.dias_intervalo && config.dias_intervalo.includes(parseInt(cb.value));
    });

    window.toggleLembreteOptions();
    window.toggleLembreteTipo();

    document.getElementById('modal-lembretes').classList.remove('hidden');
};

window.salvarConfigLembrete = async () => {
    const demandaId = document.getElementById('lembrete-demanda-id').value;
    const btn = document.getElementById('btn-salvar-lembrete');
    
    const ativo = document.getElementById('lembrete-ativo').checked;
    const tipo = document.getElementById('lembrete-tipo').value;
    const dia_inicio_continuo = parseInt(document.getElementById('lembrete-inicio-continuo').value);
    
    const alvos = {
        principal: true, // O principal é obrigatório se o lembrete estiver ativo
        secundarios: document.getElementById('alvo-secundarios').checked,
        subdemandas: document.getElementById('alvo-subdemandas').checked
    };
    
    const dias_intervalo = Array.from(document.querySelectorAll('.cb-dias:checked')).map(cb => parseInt(cb.value));

    const novaConfig = { ativo, tipo, dias_intervalo, dia_inicio_continuo, alvos };

    btn.disabled = true;
    btn.textContent = 'Salvando...';

    const { error } = await supabase
        .from('demandas')
        .update({ config_lembretes: novaConfig })
        .eq('id', demandaId);

    btn.disabled = false;
    btn.textContent = 'Salvar Regras';

    if (error) {
        window.showToast("Erro ao salvar configuração", "error");
        console.error(error);
    } else {
        window.showToast("Lembretes configurados!");
        enviarLogAoPai("CONFIGURAR_LEMBRETES", { demanda_id: demandaId, lembrete_ativo: novaConfig.ativo });
        window.fecharModalLembretes();
        await fetchDemandas(); 
    }
};

window.fecharModalLembretes = () => {
    document.getElementById('modal-lembretes').classList.add('hidden');
};

window.toggleLembreteOptions = () => {
    const isAtivo = document.getElementById('lembrete-ativo').checked;
    const boxOpcoes = document.getElementById('lembrete-opcoes');
    if (isAtivo) boxOpcoes.classList.remove('hidden');
    else boxOpcoes.classList.add('hidden');
};

window.toggleLembreteTipo = () => {
    const tipo = document.getElementById('lembrete-tipo').value;
    if (tipo === 'continuo') {
        document.getElementById('box-continuo').classList.remove('hidden');
        document.getElementById('box-intervalado').classList.add('hidden');
    } else {
        document.getElementById('box-continuo').classList.add('hidden');
        document.getElementById('box-intervalado').classList.remove('hidden');
    }
};

// --- Filtros Dinâmicos de Responsáveis ---

window.atualizarResponsaveisPrincipais = () => {
    const setorSelecionado = document.getElementById('f-coordenacao').value;
    const selectResp = document.getElementById('f-responsavel');
    const valorAtual = selectResp.value;

    if (!setorSelecionado) {
        selectResp.innerHTML = '<option value="">Selecione o setor principal primeiro</option>';
        return;
    }

    selectResp.innerHTML = '<option value="">Sem atribuição no momento</option>';
    
    // Filtra usuários que pertencem apenas ao setor principal selecionado
    perfisUsuarios.filter(u => u.coordenacao === setorSelecionado).forEach(user => {
        selectResp.innerHTML += `<option value="${user.id}">${esc(user.name)}</option>`;
    });

    // Tenta manter o usuário selecionado (útil durante edições)
    if (valorAtual) selectResp.value = valorAtual;
};

window.atualizarResponsaveisAdicionais = () => {
    const setoresSelecionados = Array.from(document.querySelectorAll('.cb-setor:checked')).map(cb => cb.value);
    const listaResps = document.getElementById('lista-resps-sec');
    
    // Guarda os responsáveis que já estão marcados para não perder a seleção
    const checksAtuais = Array.from(document.querySelectorAll('.cb-resp:checked')).map(cb => cb.value);

    if (setoresSelecionados.length === 0) {
        listaResps.innerHTML = '<div class="p-2 text-xs text-slate-500">Selecione um setor adicional primeiro</div>';
        if (typeof atualizarLabelMultiplo === 'function') atualizarLabelMultiplo('lista-resps-sec', 'btn-text-resps');
        return;
    }

    listaResps.innerHTML = '';
    
    // Filtra usuários que pertencem a qualquer um dos setores adicionais marcados
    perfisUsuarios.filter(u => setoresSelecionados.includes(u.coordenacao)).forEach(user => {
        const isChecked = checksAtuais.includes(user.id) ? 'checked' : '';
        listaResps.innerHTML += `
            <label class="flex items-center gap-2 p-1.5 hover:bg-slate-100 dark:hover:bg-slate-700 rounded cursor-pointer transition-colors text-sm text-slate-700 dark:text-slate-200">
                <input type="checkbox" value="${user.id}" data-name="${esc(user.name)}" class="cb-resp rounded border-slate-300 text-blue-600 focus:ring-blue-500" onchange="atualizarLabelMultiplo('lista-resps-sec', 'btn-text-resps')" ${isChecked}>
                <span>${esc(user.name)}</span>
            </label>
        `;
    });

    if (typeof atualizarLabelMultiplo === 'function') atualizarLabelMultiplo('lista-resps-sec', 'btn-text-resps');
};

// Função padrão para jogar no JS dos apps filhos
function enviarLogAoPai(acao, detalhes = {}) {
    // Verifica se está rodando dentro do iframe do Cockpit
    if (window.parent !== window) {
        window.parent.postMessage({
            type: "REGISTRAR_LOG",
            payload: {
                acao: acao,
                detalhes: detalhes,
                appOrigem: "GESTAO_DEMANDAS"
            }
        }, "*");
    } else {
        console.warn("Log não enviado: rodando fora do iframe.", acao);
    }
}
