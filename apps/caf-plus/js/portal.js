import {temporaryPanel} from './temporary.mjs?v=0.3.9';
import {accessValid,portalValid,canSelfIssue,ownReason,releaseValid,safeDownload,activationValid,dirty,adminCanGenerate,officialStoreUrl,chromeVersion,compareVersions,detectLocalVersion} from './model.mjs?v=0.3.8';
const $=id=>document.getElementById(id);
let storeUrl=null,storeReady=false,storeCache=null,installedVersion=null,localChecking=false,localChecked=false,localSeq=0;
let metricSequence=0,metricTeam=[],reportContext=null,metricView="validation";
let requestPage=0,requestTotal=0,requestSearch=null,requestLoaded=false,requestSeq=0,detailSeq=0,detailPage=0,detailTotal=0,detailId=null;
const el=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x;};
const date=s=>{const d=new Date(s||'');return Number.isFinite(d.getTime())?d.toLocaleString('pt-BR',{timeZone:'America/Bahia'}):'—';};
const num=x=>new Intl.NumberFormat('pt-BR').format(x);
let globalState=null,localDownloadAllowed=null;
let client=null,portal=null,team=[],selected=null,adminState=null,busy=false,epoch=0,activeTab='home',pendingConfirm=null,sessionId=null;
const tempPanel=temporaryPanel({client:()=>client,isAdmin:()=>!!portal?.perfil.admin,sessionStamp:()=>epoch+':'+sessionId,confirmAction:(text,fn)=>confirmAction(text,fn)});
const msgs={
 NAO_AUTORIZADO:'Sessão inválida ou usuário inativo. Entre novamente no Cockpit.',
 ORIGEM_NAO_AUTORIZADA:'Origem do Cockpit não autorizada na Edge Function.',
 SEM_AUTORIZACAO:'Acesso ao CAF Plus não autorizado. Solicite ao administrador.',
 AUTOATIVACAO_UTILIZADA:'Ativação própria já utilizada. Solicite outra instalação ao administrador.',
 CODIGO_NAO_RECUPERAVEL:'O código não está mais disponível para consulta. Atualize os dados; se necessário, solicite ajuda ao administrador.',
 CODIGO_EM_VIGOR:'Há um código válido. Não foi gerado outro código.',
 SEM_VAGAS:'Não há vagas de instalação disponíveis.',
 SEM_VERSAO:'Nenhuma versão publicada.',
 ARQUIVO_INDISPONIVEL:'O arquivo da versão publicada não está disponível. Informe ao administrador.',
 LIMITE_MENOR_QUE_ATIVAS:'Revogue instalações excedentes antes de diminuir o limite.',
 USUARIO_INATIVO:'Ative o perfil no Cockpit antes de liberar o CAF Plus.',
 INSTALACAO_INEXISTENTE:'Instalação não encontrada ou já revogada.',
 SERVICO_INDISPONIVEL:'Integração indisponível. Confira a conexão e a publicação da função.',
 ZIP_INVALIDO:'ZIP inválido: confira se contém a extensão CAF Digital Plus com manifest.json válido na raiz.',
 ZIP_MUITO_GRANDE:'O arquivo excede o limite de 20 MB.',
 ZIP_CONFLITO_OU_STORAGE:'Não foi possível armazenar o ZIP. A versão pode já possuir outro arquivo; não é permitido sobrescrevê-lo.',
 REGISTRO_INDISPONIVEL:'Arquivo recebido, mas o registro da publicação falhou. Reenvie o mesmo ZIP para concluir.',
 PEDIDO_INVALIDO:'Pedido inválido. Atualize os dados e tente novamente.'
};
function notice(text='',error=false){
 for(const id of ['notice','admin-message']){const n=$(id);n.textContent=text;n.hidden=!text;n.classList.toggle('error',error);}
}
function explain(e){return msgs[e?.key]||'Não foi possível concluir a operação. Atualize os dados.';}
function set(id,text){$(id).textContent=String(text??'—');}
let ownExpiryTimer=null;
function clearCodes(){clearTimeout(ownExpiryTimer);ownExpiryTimer=null;for(const key of ['own','admin']){$(key+'-code').value='';$(key+'-code-box').hidden=true;}}
function showCode(key,value,expiry){if(!activationValid(value))throw Error('Código inválido');$(key+'-code').value=value;$(key+'-code-box').hidden=false;
 if(key==='own'&&Number.isFinite(Date.parse(expiry))){
   clearTimeout(ownExpiryTimer);
   ownExpiryTimer=setTimeout(()=>{clearCodes();$('own-recover').hidden=true;notice('A validade do código terminou. Atualize os dados.');},Math.max(0,Date.parse(expiry)-Date.now()));
 }
}
function clean(){tempPanel.clear();globalState=null;localDownloadAllowed=null;closeAdminDetail(true);setSidebarOpen(false);storeUrl=null;storeReady=false;storeCache=null;installedVersion=null;localChecked=false;localChecking=false;localSeq++;epoch++;clearMetrics();pendingConfirm=null;if($('confirm-dialog').open)$('confirm-dialog').close();portal=null;team=[];selected=null;adminState=null;busy=false;sessionId=null;activeTab='home';clearCodes();$('team-body').replaceChildren();$('own-devices').replaceChildren();$('admin-devices').replaceChildren();$('app').hidden=true;$('profile').hidden=true;$('refresh').disabled=true;}
function blocked(msg){clean();$('loading').hidden=true;$('blocked').hidden=false;set('blocked-message',msg);}
function theme(value){document.documentElement.classList.toggle('dark',value==='dark');}
try{theme(localStorage.getItem('cockpit_theme'));}catch{}
window.addEventListener('message',e=>{if(e.origin===location.origin&&e.source===window.parent&&e.data?.type==='THEME_CHANGE'&&['light','dark'].includes(e.data.theme))theme(e.data.theme);});
function parentClient(){try{if(window.parent!==window&&window.parent.location.origin===location.origin&&window.parent.supabaseClient?.functions?.invoke)return window.parent.supabaseClient;}catch{}return null;}
async function call(name,body,headers){
 if(!client)throw Object.assign(Error('no client'),{key:'SERVICO_INDISPONIVEL'});
 const {data,error}=await client.functions.invoke(name,{body,...(headers?{headers}:{})});
 if(error){let key='SERVICO_INDISPONIVEL';try{key=(await error.context?.json())?.erro||key;}catch{}throw Object.assign(Error(key),{key});}
 if(!data||data.erro)throw Object.assign(Error('request'),{key:data?.erro||'SERVICO_INDISPONIVEL'});
 return data;
}
function request(acao){return call('caf-plus-portal',{acao});}
function confirmAction(text,fn){
 if(busy||pendingConfirm)return;
 pendingConfirm={stamp:epoch,fn};set('confirm-text',text);
 try{$('confirm-dialog').showModal();$('confirm-no').focus();}
 catch{pendingConfirm=null;notice('Não foi possível abrir a confirmação.',true);}
}
$('confirm-no').onclick=()=>$('confirm-dialog').close();
$('confirm-dialog').addEventListener('close',()=>{pendingConfirm=null;});
$('confirm-yes').onclick=()=>{
 const action=pendingConfirm;pendingConfirm=null;$('confirm-dialog').close();
 if(action&&action.stamp===epoch&&!busy)action.fn();
};
function codeDescription(a){
 return a.codigo?'Código vigente: '+a.codigo.usos+' de '+a.codigo.max_usos+' usos · expira em '+date(a.codigo.expira_em):'Nenhum código válido com saldo.';
}
function renderDevices(host,devices,admin=false){
 host.replaceChildren();
 if(!devices.length){host.append(el('p','Nenhuma instalação ativa.','hint'));return;}
 for(const d of devices){
  const row=el('div',undefined,'device'),desc=el('div');desc.append(el('strong',d.rotulo||'Navegador'),el('p','Ativada em '+date(d.ativado_em)),el('p','Última verificação: '+date(d.ultimo_acesso)));
  row.append(desc);
  if(admin){const btn=el('button','Revogar','btn danger');btn.type='button';btn.disabled=busy;btn.onclick=()=>confirmAction('Revogar esta instalação? Ela perderá o acesso e liberará uma vaga.',()=>adminAction('revogar_instalacao',{instalacao_id:d.id}));row.append(btn);}
  host.append(row);
 }
}
function setBusy(value){busy=value;if(portal)render();}
function renderVersions(){
 const v=chromeVersion(storeCache?.versao_publicada),cmp=compareVersions(installedVersion,v);
 set('home-version',v?'v'+v:'Não consultada');
 let status=storeCache?.sincronizacao;
 set('home-release-date',v?(['ok','ok_testers'].includes(status)?(status==='ok_testers'?'Publicada para testadores · ':'Verificada em ')+date(storeCache.verificada_em):'Última versão verificada em '+date(storeCache.verificada_em)+' · atualização da consulta pendente'):
  status==='nao_configurada'?'Sincronização da loja ainda não configurada.':status==='consultando'?'Consultando a loja…':status==='indisponivel'?'Consulta indisponível; será tentada novamente.':'Aguardando consulta à loja.');
 set('local-version',installedVersion?'v'+installedVersion:localChecking?'Verificando…':localChecked?'Não detectada':'—');
 set('local-version-status',localChecking?'Consulta local no navegador.':installedVersion?(cmp===0?'Atualizada':cmp===-1?'Versão mais recente publicada na loja':cmp===1?'Versão local mais recente':'Versão da loja ainda não confirmada'):'A extensão pode estar ausente, desativada ou em versão anterior à integração.');
 $('local-version-status').dataset.state=cmp===0?'current':cmp===-1?'older':'';
 $('local-check').disabled=localChecking||!portal;
}
async function checkLocal(){
 const stamp=epoch,seq=++localSeq;localChecking=true;renderVersions();
 const v=await detectLocalVersion();
 if(stamp!==epoch||seq!==localSeq)return;
 installedVersion=v;localChecking=false;localChecked=true;renderVersions();
}
function applyStoreData(data){
 // Preserve the store's independent status when the optional 011 field is absent.
 storeCache=data?{url:data.url,versao_publicada:data.versao_publicada,verificada_em:data.verificada_em,tentativa_em:data.tentativa_em,sincronizacao:data.sincronizacao}:null;
 if(typeof data?.download_local_usuario==='boolean')localDownloadAllowed=data.download_local_usuario;
 storeUrl=officialStoreUrl(data?.url);storeReady=true;
}
async function syncStoreIfDue(stamp){
 if(!storeUrl||!storeReady)return;
 const last=Date.parse(storeCache?.tentativa_em);
 if(Number.isFinite(last)&&Date.now()-last<86400000)return;
 try{
  const data=await call('caf-plus-releases',{acao:'sincronizar'});
  if(stamp!==epoch)return;
  applyStoreData(data);renderVersions();set('store-config-status','Sincronização: '+(data.sincronizacao||'aguardando')+'.');
 }catch{if(stamp===epoch){set('store-config-status','Consulta à loja indisponível.');renderVersions();}}
}
function uploadReady(){const f=$('release-upload').files?.[0];return !!(f&&f.size>0&&f.size<=20*1024*1024&&/\.zip$/i.test(f.name));}
function renderGlobal(){
 if(!portal?.perfil.admin)return;
 set('global-status',globalState===null?'Estado não confirmado. Consulte o controle de emergência.':(globalState.pausado?'Operação suspensa':'Operação autorizada')+' · '+date(globalState.alterado_em));
 set('global-toggle',globalState?.pausado?'Reativar extensão para todos':'Suspender extensão para todos');
 $('global-toggle').className='btn '+(globalState?.pausado?'primary':'danger');
 $('global-toggle').disabled=busy||globalState===null;
 $('global-refresh').disabled=busy;
}
async function globalControl(value=null){
 if(busy||!portal?.perfil.admin)return;
 const stamp=epoch;setBusy(true);
 try{
  const {data,error}=await client.rpc('caf_plus_controle_global',{p_pausado:value});
  if(stamp!==epoch||!portal?.perfil.admin)return;
  if(error||data?.erro||typeof data?.pausado!=='boolean')throw Error('controle');
  globalState=data;
  if(value!==null)notice(data.pausado?'Suspensão geral registrada no servidor.':'Operação reativada.');
 }catch{if(stamp===epoch){globalState=null;notice('Não foi possível confirmar o estado da extensão. Confira a migração 010 e consulte novamente.',true);}}
 finally{if(stamp===epoch)setBusy(false);}
}
$('global-refresh').onclick=()=>globalControl();
$('global-toggle').onclick=()=>{
 if(!globalState||!portal?.perfil.admin)return;
 const pause=!globalState.pausado;
 confirmAction(pause?'Suspender o CAF Plus para todos? Novos acessos compatíveis serão bloqueados, as sessões antigas podem continuar temporariamente e a coleta será interrompida no servidor.':'Reativar o CAF Plus? As autorizações individuais preservadas voltarão a valer após nova verificação.',()=>globalControl(pause));
};
function canDownloadLocal(){return !!portal&&releaseValid(portal.release)&&(portal.perfil.admin||localDownloadAllowed===true&&portal.acesso.habilitado&&portal.acesso.usuario_ativo);}
function renderLocalDistribution(){
 const admin=!!portal?.perfil.admin;
 $('local-download-toggle').disabled=busy||!admin||localDownloadAllowed===null;
 set('local-download-toggle',localDownloadAllowed===true?'Restringir download local':'Liberar download local');
 set('local-download-status',localDownloadAllowed===null?'Estado não confirmado. Confira a migração 011.':localDownloadAllowed?'Usuários autorizados podem baixar o ZIP na Visão geral.':'Apenas administradores podem baixar o ZIP.');
 const visible=canDownloadLocal();
 $('home-local-package').hidden=!visible;$('home-local-guide').hidden=!visible;
 $('home-download').disabled=busy||!visible;
 set('home-local-version',visible?'v'+portal.release.versao+' · Código de ativação obrigatório.':'');
}
$('local-download-toggle').onclick=()=>{
 if(busy||!portal?.perfil.admin||localDownloadAllowed===null)return;
 const next=!localDownloadAllowed;
 confirmAction(next?'Liberar o pacote ZIP para todos os usuários com autorização CAF Plus? A ativação continua obrigatória.':'Restringir futuros downloads do ZIP aos administradores? Downloads já realizados não são removidos.',async()=>{
  const stamp=epoch;setBusy(true);
  try{
   const {data,error}=await client.from('caf_plus_distribuicao').update({download_local_usuario:next}).eq('id',1).select('download_local_usuario').single();
   if(stamp!==epoch)return;
   if(error||typeof data?.download_local_usuario!=='boolean')throw Error('config');
   localDownloadAllowed=data.download_local_usuario;notice(localDownloadAllowed?'Download local liberado.':'Download local restrito à administração.');
  }catch{if(stamp===epoch){localDownloadAllowed=null;notice('Não foi possível confirmar a configuração. Atualize os dados.',true);}}
  finally{if(stamp===epoch)setBusy(false);}
 });
};
function render(){
 if(!portalValid(portal))return;
 const p=portal.perfil,a=portal.acesso,rel=releaseValid(portal.release)?portal.release:null,used=a.instalacoes.length,free=Math.max(0,a.limite_usos-used);
 $('profile').hidden=false;set('profile',p.admin?'Administrador':'Analista');$('refresh').disabled=busy;$('admin-tab').hidden=!p.admin;$('metrics-tab').hidden=!p.admin;$('loading').hidden=true;$('blocked').hidden=true;$('app').hidden=false;
 $('store-card').hidden=false;$('store-install').disabled=busy||!storeUrl||!a.habilitado||!a.usuario_ativo;$('manual-card').hidden=!p.admin;$('manual-guide').hidden=!p.admin;$('release-publish').disabled=busy||!p.admin||!uploadReady();$('release-upload').disabled=busy||!p.admin;$('release-upload-notes').disabled=busy||!p.admin;$('store-save').disabled=busy||!p.admin||!storeReady;set('store-hint',!storeUrl?'Endereço da loja ainda não configurado.':a.habilitado&&a.usuario_ativo?'A instalação na loja também depende das permissões do Google.':'Solicite acesso ao administrador.');
 set('home-access',a.habilitado&&a.usuario_ativo?'Acesso autorizado':'Sem licença pessoal');$('home-access').classList.toggle('good',a.habilitado&&a.usuario_ativo);renderVersions();
 set('release-version',rel?'v'+rel.versao:'Não publicada');set('release-notes',rel?.notas||'O administrador ainda não publicou uma versão neste módulo.');
 set('release-file',rel?.arquivo);set('release-size',rel?num(Math.round(rel.tamanho_bytes/1024))+' KB':'—');set('release-date',rel?date(rel.publicada_em):'—');set('release-hash',rel?.sha256);
 $('download').disabled=busy||!rel||!p.admin;set('download-hint',!p.admin?'Download restrito à administração.':rel?'O link temporário será solicitado ao servidor. O download não substitui a ativação.':'Aguarde a publicação da extensão.');
 set('own-status',a.habilitado&&a.usuario_ativo?'Autorizado pelo administrador.':'Sem autorização para ativar.');set('own-capacity',used+' / '+a.limite_usos);set('own-free',free+' vaga(s)');
 $('own-progress').max=a.limite_usos;$('own-progress').value=Math.min(used,a.limite_usos);
 set('own-reason',ownReason(portal));set('own-code-status',codeDescription(a));$('own-generate').disabled=busy||!canSelfIssue(portal);$('own-recover').hidden=!(a.habilitado&&a.usuario_ativo&&a.codigo&&portal.codigo_recuperavel===true);$('own-recover').disabled=busy;renderDevices($('own-devices'),a.instalacoes);
 showMetricView(metricView,p.admin);set('metrics-scope',p.admin?'Sua visão administrativa abrangerá a equipe autorizada.':'Sua visão será limitada aos seus registros.');
 set('admin-release-info','Chrome Web Store · distribuição principal');
 $('admin-reload').disabled=busy;$('user-search').disabled=busy;
 if(['admin','metrics'].includes(activeTab)&&!p.admin){clearMetrics();showTab('home');}
 renderLocalDistribution();if(p.admin){renderTeam();renderAdmin();renderGlobal();}
}
async function refresh(){
 if(busy)return;const stamp=++epoch;clearCodes();setBusy(true);notice('');
 try{
  client=parentClient();if(!client){blocked('Abra o aplicativo pelo Cockpit, na mesma origem da sessão autenticada.');return;}
  const next=await request('estado');
  if(stamp!==epoch)return;
  if(!portalValid(next))throw Error('Resposta inválida');
  const {data:sessionData,error:sessionError}=await client.auth.getSession();
  if(stamp!==epoch)return;
  if(sessionError||sessionData?.session?.user?.id!==next.perfil.id){blocked('Sessão alterada. Abra novamente pelo Cockpit.');return;}
  if(sessionId&&(sessionId!==next.perfil.id||portal?.perfil.admin&&!next.perfil.admin)){clearMetrics();team=[];selected=null;adminState=null;activeTab='home';}
  if(!next.perfil.admin&&(!next.acesso.habilitado||!next.acesso.usuario_ativo)){
   try{window.parent.postMessage({type:'CAFPLUS_ACCESS_REVOKED'},location.origin);}catch{}
   blocked('Acesso ao CAF Plus não autorizado. Solicite ao administrador.');return;
  }
  sessionId=next.perfil.id;portal=next;storeUrl=null;storeReady=false;storeCache=null;localDownloadAllowed=null;try{const {data,error}=await client.from('caf_plus_distribuicao').select('*').eq('id',1).single();if(stamp!==epoch)return;if(!error)applyStoreData(data);}catch{}if(stamp!==epoch)return;$('store-url').value=storeUrl||'';set('store-config-status',storeReady?'Configuração compartilhada.':'Configuração indisponível: confira a consulta de distribuição.');render();showTab(activeTab);void checkLocal();void syncStoreIfDue(stamp);
  if(activeTab==='admin'&&portal.perfil.admin){team=[];selected=null;adminState=null;await loadTeamInner(stamp);globalState=null;}
 }catch(e){if(stamp===epoch)blocked(explain(e));}
 finally{if(stamp===epoch){setBusy(false);if(activeTab==='admin'&&portal?.perfil.admin)void globalControl();}}
}
// Menu mobile somente local; a sidebar desktop permanece visível.
function setSidebarOpen(open){
 $('portal-sidebar').classList.toggle('is-open',open);
 $('sidebar-toggle').setAttribute('aria-expanded',String(open));
}
$('sidebar-toggle').onclick=()=>setSidebarOpen(!$('portal-sidebar').classList.contains('is-open'));
function showTab(tab){
 const activation=tab==='access';if(activation)tab='home';
 if(!portal||!['home','guide','metrics','admin'].includes(tab)||['metrics','admin'].includes(tab)&&!portal.perfil.admin)return;
 const changed=tab!==activeTab;if(changed){clearCodes();closeRequestDetail();closeAdminDetail(true);}
 setSidebarOpen(false);if(changed)window.scrollTo?.(0,0);
 activeTab=tab;for(const node of document.querySelectorAll('[data-tab]'))node.setAttribute('aria-selected',String(node.dataset.tab===tab));for(const node of document.querySelectorAll('.tab-panel'))node.hidden=node.id!=='tab-'+tab;
 tempPanel.open(tab);
 if(activation)$('home-activation').scrollIntoView?.({block:'start',behavior:'auto'});
 if(tab==='admin'&&!busy){if(changed||!team.length)void loadTeam().then(()=>globalControl());else void globalControl();}
 if(tab==='metrics'){showMetricView(metricView);loadMetrics();}
}
// Apenas troca de apresentação dos dados já consultados. Nenhuma chamada remota.
function showMetricView(view,admin=!!portal?.perfil.admin){
 if(!['validation','terms','requests','reviews','collection'].includes(view)||!admin&&['requests','reviews','collection'].includes(view))view='validation';
 metricView=view;
 for(const node of document.querySelectorAll('[data-metric-view]')){
  const key=node.dataset.metricView;
  node.hidden=!admin&&['requests','reviews','collection'].includes(key);
  node.setAttribute('aria-pressed',String(key===view));
 }
 for(const node of document.querySelectorAll('[data-metric-panel]'))node.hidden=node.dataset.metricPanel!==view;
}
document.querySelectorAll('[data-metric-view]').forEach(b=>b.onclick=()=>{if(portal&&!b.hidden){showMetricView(b.dataset.metricView);if(metricView==='requests'&&!requestLoaded&&reportContext)loadRequests(0);}});
document.querySelectorAll('[data-tab],[data-go]').forEach(b=>b.onclick=()=>{if(!busy)showTab(b.dataset.tab||b.dataset.go);});
$('refresh').onclick=refresh;$('retry').onclick=refresh;
async function downloadLocal(){
 if(busy||!canDownloadLocal())return;
 const stamp=epoch;setBusy(true);notice('');
 try{
  const r=await request('download');if(stamp!==epoch)return;
  const expected=new URL(client.supabaseUrl||'https://whnzeysvqbtuecxmthht.supabase.co').origin;
  const url=safeDownload(r,expected);if(!url)throw Error('Link inválido');
  const a=el('a');a.href=url;a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';a.download=r.arquivo;document.body.append(a);a.click();a.remove();
  notice('Download solicitado ao navegador. Extraia o ZIP após a conclusão.');
 }catch(e){if(stamp===epoch){if(e.key==='SEM_AUTORIZACAO'&&!portal?.perfil.admin)localDownloadAllowed=false;notice(explain(e),true);}}
 finally{if(stamp===epoch)setBusy(false);}
}
$('download').onclick=downloadLocal;$('home-download').onclick=downloadLocal;
$('own-generate').onclick=()=>confirmAction('Gerar seu código individual de um único uso, válido por 24 horas?',async()=>{
 if(!canSelfIssue(portal))return;const stamp=epoch;clearCodes();setBusy(true);notice('');
 try{const data=await request('gerar_proprio');if(stamp!==epoch)return;const {codigo_ativacao,...next}=data;if(!portalValid(next)||next.perfil.id!==sessionId)throw Error('Resposta inválida');portal=next;showCode('own',codigo_ativacao,next.acesso.codigo?.expira_em);notice('Código gerado. Você poderá consultá-lo novamente enquanto estiver válido.');}
 catch(e){if(stamp===epoch)notice(explain(e),true);}finally{if(stamp===epoch)setBusy(false);}
});
$('own-recover').onclick=async()=>{
 if(busy||!portal?.codigo_recuperavel||!portal.acesso.habilitado||!portal.acesso.codigo)return;
 const stamp=epoch;clearCodes();setBusy(true);notice('');
 try{
   const data=await request('consultar_codigo');if(stamp!==epoch)return;
   if(!Number.isFinite(Date.parse(data.expira_em))||Date.parse(data.expira_em)<=Date.now())throw Object.assign(Error('expired'),{key:'CODIGO_NAO_RECUPERAVEL'});
   showCode('own',data.codigo_ativacao,data.expira_em);notice('Código disponível para uso no seu navegador autorizado.');
 }catch(e){if(stamp===epoch){
   if(['SEM_AUTORIZACAO','CODIGO_NAO_RECUPERAVEL','SEM_VAGAS'].includes(e.key)){portal.codigo_recuperavel=false;}
   if(e.key==='SEM_AUTORIZACAO'&&!portal.perfil.admin){try{window.parent.postMessage({type:'CAFPLUS_ACCESS_REVOKED'},location.origin);}catch{}blocked(explain(e));}
   else notice(explain(e),true);
 }}finally{if(stamp===epoch)setBusy(false);}
};
document.querySelectorAll('[data-copy]').forEach(b=>b.onclick=async()=>{
 const f=$(b.dataset.copy);if(!activationValid(f.value))return;
 try{await navigator.clipboard.writeText(f.value);notice('Código copiado.');}catch{f.select();notice('Selecione e copie o código manualmente.');}
});
function renderTeam(){
 const body=$('team-body');body.replaceChildren();const q=$('user-search').value.trim().toLocaleLowerCase('pt-BR');
 const rows=team.filter(u=>String(u.nome||'').toLocaleLowerCase('pt-BR').includes(q));
 for(const u of rows){const tr=el('tr'),status=u.status!=='ativo'?'Inativo':u.habilitado?'Autorizado':'Não autorizado';tr.append(el('td',u.nome||'Sem nome'),el('td',status),el('td',u.instalacoes_ativas+' / '+u.limite_usos));const cell=el('td');const b=el('button','Gerenciar','btn secondary');b.type='button';b.disabled=busy;b.onclick=()=>selectUser(u);cell.append(b);tr.append(cell);body.append(tr);}
 set('team-message',busy&&!team.length?'Carregando…':rows.length+' registro(s) na lista.');
}
async function loadTeamInner(stamp){const r=await request('listar');if(stamp!==epoch)return;if(!Array.isArray(r.usuarios))throw Error('Lista inválida');team=r.usuarios;renderTeam();}
async function loadTeam(){if(busy||!portal?.perfil.admin)return;const stamp=epoch;setBusy(true);notice('');try{await loadTeamInner(stamp);}catch(e){if(stamp===epoch)notice(explain(e),true);}finally{if(stamp===epoch)setBusy(false);}}
$('admin-reload').onclick=loadTeam;$('user-search').oninput=renderTeam;
function validLimit(){const n=Number($('admin-limit').value);return Number.isInteger(n)&&n>=1&&n<=20?n:null;}
let experimental=null,expPending=false,expSeq=0;
function renderExperimental(){
 const allowed=!!(selected&&adminState?.usuario_ativo&&adminState?.habilitado&&experimental&&!busy&&!expPending);
 const a=$('exp-approve'),b=$('exp-reject');a.disabled=!allowed;b.disabled=!allowed;$('admin-close').disabled=busy||expPending;
 $('exp-save').disabled=!allowed||(a.checked===experimental?.aprovar&&b.checked===experimental?.rejeitar);
}
function clearExperimental(){expSeq++;experimental=null;expPending=false;$('exp-approve').checked=false;$('exp-reject').checked=false;set('exp-status','');renderExperimental();}
async function loadExperimental(save=false){
 if(!selected||!portal?.perfil.admin||expPending||save&&(!experimental||busy||!adminState?.usuario_ativo||!adminState?.habilitado))return;
 const target=selected.id,seq=++expSeq,stamp=epoch;
 expPending=true;renderExperimental();set('exp-status',save?'Salvando…':'Consultando permissões…');
 try{
  const args={p_usuario:target};if(save){args.p_aprovar=$('exp-approve').checked;args.p_rejeitar=$('exp-reject').checked;}
  const {data,error}=await client.rpc('caf_plus_experimental_admin',args);
  if(seq!==expSeq||stamp!==epoch||selected?.id!==target)return;
  if(error||data?.erro||typeof data?.aprovar!=='boolean'||typeof data?.rejeitar!=='boolean')throw Error();
  experimental=data;$('exp-approve').checked=data.aprovar;$('exp-reject').checked=data.rejeitar;
  set('exp-status',save?'Permissões salvas. Atualize a verificação da extensão para aplicar.':'Permissões individuais carregadas.');
 }catch{if(seq===expSeq){experimental=null;set('exp-status','Permissões indisponíveis. Confira a migração 012 e reabra o gerenciamento.');}}
 finally{if(seq===expSeq){expPending=false;renderExperimental();}}
}
$('exp-approve').onchange=renderExperimental;$('exp-reject').onchange=renderExperimental;
$('exp-save').onclick=()=>{if(!experimental||$('exp-save').disabled)return;confirmAction('Salvar as permissões experimentais deste usuário? A aprovação e a rejeição exigem confirmação do analista.',()=>loadExperimental(true));};
function renderAdmin(reset=false){
 const visible=!!selected&&!!portal?.perfil.admin&&$('admin-detail').open;if(!visible)return;
 set('admin-name',selected.nome);set('admin-status',adminState?(adminState.usuario_ativo?(adminState.habilitado?'Autorizado':'Não autorizado'):'Usuário inativo'):'Carregando estado...');
 if(adminState&&reset){$('admin-enabled').checked=adminState.habilitado;$('admin-limit').value=adminState.limite_usos;}
 const valid=validLimit(),changed=dirty(adminState,$('admin-enabled').checked,valid);
 $('admin-enabled').disabled=busy||!adminState||!adminState.usuario_ativo&&!adminState.habilitado;$('admin-limit').disabled=busy||!adminState;
 $('admin-save').disabled=busy||!adminState||valid===null||!changed;$('admin-generate').disabled=busy||!adminCanGenerate(adminState,changed);$('admin-invalidate').disabled=busy||!adminState?.codigo;$('admin-close').disabled=busy||expPending;
 renderExperimental();set('admin-code-status',adminState?codeDescription(adminState):'');renderDevices($('admin-devices'),adminState?.instalacoes||[],true);
}
async function selectUser(u){
 if(busy||!portal?.perfil.admin)return;clearCodes();selected=u;adminState=null;clearExperimental();$('admin-enabled').checked=false;$('admin-limit').value='1';
 try{$('admin-detail').showModal();renderAdmin();}catch{selected=null;notice('Não foi possível abrir o gerenciamento.',true);return;}
 await adminAction('estado');if(selected?.id===u.id)await loadExperimental();
}
async function adminAction(acao,extra={}){
 if(!selected||!portal?.perfil.admin||busy)return;const target=selected.id,stamp=epoch;clearCodes();setBusy(true);notice('');
 try{
  const res=await call('caf-plus-admin',{acao,usuario_id:target,...extra});if(stamp!==epoch||selected?.id!==target)return;
  const {codigo_ativacao,...next}=res;if(!accessValid(next))throw Error('Resposta inválida');
  adminState=next;
  team=team.map(u=>u.id===target?{...u,habilitado:next.habilitado,limite_usos:next.limite_usos,instalacoes_ativas:next.instalacoes.length}:u);
  if(target===sessionId)portal={...portal,acesso:next};renderAdmin(true);
  if(acao==='gerar'){showCode('admin',codigo_ativacao);notice('Código gerado. Entregue somente ao usuário autorizado.');}
  else if(acao!=='estado')notice('Alteração realizada.');
 }catch(e){if(stamp===epoch)notice(explain(e),true);}
 finally{if(stamp===epoch)setBusy(false);}
}
function closeAdminDetail(force=false){
 if(!force&&(busy||expPending))return;
 selected=null;adminState=null;clearExperimental();clearCodes();if($('admin-detail').open)$('admin-detail').close();
 $('admin-message').hidden=true;
}
$('admin-close').onclick=()=>closeAdminDetail();
$('admin-detail').addEventListener('cancel',e=>{if(busy||expPending)e.preventDefault();});
$('admin-detail').addEventListener('close',()=>{if(!$('admin-detail').open){selected=null;adminState=null;clearExperimental();clearCodes();$('admin-message').hidden=true;}});

