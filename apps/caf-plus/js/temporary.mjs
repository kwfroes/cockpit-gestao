// Painel independente. Nenhum código convencional ou evento operacional é alterado.
export function temporaryPanel({client,isAdmin,sessionStamp,confirmAction}){
 const admin=document.getElementById('tab-admin'),metrics=document.getElementById('tab-metrics');
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
 const btn=(text,cls='btn secondary')=>{const b=el('button',text,cls);b.type='button';return b;};
 const format=v=>v?new Date(v).toLocaleString('pt-BR',{timeZone:'America/Bahia'}):'—';
 const number=v=>Number.isFinite(Number(v))?Number(v).toLocaleString('pt-BR'):'—';
 const card=el('article',null,'card'),head=el('div',null,'section-head'),info=el('div'),status=el('p','Atualize para consultar as licenças temporárias.','hint');
 const create=btn('Gerar licença','btn primary'),refresh=btn('Atualizar'),actions=el('div',null,'actions');
 info.append(el('h2','Licenças temporárias'),status);actions.append(refresh,create);head.append(info,actions);card.append(head);
 const list=el('div',null,'devices'),codeBox=el('div',null,'code-box');codeBox.hidden=true;
 const code=el('input');code.readOnly=true;code.autocomplete='off';code.setAttribute('aria-label','Código temporário exibido uma vez');const copy=btn('Copiar código');
 codeBox.append(el('p','Código de uso único, exibido somente nesta emissão. Expira se não for ativado até o prazo indicado.'),code,copy);card.append(codeBox,list);admin.insertBefore(card,admin.children[1]||null);
 const metric=el('article',null,'card'),mt=el('div',null,'section-head'),mInfo=el('div'),mStatus=el('p','Dados de demonstrações, separados da equipe.','hint'),mList=el('div',null,'devices');
 const period=el('select');for(const n of [1,7,30,90]){const o=el('option',n===1?'Últimas 24 horas':'Últimos '+n+' dias');o.value=n;period.append(o);}period.value='7';period.setAttribute('aria-label','Período da telemetria temporária');
 mInfo.append(el('h2','Telemetria de licenças temporárias'),mStatus);mt.append(mInfo,period,btn('Atualizar'));metric.append(mt,mList);metric.hidden=true;metrics.insertBefore(metric,metrics.children[1]||null);
 const dialog=el('dialog',null,'admin-detail-dialog');dialog.setAttribute('aria-label','Gerar licença temporária');const form=el('form');form.append(el('h2','Gerar licença temporária'));
 const field=(label,input)=>{const l=el('label',label);l.append(input);form.append(l);return input;};
 const name=field('Identificação',el('input'));name.required=true;name.maxLength=120;name.placeholder='Ex.: Demonstração — Diretoria';
 const duration=field('Validade após ativação',el('select'));for(const [v,l] of [[60,'1 hora'],[240,'4 horas'],[480,'8 horas'],[1440,'24 horas'],[4320,'3 dias'],[10080,'7 dias'],['fixed','Data e hora personalizada (Bahia)']]){const o=el('option',l);o.value=v;duration.append(o);}duration.value='240';
 const fixed=field('Data e hora final (horário de Brasília/Bahia)',el('input'));fixed.type='datetime-local';fixed.parentElement.hidden=true;
 duration.onchange=()=>{fixed.parentElement.hidden=duration.value!=='fixed';fixed.required=duration.value==='fixed';};
 const checkbox=(label,checked=false)=>{const r=el('label',null,'check'),i=el('input');i.type='checkbox';i.checked=checked;r.append(i,document.createTextNode(' '+label));form.append(r);return i;};
 const approval=checkbox('Autorizar aprovação assistida'),rejection=checkbox('Autorizar rejeição em lote'),telemetry=checkbox('Registrar telemetria separada (informe o beneficiário)',true);
 const note=el('p','O código é de uso único. A reserva ocupa uma das cinco vagas e expira em até 24 horas sem ativação.','hint');form.append(note);
 const cancel=btn('Cancelar'),submit=el('button','Gerar código','btn primary');submit.type='submit';const foot=el('div',null,'actions');foot.append(cancel,submit);form.append(foot);dialog.append(form);document.body.append(dialog);cancel.onclick=()=>dialog.close();
 let seq=0,busy=false,last=null,view='home',owner=null;
 const authorized=()=>isAdmin()===true;
 function clear(){seq++;busy=false;refresh.disabled=false;submit.disabled=false;last=null;code.value='';codeBox.hidden=true;list.replaceChildren();mList.replaceChildren();metric.hidden=true;status.textContent='Atualize para consultar as licenças temporárias.';mStatus.textContent='Dados de demonstrações, separados da equipe.';create.disabled=true;if(dialog.open)dialog.close();}
 function draw(data){
  last=data;status.textContent=data.ocupadas+' / '+data.limite+' vagas reservadas ou ativas. Licenças convencionais não são afetadas.';
  create.disabled=busy||data.ocupadas>=data.limite;
  list.replaceChildren();mList.replaceChildren();
  for(const l of data.licencas||[]){
   const r=el('div',null,'device'),details=el('div');details.append(el('strong',l.nome),el('p',({ativa:'Ativa',aguardando:'Aguardando ativação',expirada:'Expirada',revogada:'Revogada'})[l.estado]+' · '+(l.expira_em?'Vence: '+format(l.expira_em):'Ativar até: '+format(l.codigo_expira_em)),'hint'),el('p','Aprovação: '+(l.aprovar?'sim':'não')+' · Rejeição: '+(l.rejeitar?'sim':'não')+' · Telemetria: '+(l.telemetria?'sim':'não'),'hint'));r.append(details);
   if(['ativa','aguardando'].includes(l.estado)){const revoke=btn('Revogar','btn danger');revoke.onclick=()=>confirmAction('Revogar esta licença temporária? A autorização no servidor termina imediatamente.',()=>load({p_acao:'revogar',p_id:l.id}));r.append(revoke);}
   list.append(r);
   const m=el('div',null,'device'),stats=l.indicadores||{};m.append(el('strong',l.nome),el('p','Aberturas: '+number(stats.aberturas)+' · Conclusões: '+number(stats.conclusoes)+' · Termos: '+number(stats.termos)+' · Avaliações aprovadas: '+number(stats.aprovadas)+' · rejeitadas: '+number(stats.rejeitadas)+' · Lotes: '+number(stats.lotes)+' · Famílias confirmadas em lotes: '+number(stats.confirmadas),'hint'));if(stats.mediana_ms!=null)m.append(el('p','Mediana até conclusão: '+number(Math.round(stats.mediana_ms/1000))+' s','hint'));mList.append(m);
  }
  if(!data.licencas?.length){list.append(el('p','Nenhuma licença temporária emitida.','hint'));mList.append(el('p','Nenhuma licença temporária emitida.','hint'));}
  mStatus.textContent='Período selecionado · estes registros não entram nas métricas da equipe.';
 }
 async function load(args={p_acao:'listar'},plain=null){
  if(!authorized()||busy)return false;const ticket=++seq,stamp=sessionStamp();busy=true;create.disabled=true;refresh.disabled=true;
  try{
   const {data,error}=await client().rpc('caf_plus_temporaria_admin',{...args,p_dias:Number(period.value)});
   if(ticket!==seq||stamp!==sessionStamp()||!authorized())return false;
   if(error||data?.erro||!Array.isArray(data?.licencas))throw Error(data?.erro==='SEM_VAGAS_TEMPORARIAS'?'Todas as cinco vagas estão ocupadas.':'Não foi possível consultar as licenças. Confira a migração 014.');
   draw(data);if(plain&&view==='admin'){code.value=plain;codeBox.hidden=false;dialog.close();}return true;
  }catch(e){if(ticket===seq&&stamp===sessionStamp()){status.textContent=e.message;mStatus.textContent=e.message;note.textContent=e.message;}return false;}
  finally{if(ticket===seq){busy=false;refresh.disabled=false;create.disabled=!last||last.ocupadas>=last.limite;}}
 }
 refresh.onclick=()=>load();mt.lastChild.onclick=()=>load();period.onchange=()=>load();
 copy.onclick=async()=>{if(!authorized()||!code.value)return;try{await navigator.clipboard.writeText(code.value);}catch{code.select();}};
 create.onclick=()=>{if(!authorized()||busy||!last||last.ocupadas>=5)return;code.value='';codeBox.hidden=true;form.reset();duration.value='240';duration.onchange();note.textContent='O código é de uso único. A reserva expira em até 24 horas sem ativação.';dialog.showModal();};
 form.onsubmit=async e=>{
  e.preventDefault();if(!authorized()||busy||!name.value.trim())return;submit.disabled=true;
  const stamp=sessionStamp();
  try{
   const plain='TEMP-'+Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('').toUpperCase().match(/.{8}/g).join('-');
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(plain))),b=>b.toString(16).padStart(2,'0')).join('');
   if(!authorized()||stamp!==sessionStamp())return;
   const custom=duration.value==='fixed',until=custom?new Date(fixed.value+'-03:00'):null;
   if(custom&&(!Number.isFinite(+until)||+until<=Date.now()||+until>Date.now()+30*86400000)){note.textContent='Informe data futura, até 30 dias.';return;}
   await load({p_acao:'gerar',p_nome:name.value.trim(),p_hash:hash,p_minutos:custom?43200:Number(duration.value),p_fixa:custom?until.toISOString():null,p_aprovar:approval.checked,p_rejeitar:rejection.checked,p_telemetria:telemetry.checked},plain);
  }finally{submit.disabled=false;}
 };
 return {clear,open(tab){const stamp=sessionStamp();if(owner!==stamp){clear();owner=stamp;}view=tab;if(!authorized()){clear();return;}metric.hidden=tab!=='metrics';if(tab!=='admin'){code.value='';codeBox.hidden=true;if(dialog.open)dialog.close();}if(tab==='admin'||tab==='metrics')void load();}};
}