$('admin-enabled').onchange=()=>renderAdmin();$('admin-limit').oninput=()=>renderAdmin();
$('admin-save').onclick=()=>{
 if(!adminState||busy)return;const limit=validLimit(),habilitado=$('admin-enabled').checked;if(limit===null)return;
 const run=()=>adminAction('configurar',{habilitado,limite_usos:limit});
 if(!habilitado&&adminState.habilitado)confirmAction('Bloquear o acesso revoga todos os códigos e instalações deste usuário. Continuar?',run);
 else if(adminState.codigo&&limit!==adminState.limite_usos)confirmAction('Alterar o limite invalidará o código vigente. Continuar?',run);else run();
};
$('admin-generate').onclick=()=>confirmAction(adminState?.codigo?'Gerar novo código para as vagas livres invalida o código anterior. Continuar?':'Gerar código para as vagas disponíveis?',()=>adminAction('gerar'));
$('admin-invalidate').onclick=()=>confirmAction('Invalidar apenas o código vigente? As instalações já ativadas não serão revogadas.',()=>adminAction('revogar_codigo'));
client=parentClient();
if(client?.auth?.onAuthStateChange)client.auth.onAuthStateChange((event,session)=>{
 if(event==='SIGNED_OUT'){blocked('Sessão encerrada. Entre novamente no Cockpit.');return;}
 if(event==='SIGNED_IN'&&session?.user?.id&&sessionId!==session.user.id){if(sessionId||$('blocked').hidden===false){clean();setTimeout(refresh,0);}}
});
window.addEventListener('pagehide',clearCodes);
window.addEventListener('message',e=>{if(e.origin===location.origin&&e.source===window.parent&&e.data?.type==='CAFPLUS_HIDE')clearCodes();});
refresh();

// Piloto: painel independente do portal/licença, resposta escopada pelo backend.

function clearMetrics(){
 $('batch-results').hidden=true;
 showMetricView('validation',false);clearReviews();clearRequests();clearTimeStats();
 // Não deixa números de uma sessão administrativa anterior no DOM.
 for(const id of ['tele-final','tele-approved','tele-partial','tele-denied','tele-outcomes','tele-open','tele-close','tele-time','tele-p90','tele-focus','tele-latency','tele-rejections','tele-item-actions','tele-types','tele-type-inscricao','tele-type-alteracao','tele-type-documento','tele-coverage','term-final','term-accepted','term-rejected','term-outcomes','term-open','term-close','term-time','term-p90','term-focus','term-latency','term-coverage','tele-bulk-state','tele-config-state'])set(id,'—');
 metricSequence++;metricTeam=[];reportContext=null;$('tele-report').disabled=true;$('tele-results').hidden=true;$('tele-admin').hidden=true;$('tele-reasons').replaceChildren();$('term-results').hidden=true;$('term-unavailable').hidden=true;$('term-reasons').replaceChildren();populateSelect($('tele-target'),[],'Toda a equipe','');populateSelect($('tele-config'),[],'Selecione...','');$('tele-refresh').disabled=false;set('tele-status','Consulte os indicadores.');
}
const metricTime=x=>Number.isFinite(x)?(x<60000?num(Math.round(x/1000))+' s':num(Math.round(x/60000*10)/10)+' min'):'—';
const itemNames={cadastral:'Documento cadastral',juridica:'Habilitação jurídica',familia:'Família',fiscal:'Regularidade fiscal',declaracao:'Declaração',falencia:'Concordata / falência',balanco1:'Balanço 1',balanco2:'Balanço 2',tecnica:'Qualificação técnica'};
const docNames={fiscal:{1:'Cartão CNPJ',2:'Inscrição estadual',3:'Inscrição municipal',4:'Fazenda federal e INSS',5:'Fazenda estadual',6:'Fazenda municipal',75:'Fazenda estadual (licitação)',84:'FGTS',103:'CNDT'}};
let teleBulkBusy=false;
function updateTeleConfig(){
 const pending=metricTeam.filter(x=>x.licensed&&!x.enabled);
 $('tele-enable-all').disabled=teleBulkBusy||!pending.length;set('tele-bulk-state',pending.length+' analista(s) habilitado(s) sem coleta ativa.');
 const u=metricTeam.find(x=>x.id===$('tele-config').value);$('tele-toggle').disabled=teleBulkBusy||!u||(!u.licensed&&!u.enabled);
 $('tele-toggle').textContent=u?.enabled?'Desativar coleta':'Ativar coleta';set('tele-config-state',u?(u.enabled?'Coleta ativa.':'Coleta desativada.')+(!u.licensed?' Sem licença ativa.':''):'');
}
function populateSelect(node,options,placeholder,selected){
 node.replaceChildren();const first=el('option',placeholder);first.value='';node.append(first);
 for(const u of options){const o=el('option',u.name||'Sem nome');o.value=u.id;node.append(o);}
 node.value=options.some(u=>u.id===selected)?selected:'';
}
function renderBatchStats(b){
 $('batch-results').hidden=!b||!Number.isInteger(b.operations);
 if($('batch-results').hidden)return;
 set('batch-operations',num(b.operations));set('batch-approved',num(b.approved));set('batch-rejected',num(b.rejected));
 set('batch-incomplete',num(b.interrupted+b.unconfirmed));set('batch-counts',num(b.approved+b.rejected)+' / '+num(b.selected));set('batch-time',metricTime(b.median_ms));
 set('batch-coverage',num(b.approval_operations)+' lotes de aprovação · '+num(b.rejection_operations)+' de rejeição · '+num(b.attempted)+' tentativas · '+num(b.interrupted)+' interrompidos · '+num(b.unconfirmed)+' sem confirmação integral.');
}
async function loadMetrics(){
 if(!portal?.perfil.admin||!sessionId||!client)return;
 const seq=++metricSequence,id=sessionId;reportContext=null;clearReviews();clearRequests();clearTimeStats();$('batch-results').hidden=true;$('tele-report').disabled=true;
 const days=Number($('tele-days').value),target=portal.perfil.admin?$('tele-target').value||null:null;
 $('tele-results').hidden=true;$('tele-admin').hidden=true;$('tele-refresh').disabled=true;set('tele-status','Consultando...');
 try{
  const d=await call('caf-plus-telemetria',{acao:'painel',dias:days,analista:target});
  if(seq!==metricSequence||sessionId!==id)return;
  if(typeof d.admin!=='boolean'||d.admin!==portal.perfil.admin||!Array.isArray(d.team)||!Array.isArray(d.reasons)||!Number.isInteger(d.finalized))throw Error('Resposta inválida');
  if(portal?.perfil.admin)loadReviews(seq,id,days,target);
  metricTeam=d.admin?d.team:[];$('tele-target-box').hidden=!d.admin;$('tele-admin').hidden=!d.admin;
  populateSelect($('tele-target'),metricTeam,'Toda a equipe',target);populateSelect($('tele-config'),metricTeam,'Selecione...', $('tele-config').value);updateTeleConfig();
  set('tele-status',d.admin?'Registros recebidos no período.':'Monitoramento operacional: '+(d.self_enabled?'ativo.':'desativado.'));
  set('tele-final',num(d.finalized));set('tele-approved',num(d.approved));set('tele-partial',num(d.partial));set('tele-denied',num(d.denied));set('tele-outcomes',num(d.approved)+' deferidas · '+num(d.partial)+' parciais · '+num(d.denied)+' indeferidas');
  set('tele-open',num(d.opened));set('tele-close',num(d.closed_without_final)+' saídas sem conclusão observada.');
  set('tele-time',metricTime(d.median_ms));set('tele-p90','P90: '+metricTime(d.p90_ms)+' · '+num(d.timed)+' de '+num(d.finalized)+' com abertura recebida no período.');
  set('tele-focus',metricTime(d.median_focus_ms));set('tele-latency',metricTime(d.median_caf_ms));set('tele-rejections',num(d.rejected_at_final));
  set('tele-item-actions',num(d.item_approved)+' avaliações aprovadas e '+num(d.item_rejected)+' rejeitadas observadas; podem ter sido revertidas.');
  set('tele-type-inscricao',num(d.inscricao));set('tele-type-alteracao',num(d.alteracao));set('tele-type-documento',num(d.atualizacao_documento));set('tele-types',num(d.inscricao)+' inscrições · '+num(d.alteracao)+' alterações · '+num(d.atualizacao_documento)+' atualizações de documentos');
  $('tele-reasons').replaceChildren();
  for(const x of d.reasons){const tr=el('tr'),desc=docNames[x.item_kind]?.[x.doc_code]||itemNames[x.item_kind]||'Item';tr.append(el('td',desc+(x.family?' '+x.family:x.doc_code?' · cód. '+x.doc_code:'')),el('td',(x.reason_label||'Descrição não capturada')+' (cód. '+x.reason_code+')'),el('td',num(x.n)));$('tele-reasons').append(tr);}
  set('tele-coverage',(d.reasons.length?'Cada motivo é contado separadamente.':'Nenhum motivo final recebido no escopo selecionado.')+' '+num(d.partial_snapshots)+' resultados com lacunas identificadas; os tipos ainda não homologados podem não aparecer.');
  const termOK=d.term_supported===true&&Array.isArray(d.term_reasons)&&['term_finalized','term_accepted','term_rejected','term_opened','term_closed_without_final','term_timed'].every(k=>Number.isInteger(d[k])&&d[k]>=0);
  $('term-unavailable').hidden=termOK;$('term-results').hidden=!termOK;$('term-reasons').replaceChildren();
  if(termOK){
   set('term-final',num(d.term_finalized));set('term-accepted',num(d.term_accepted));set('term-outcomes',num(d.term_accepted)+' aceitos · '+num(d.term_rejected)+' rejeitados');
   set('term-open',num(d.term_opened));set('term-close',num(d.term_closed_without_final)+' saídas sem decisão observada.');
   set('term-time',metricTime(d.term_median_ms));set('term-p90','P90: '+metricTime(d.term_p90_ms)+' · '+num(d.term_timed)+' de '+num(d.term_finalized)+' com abertura registrada no período.');
   set('term-focus',metricTime(d.term_median_focus_ms));set('term-latency',metricTime(d.term_median_caf_ms));set('term-rejected',num(d.term_rejected));
   for(const x of d.term_reasons){const tr=el('tr');tr.append(el('td',(x.reason_label||'Descrição não capturada')+' (cód. '+x.reason_code+')'),el('td',num(x.n)));$('term-reasons').append(tr);}
   set('term-coverage',d.term_reasons.length?'Cada motivo é contado separadamente; última decisão confirmada por documento no período.':'Nenhum motivo de rejeição recebido no período.');
  }
  renderTimeStats(d.time_stats,d);
  renderBatchStats(d.batch_stats);
  reportContext={id,days,target,batch:d.batch_stats,stats:d.time_stats,scope:d.admin?(metricTeam.find(u=>u.id===target)?.name||'Toda a equipe'):'Meus registros',termOK,at:new Date().toISOString()};
  $('tele-results').hidden=false;$('tele-report').disabled=false;if(metricView==='requests')loadRequests(0);
 }catch{if(seq===metricSequence&&sessionId===id)set('tele-status','Piloto indisponível. Confira a migração e a função caf-plus-telemetria. Nenhum indicador foi estimado.');}
 finally{if(seq===metricSequence)$('tele-refresh').disabled=false;}
}
$('tele-refresh').onclick=loadMetrics;$('tele-days').onchange=loadMetrics;$('tele-target').onchange=loadMetrics;$('tele-config').onchange=updateTeleConfig;
$('tele-toggle').onclick=()=>{
 const u=metricTeam.find(x=>x.id===$('tele-config').value);if(!u||!portal?.perfil.admin)return;
 confirmAction(u.enabled?'Desativar a coleta futura deste analista? Os registros anteriores serão preservados.':'Ativar Inteligência Operacional para este analista?',async()=>{
  try{await call('caf-plus-telemetria',{acao:'configurar',analista:u.id,habilitado:!u.enabled});notice('Configuração da coleta atualizada.');await loadMetrics();}
  catch(e){notice(e.key==='USUARIO_SEM_LICENCA'?'O analista não possui licença ativa.':'Não foi possível alterar o piloto.',true);}
 });
};

$('tele-enable-all').onclick=()=>{
 if(teleBulkBusy||!portal?.perfil.admin)return;
 const targets=metricTeam.filter(x=>x.licensed&&!x.enabled),id=sessionId;
 if(!targets.length)return;
 confirmAction('Ativar a coleta para '+targets.length+' analista(s) habilitado(s)? Esta ação também reativa exceções individuais atualmente desativadas.',async()=>{
  if(sessionId!==id||!portal?.perfil.admin||teleBulkBusy)return;
  teleBulkBusy=true;updateTeleConfig();let ok=0,failed=0;
  try{for(const u of targets){if(sessionId!==id||!portal?.perfil.admin)break;try{await call('caf-plus-telemetria',{acao:'configurar',analista:u.id,habilitado:true});ok++;}catch{failed++;}}
  if(sessionId===id){await loadMetrics();notice(ok+' ativação(ões) concluída(s); '+failed+' falha(s).',failed>0);}}
  finally{teleBulkBusy=false;if(sessionId===id)updateTeleConfig();}
 });
};

const reviewLabels={pendente:'Pendente',confirmada:'Convergência confirmada',excepcionalidade:'Excepcionalidade',incompativel:'Revisão cadastral indicada'};
let reviewRows=[],reviewTotal=0;
function clearReviews(){reviewRows=[];reviewTotal=0;$('review-panel').hidden=true;$('review-body').replaceChildren();$('review-export').disabled=true;set('review-status','');}
function reviewMatches(){
 const q=$('review-search').value.trim().toLowerCase(),digits=q.replace(/\D/g,''),state=$('review-filter').value;
 return reviewRows.filter(r=>(!state||r.status===state)&&(!q||[r.cnpj,r.family,r.family_name,r.request_id,r.analyst,...r.cnaes].some(x=>String(x||'').toLowerCase().includes(q))||(/^\d/.test(q)&&digits&&[r.cnpj,...r.cnaes].some(x=>x.includes(digits)))));
}
function renderReviews(){
 const rows=reviewMatches();$('review-body').replaceChildren();$('review-export').disabled=!rows.length;
 set('review-status',rows.length+' de '+reviewRows.length+' ocorrência(s) exibidas · '+reviewTotal+' no período'+(reviewTotal>reviewRows.length?' (limite de 1.000; reduza o período/analista)':'')+'.');
 for(const r of rows){
  const tr=el('tr'),supplier=el('td'),family=el('td'),cnaes=el('td'),analyst=el('td'),state=el('td');
  supplier.append(el('strong',r.cnpj),el('p','Solicitação '+r.request_id,'hint'));
  family.append(el('strong',r.family),el('p',r.family_name||'','hint'),el('p',r.family_count+' ocorrência(s) da família no período','hint'));
  const details=el('details'),summary=el('summary',r.cnaes.length+' CNAE(s) · '+r.source);details.append(summary,el('p',r.cnaes.map(c=>c.replace(/^(\d{4})(\d)(\d{2})$/,'$1-$2/$3')+(c===r.primary_cnae?' (principal)':'')).join(', ')),el('p','Base: '+r.catalog_version,'hint'));cnaes.append(details);
  analyst.append(el('strong',r.analyst||'—'),el('p',date(r.received_at),'hint'));
  const select=el('select');for(const [k,label] of Object.entries(reviewLabels)){const o=el('option',label);o.value=k;select.append(o);}select.value=r.status;
  const save=el('button','Salvar revisão','btn secondary');save.type='button';save.onclick=()=>{
   const value=select.value,id=sessionId,seq=metricSequence;if(!portal?.perfil.admin||!Object.hasOwn(reviewLabels,value))return;
   confirmAction('Registrar '+reviewLabels[value]+' para a família '+r.family+'? Nenhuma alteração será feita no CAF ou na base.',async()=>{
    if(id!==sessionId||seq!==metricSequence||!portal?.perfil.admin)return;
    save.disabled=true;try{await call('caf-plus-telemetria',{acao:'revisar_convergencia',instalacao:r.installation_id,evento:r.event_id,situacao:value});
     if(id===sessionId&&seq===metricSequence){r.status=value;renderReviews();notice('Revisão registrada.');}
    }catch{if(id===sessionId)notice('Não foi possível registrar a revisão.',true);}finally{save.disabled=false;}
   });
  };state.append(select,save);tr.append(supplier,family,cnaes,analyst,state);$('review-body').append(tr);
 }
}
async function loadReviews(seq,id,days,target){
 $('review-panel').hidden=false;set('review-status','Consultando apontamentos…');
 try{
  const d=await call('caf-plus-telemetria',{acao:'convergencias',dias:days,analista:target});
  if(seq!==metricSequence||id!==sessionId||!portal?.perfil.admin)return;
  if(!Array.isArray(d.rows)||!Number.isFinite(d.total))throw Error();
  reviewRows=d.rows.filter(r=>typeof r.cnpj==='string'&&Array.isArray(r.cnaes)&&Object.hasOwn(reviewLabels,r.status));reviewTotal=d.total;renderReviews();
 }catch{if(seq===metricSequence&&id===sessionId)set('review-status','Apontamentos indisponíveis. Confira a migração 006 e a atualização da função de telemetria.');}
}
$('review-search').oninput=renderReviews;$('review-filter').onchange=renderReviews;
$('review-export').onclick=()=>{
 if(!portal?.perfil.admin||$('review-panel').hidden)return;
 const rows=reviewMatches();if(!rows.length)return;
 const safe=x=>{let v=String(x??'');if(/^[=+@\-\t\r]/.test(v))v="'"+v;return '"'+v.replaceAll('"','""')+'"';};
 const data=[['CNPJ','Solicitação','Família','Descrição família','CNAE principal','CNAEs','Origem','Analista','Data','Versão base','Revisão'],...rows.map(r=>[r.cnpj,r.request_id,r.family,r.family_name,r.primary_cnae,r.cnaes.join(' | '),r.source,r.analyst,date(r.received_at),r.catalog_version,reviewLabels[r.status]])].map(x=>x.map(safe).join(';')).join('\r\n');
 const url=URL.createObjectURL(new Blob(['\ufeff',data],{type:'text/csv;charset=utf-8'})),a=el('a');a.href=url;a.download='CAF-Plus-Convergencias.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
$('tele-report').onclick=()=>{
 const r=reportContext;if(!r||r.id!==sessionId||$('tele-results').hidden)return;
 const w=window.open('','_blank');if(!w){notice('Permita a abertura da janela para emitir o relatório.',true);return;}
 w.opener=null;const doc=w.document;doc.title='CAF Plus — Relatório operacional';
 const add=(tag,value,parent=doc.body)=>{const n=doc.createElement(tag);n.textContent=value;parent.append(n);return n;};
 const style=add('style','body{font:14px Arial,sans-serif;color:#17243b;margin:32px}h1{font-size:23px}h2{font-size:17px;margin-top:24px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:7px;text-align:left}p{line-height:1.5}@media print{button{display:none}tr{break-inside:avoid}}',doc.head);
 add('h1','CAF Plus — Relatório de Inteligência Operacional');add('p',r.scope+' | Últimos '+r.days+' dia(s) | Consulta: '+date(r.at));
 const section=(title,rows)=>{add('h2',title);const t=add('table','');for(const [label,...ids] of rows){const tr=add('tr','',t);add('th',label,tr);add('td',ids.map(id=>$(id).textContent).join(' · '),tr);}};
 section('Validação de solicitações', [['Conclusões','tele-final','tele-outcomes'],['Aberturas','tele-open','tele-close'],['Tempo até decisão','tele-time','tele-p90'],['Foco','tele-focus'],['Latência CAF','tele-latency'],['Rejeições','tele-rejections','tele-item-actions'],['Tipos','tele-types']]);
 const reportStats=(scope,title)=>{if(!r.stats)return;const block=r.stats[scope]||{};add('h2',title);const t=add('table','');const h=add('tr','',t);['Indicador','N','Mínimo','Média','Mediana','P90','Máximo','Soma'].forEach(x=>add('th',x,h));for(const [key,label] of Object.entries(timeLabels)){const stats=block[key]||{};const tr=add('tr','',t);[label,Number.isInteger(stats.count)?num(stats.count):num(0),...timeStatKeys.map(k=>metricTime(stats[k]))].forEach(x=>add('td',x,tr));} };
 reportStats('validation','Distribuição dos tempos — Validação');
 if(r.batch){const b=r.batch;add('h2','Avaliação experimental de famílias');add('p',num(b.operations)+' lotes observados · '+num(b.approved)+' aprovações · '+num(b.rejected)+' rejeições confirmadas · '+num(b.interrupted+b.unconfirmed)+' lotes não concluídos. '+num(b.approved+b.rejected)+' de '+num(b.selected)+' selecionadas; duração mediana '+metricTime(b.median_ms)+'. Avaliações já incluídas nos totais nativos; não somar novamente.');}if(r.termOK)reportStats('terms','Distribuição dos tempos — Termos');
 const reasons=(title,id,headers)=>{add('h2',title);const t=add('table','');const h=add('tr','',t);headers.forEach(x=>add('th',x,h));for(const row of $(id).children){const tr=add('tr','',t);for(const cell of row.children)add('td',cell.textContent,tr);}};
 reasons('Motivos finais','tele-reasons',['Item','Motivo','Quantidade']);add('p',$('tele-coverage').textContent);
 if(r.termOK){section('Termos de Concordância e Veracidade',[['Decisões','term-final','term-outcomes'],['Consultas dos anexos','term-open','term-close'],['Tempo até decisão','term-time','term-p90'],['Foco','term-focus'],['Latência CAF','term-latency'],['Rejeições','term-rejected']]);reasons('Motivos dos termos','term-reasons',['Motivo','Quantidade']);add('p',$('term-coverage').textContent);}else add('p','Indicadores de termos indisponíveis nesta consulta.');
 add('p','Amostra de eventos observados pela extensão; não substitui registros oficiais do CAF. Tempo em foco não equivale a produtividade.');const b=add('button','Imprimir / salvar PDF');b.onclick=()=>w.print();
};

$('store-install').onclick=()=>{if(!busy&&storeUrl&&portal?.acesso.habilitado&&portal.acesso.usuario_ativo){const a=el('a');a.href=storeUrl;a.target='_blank';a.rel='noopener noreferrer';document.body.append(a);a.click();a.remove();}};
$('store-save').onclick=async()=>{if(busy||!storeReady||!portal?.perfil.admin)return;const raw=$('store-url').value.trim(),url=raw?officialStoreUrl(raw):null;if(raw&&!url){notice('Informe o endereço da extensão CAF Digital Plus na Chrome Web Store.',true);return;}const stamp=epoch;setBusy(true);try{const {error}=await client.from('caf_plus_distribuicao').update({url}).eq('id',1).select('id').single();if(error)throw error;if(stamp!==epoch)return;if(storeUrl!==url){storeCache=null;}storeUrl=url;$('store-url').value=url||'';notice('Distribuição atualizada.');void syncStoreIfDue(stamp);}catch{if(stamp===epoch)notice('Não foi possível salvar a distribuição.',true);}finally{if(stamp===epoch)setBusy(false);}};

$('local-check').onclick=()=>{if(portal&&!localChecking)void checkLocal();};
$('release-upload').onchange=()=>{if(portal)render();};
$('release-publish').onclick=()=>{
 if(busy||!portal?.perfil.admin||!uploadReady())return;
 const file=$('release-upload').files[0],notes=$('release-upload-notes').value.trim();
 confirmAction('Publicar '+file.name+' como pacote de contingência para a administração? A versão será lida do manifesto.',async()=>{
  if(busy||!portal?.perfil.admin)return;
  const stamp=epoch;setBusy(true);notice('Enviando e verificando o arquivo…');
  try{
   const payload=new window.parent.Blob([await file.arrayBuffer()],{type:'application/octet-stream'});
   const res=await call('caf-plus-releases',payload,{'Content-Type':'application/octet-stream','x-caf-release-notes':encodeURIComponent(notes)});
   if(stamp!==epoch)return;
   if(!releaseValid(res.release))throw Error('Publicação inválida');
   portal.release=res.release;$('release-upload').value='';$('release-upload-notes').value='';notice('Pacote ZIP v'+res.release.versao+' publicado.');
  }catch(e){if(stamp===epoch)notice(explain(e),true);}
  finally{if(stamp===epoch)setBusy(false);}
 });
};

// Distribuição calculada na consulta existente do painel.
const timeLabels={decision:'Até a decisão',focus:'Em foco',latency:'Resposta do CAF'};
const timeStatKeys=['min','mean','median','p90','max','sum'];
const validTime=v=>Number.isFinite(v)&&v>=0;
const timeDetails={
 decision:'Da abertura observada até o envio da decisão.',
 focus:'Tempo com a aba visível e focada; não mede produtividade.',
 latency:'Tempo da requisição final confirmada pelo CAF.'
};
const timeFieldLabels={min:'Mínimo',median:'Mediana',p90:'P90',max:'Máximo',sum:'Tempo acumulado'};
function clearTimeStats(){
 for(const prefix of ['tele','term']){
  $(prefix+'-time-stats').replaceChildren();
  set(prefix+'-time-coverage','');set(prefix+'-time-stats-hint','');
 }
}
function renderTimeCard(key,label,x,legacy,distributionAvailable){
 const count=Number.isInteger(x?.count)&&x.count>=0?x.count:distributionAvailable?0:null;
 const hasMean=count>0&&validTime(x?.mean),median=count>0&&validTime(x?.median)?x.median:!distributionAvailable&&validTime(legacy?.median)?legacy.median:null;
 const card=el('article',undefined,'kpi time-card '+(key==='decision'?'blue':'neutral'));
 const heading=el('div',undefined,'time-card-heading');
 const title=el('div',undefined,'kpi-label');
 const icon=el('span',({decision:'◷',focus:'◉',latency:'↔'})[key],'kpi-icon');icon.setAttribute('aria-hidden','true');
 title.append(icon,el('span',label));heading.append(title,el('span',count===null?'N —':'N '+num(count),'time-n'));card.append(heading);
 const hero=el('div',undefined,'time-primary');
 hero.append(el('span',hasMean||median===null?'Tempo médio':'Mediana · média indisponível','time-caption'),el('strong',metricTime(hasMean?x.mean:median),'tele-number'));card.append(hero);
 card.append(el('p',count===0?'Nenhum registro de tempo neste período.':timeDetails[key],'kpi-detail time-explain'));
 const ordered=['min','median','p90','max'];
 const rangeOK=count>0&&ordered.every(k=>validTime(x?.[k]))&&hasMean&&x.min<=x.median&&x.median<=x.p90&&x.p90<=x.max&&x.min<=x.mean&&x.mean<=x.max;
 if(rangeOK){
  // Escala própria de 0 ao máximo por indicador; pistas distintas evitam sobreposição.
  const chart=el('div',undefined,'time-range');chart.setAttribute('aria-hidden','true');
  const pos=v=>Math.max(0,Math.min(100,x.max===0?0:100*v/x.max));
  const track=el('div',undefined,'time-track');
  const interval=el('span',undefined,'time-interval');interval.style.left=pos(x.min)+'%';interval.style.width=(pos(x.max)-pos(x.min))+'%';track.append(interval);
  for(const k of ['min','max','median','mean','p90']){
   const marker=el('span',undefined,'time-marker time-marker-'+k);marker.style.left=pos(x[k])+'%';marker.title=(k==='mean'?'Média':timeFieldLabels[k])+': '+metricTime(x[k]);track.append(marker);
  }
  chart.append(track);
  const axis=el('div',undefined,'time-axis');axis.append(el('span','0 s'),el('span',metricTime(x.max)));chart.append(axis);
  card.append(chart);
 }
 const details=el('dl',undefined,'time-details');
 for(const [k,label] of Object.entries(timeFieldLabels)){
  const item=el('div',undefined,'time-detail time-detail-'+k);
  const value=count>0&&validTime(x?.[k])?x[k]:!distributionAvailable&&k==='median'?median:!distributionAvailable&&k==='p90'&&validTime(legacy?.p90)?legacy.p90:null;
  item.append(el('dt',label),el('dd',metricTime(value)));details.append(item);
 }
 card.append(details);return card;
}
function renderTimeStats(stats,d={}){
 const available=!!stats&&typeof stats==='object'&&!Array.isArray(stats);
 for(const [prefix,scope] of [['tele','validation'],['term','terms']]){
  const host=$(prefix+'-time-stats');host.replaceChildren();
  const p=prefix==='term'?'term_':'';
  const legacy={decision:{median:d[p+'median_ms'],p90:d[p+'p90_ms']},focus:{median:d[p+'median_focus_ms']},latency:{median:d[p+'median_caf_ms']}};
  for(const [key,label] of Object.entries(timeLabels))host.append(renderTimeCard(key,label,stats?.[scope]?.[key],legacy[key],available));
  const timed=d[p+'timed'],finalized=d[p+'finalized'];
  set(prefix+'-time-coverage',Number.isInteger(timed)&&Number.isInteger(finalized)?num(timed)+' de '+num(finalized)+' decisões com abertura observada no período.':'');
  set(prefix+'-time-stats-hint',available?'N = registros usados em cada indicador. Cada gráfico tem escala própria (traço azul: média; ponto: mediana; traço amarelo: P90). P90 é o tempo até o qual estão aproximadamente 90% dos registros. Os tempos acumulados podem se sobrepor e não equivalem a horas líquidas trabalhadas.':'Distribuição indisponível. Aplique a migração 007; exibimos apenas as medianas e o P90 disponíveis, sem estimar médias.');
 }
}
const validRid=x=>typeof x==='string'&&/^[1-9]\d{0,10}$/.test(x);
const requestTypes={inscricao:'Inscrição',alteracao:'Alteração',atualizacao_documento:'Atualização documental',nao_informado:'Não informado'};
const finalNames={4:'Indeferida',5:'Deferida',7:'Deferida parcialmente',8:'Deferida'};
const termNames={9:'Aceito',10:'Rejeitado'};
const eventNames={open:'Abertura observada',close:'Saída sem conclusão',item:'Avaliação de item',final:'Conclusão da validação',term_open:'Consulta dos anexos do termo',term_close:'Saída sem decisão do termo',term_final:'Decisão do termo'};
const requestLink=id=>{const a=el('a',id,'request-link');a.href='https://www.cadastrodefornecedores.saeb.ba.gov.br/resumo-solicitacao/'+id;a.target='_blank';a.rel='noopener noreferrer';a.title='Abrir resumo no CAF (nova aba)';return a;};
const intCount=n=>Number.isInteger(n)&&n>=0?num(n):'—';
const badgeResult=(text,cls)=>el('span',text,'result-badge '+cls);
function closeRequestDetail(){
 detailSeq++;detailId=null;detailPage=0;detailTotal=0;
 if($('request-detail-dialog').open)$('request-detail-dialog').close();
 $('request-detail-summary').replaceChildren();$('request-detail-events').replaceChildren();
 $('request-detail-prev').disabled=true;$('request-detail-next').disabled=true;set('request-detail-page','—');
}
function clearRequests(){
 requestSeq++;requestPage=0;requestTotal=0;requestLoaded=false;requestSearch=null;
 $('request-search').value='';$('request-body').replaceChildren();$('request-prev').disabled=true;$('request-next').disabled=true;set('request-page','—');set('request-status','Selecione a subaba para consultar.');closeRequestDetail();
}
function listPager(page,total,size){
 const last=Math.max(1,Math.ceil(total/size));return 'Página '+(page+1)+' de '+last+' · '+num(total)+' registro(s)';
}
function renderRequestList(d){
 $('request-body').replaceChildren();
 for(const r of d.rows){
  if(!validRid(r.request_id))continue;
  const tr=el('tr'),rid=el('td');rid.append(requestLink(r.request_id));
  const result=el('td');result.append(badgeResult(finalNames[r.final_code]||'Sem conclusão observada',r.final_code===7?'warning':r.final_code===4?'danger':finalNames[r.final_code]?'good':'muted'));
  const term=el('td');term.append(badgeResult(termNames[r.term_code]||'—',r.term_code===9?'good':r.term_code===10?'danger':'muted'));
  const actions=el('td'),btn=el('button','Detalhes','btn secondary');btn.type='button';btn.onclick=()=>openRequestDetail(r.request_id);actions.append(btn);
  tr.append(rid,el('td',r.analyst||'—'),el('td',(requestTypes[r.request_type]||'Não informado')+' / '+(['CRC','CRS','Candidato'].includes(r.certificate)?r.certificate:'—')),result,term,el('td',metricTime(r.duration_ms)),el('td',metricTime(r.foreground_ms)),el('td',metricTime(r.latency_ms)),el('td',intCount(r.validation_sessions)+' / '+intCount(r.term_sessions)),el('td',date(r.last_at)),actions);$('request-body').append(tr);
 }
 set('request-status',d.total===0?'Nenhuma solicitação observada no escopo.':'Registros recebidos no escopo selecionado.');set('request-page',listPager(d.page,d.total,25));
 $('request-prev').disabled=d.page===0;$('request-next').disabled=(d.page+1)*25>=d.total;
}
async function loadRequests(page){
 const scope=reportContext;if(!portal?.perfil.admin||!scope||scope.id!==sessionId||metricView!=='requests'||!Number.isInteger(page)||page<0)return;
 const seq=++requestSeq,metric=metricSequence;requestLoaded=true;
 $('request-prev').disabled=true;$('request-next').disabled=true;$('request-body').replaceChildren();set('request-status','Consultando solicitações…');set('request-page','—');
 try{
  const d=await call('caf-plus-telemetria',{acao:'solicitacoes',dias:scope.days,analista:scope.target,solicitacao:requestSearch,pagina:page});
  if(seq!==requestSeq||metric!==metricSequence||scope.id!==sessionId||!portal?.perfil.admin)return;
  if(!Array.isArray(d.rows)||!Number.isInteger(d.total)||d.total<0||d.page!==page||d.page_size!==25)throw Error();
  requestPage=page;requestTotal=d.total;renderRequestList(d);
 }catch{if(seq===requestSeq&&metric===metricSequence)set('request-status','Consulta indisponível. Confira a migração 007 e a função de telemetria. Use Pesquisar para tentar novamente.');}
}
$('request-search-form').addEventListener('submit',e=>{
 e.preventDefault();if(!portal?.perfil.admin||metricView!=='requests')return;
 const value=$('request-search').value.trim();if(value&&!validRid(value)){set('request-status','Informe o número exato da solicitação.');return;}
 requestSearch=value||null;loadRequests(0);
});
$('request-prev').onclick=()=>{if(requestPage>0)loadRequests(requestPage-1);};
$('request-next').onclick=()=>{if((requestPage+1)*25<requestTotal)loadRequests(requestPage+1);};
$('request-detail-close').onclick=closeRequestDetail;
$('request-detail-dialog').addEventListener('close',()=>{if(!$('request-detail-dialog').open){detailSeq++;detailId=null;}});
async function openRequestDetail(id){
 if(!portal?.perfil.admin||!validRid(id)||!reportContext)return;closeRequestDetail();
 detailId=id;detailPage=0;set('request-detail-title','Solicitação '+id);set('request-detail-scope',reportContext.scope+' · últimos '+reportContext.days+' dia(s)');
 try{$('request-detail-dialog').showModal();}catch{detailId=null;return;}
 await loadRequestDetail(0);
}
function detailCard(label,value){
 const card=el('div',undefined,'detail-stat');card.append(el('span',label,'muted'),el('strong',value));return card;
}
function describeItem(x){
 if(!x||typeof x!=='object')return 'Item não identificado';
 return (docNames[x.kind]?.[x.code]||itemNames[x.kind]||'Item')+(x.family?' '+x.family:x.code?' · cód. '+x.code:'')+(x.status?' · '+x.status:'');
}
function appendReasons(host,reasons){
 if(!Array.isArray(reasons)||!reasons.length)return;
 const ul=el('ul');for(const r of reasons)ul.append(el('li',(r.label||'Descrição não capturada')+' (cód. '+r.code+')'));host.append(ul);
}
function renderRequestDetail(d){
 const summary=d.summary||{},h=$('request-detail-summary');h.replaceChildren();
 h.append(detailCard('Sessões de Validação',intCount(summary.validation_sessions)),detailCard('Sessões de Termos',intCount(summary.term_sessions)),detailCard('Avaliações aprovadas',intCount(summary.item_approved)),detailCard('Avaliações rejeitadas',intCount(summary.item_rejected)),detailCard('Soma Validação · '+intCount(summary.validation_measured)+' sessões medidas',metricTime(summary.validation_sum_ms)),detailCard('Soma Termos · '+intCount(summary.term_measured)+' sessões medidas',metricTime(summary.term_sum_ms)));
 h.append(el('p','As somas usam uma saída/conclusão por sessão com abertura confirmada. Sessões simultâneas podem se sobrepor; não equivalem a horas líquidas de trabalho. Avaliações podem ser revertidas.','detail-caveat'));
 const events=$('request-detail-events');events.replaceChildren();
 for(const r of d.rows){
  const box=el('article',undefined,'timeline-event'),head=el('div',undefined,'timeline-head');
  head.append(el('strong',eventNames[r.kind]||'Evento'),el('span',date(r.received_at),'muted'));box.append(head,el('p',(r.analyst||'—')+' · sessão '+String(r.episode_id||'—').slice(0,8),'hint'));
  const desc=r.kind==='final'?finalNames[r.final_code]||'Resultado desconhecido':r.kind==='term_final'?termNames[r.term_code]||'Resultado desconhecido':r.kind==='item'?describeItem(r.item):'';
  if(desc)box.append(el('p',desc,'event-desc'));
  const timing=[];if(r.opening_observed&&Number.isFinite(r.duration_ms))timing.push('Tempo observado: '+metricTime(r.duration_ms),'Em foco: '+metricTime(r.foreground_ms));else if(['final','term_final','close','term_close'].includes(r.kind))timing.push(r.opening_observed?'Duração não registrada':'Sem abertura confirmada no período');
  if(Number.isFinite(r.latency_ms))timing.push('Resposta CAF: '+metricTime(r.latency_ms));if(timing.length)box.append(el('p',timing.join(' · '),'hint'));
  if(r.item)appendReasons(box,r.item.reasons);appendReasons(box,r.reasons);
  if(Array.isArray(r.rejections)&&r.rejections.length){const fold=el('details'),sum=el('summary','Itens rejeitados no resultado ('+r.rejections.length+')');fold.append(sum);for(const item of r.rejections){fold.append(el('p',describeItem(item)));appendReasons(fold,item.reasons);}box.append(fold);}
  if(r.snapshot_partial===true)box.append(el('p','Resultado com lacunas identificadas.','hint'));events.append(box);
 }
 set('request-detail-status',d.total?'Eventos recebidos — mais recentes primeiro.':'Nenhum evento no escopo.');set('request-detail-page',listPager(d.page,d.total,50));
 $('request-detail-prev').disabled=d.page===0;$('request-detail-next').disabled=(d.page+1)*50>=d.total;
}
async function loadRequestDetail(page){
 const scope=reportContext,id=detailId;if(!portal?.perfil.admin||!scope||scope.id!==sessionId||!validRid(id)||!$('request-detail-dialog').open)return;
 const seq=++detailSeq,metric=metricSequence;$('request-detail-events').replaceChildren();$('request-detail-summary').replaceChildren();$('request-detail-prev').disabled=true;$('request-detail-next').disabled=true;set('request-detail-status','Consultando histórico…');set('request-detail-page','—');
 try{
  const d=await call('caf-plus-telemetria',{acao:'solicitacao_detalhe',dias:scope.days,analista:scope.target,solicitacao:id,pagina:page});
  if(seq!==detailSeq||metric!==metricSequence||detailId!==id||scope.id!==sessionId||!portal?.perfil.admin)return;
  if(d.request_id!==id||!Array.isArray(d.rows)||!d.summary||!Number.isInteger(d.total)||d.total<0||d.page!==page||d.page_size!==50)throw Error();
  detailPage=page;detailTotal=d.total;renderRequestDetail(d);
 }catch{if(seq===detailSeq&&detailId===id)set('request-detail-status','Histórico indisponível. Feche e tente novamente.');}
}
$('request-detail-prev').onclick=()=>{if(detailPage>0)loadRequestDetail(detailPage-1);};
$('request-detail-next').onclick=()=>{if((detailPage+1)*50<detailTotal)loadRequestDetail(detailPage+1);};
