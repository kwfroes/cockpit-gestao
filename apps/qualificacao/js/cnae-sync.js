/* Revisão explícita, sem escrita direta nas tabelas. */
window.QTCnaeSync = (() => {
 const client=()=>window.supabaseClient;
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const digits=x=>String(x??'').replace(/\D/g,'');
 const format=d=>d.slice(0,4)+'-'+d[4]+'/'+d.slice(5);
 const rpc=async(name,args={})=>{const {data,error}=await client().rpc(name,args);if(error)throw error;return data;};
 let busy=false, dialog, previousFocus;
 function modal(title,body,actions){
   if(!dialog){dialog=document.createElement('dialog');dialog.id='qt-sync-dialog';dialog.className='qt-sync-dialog';document.body.append(dialog);dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});dialog.addEventListener('close',()=>previousFocus?.focus());}
   dialog.innerHTML='<h2>'+esc(title)+'</h2><div class="qt-sync-body">'+body+'</div><footer></footer>';
   for(const [label,fn] of actions){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=()=>run(fn);dialog.querySelector('footer').append(b);}
   if(!dialog.open){previousFocus=document.activeElement;dialog.showModal();}
 }
 async function run(fn){if(busy)return;busy=true;try{await fn();}catch(e){modal('Operação não concluída', '<p>'+esc(e.message||e)+'</p>',[['Fechar',()=>dialog.close()]]);}finally{busy=false;}}
 async function authorized(){if(!await rpc('qt_cnae_autorizado'))throw Error('Acesso restrito à administração e responsáveis da CGCF.');}
 async function sync(){
   await authorized();
   modal('Sincronizar com IBGE','<p>Consultando catálogo oficial...</p>',[]);
   const [rows,response]=await Promise.all([QTCnaeData.load(),fetch('https://servicodados.ibge.gov.br/api/v2/cnae/subclasses',{cache:'no-store',signal:AbortSignal.timeout(60000)})]);
   if(!response.ok)throw Error('IBGE indisponível: '+response.status);
   const data=await response.json();if(!Array.isArray(data)||data.length<1000)throw Error('Lista oficial incompleta.');
   const map=new Map(rows.map(r=>[digits(r.codigo),r])), seen=new Set(), changes=[], review=[];
   for(const x of data){
      const d=digits(x.id).padStart(7,'0'), sec=x.classe?.grupo?.divisao?.secao?.id;
      if(d.length!==7||seen.has(d)||!x.descricao||!/^[A-U]$/.test(sec))throw Error('Resposta oficial inválida ou duplicada.');
      seen.add(d);const old=map.get(d);
      if(old&&old.situacao!=='vigente'){review.push(format(d)+' — situação '+old.situacao+' no banco; revisar manualmente');continue;}
      // Preserva capitalização editorial quando a única diferença é caixa.
      const desc=String(x.descricao).trim();
      const equal=old&&old.descricao.trim().toLocaleLowerCase('pt-BR')===desc.toLocaleLowerCase('pt-BR');
      if(!old||!equal||old.secao!==sec)changes.push({codigo:format(d),descricao:equal?old.descricao:desc,secao:sec,anterior:old?.descricao??null,secao_anterior:old?.secao??null});
   }
   if(seen.size<Math.max(1000,rows.filter(r=>r.situacao==='vigente').length*.9))throw Error('Lista oficial suspeitamente reduzida.');
   for(const r of rows)if(r.situacao==='vigente'&&!seen.has(digits(r.codigo)))review.push(r.codigo+' — ausente no IBGE; revisar possível extinção');
   const body='<p>'+changes.length+' alterações propostas; '+review.length+' situações para revisão manual.</p>'+changes.map(a=>'<details><summary>'+esc(a.codigo)+' — '+(a.anterior===null?'Novo':'Alteração')+'</summary><p>Anterior: '+esc(a.anterior)+' ('+esc(a.secao_anterior)+')</p><p>Nova: '+esc(a.descricao)+' ('+esc(a.secao)+')</p></details>').join('')+review.map(a=>'<p>'+esc(a)+'</p>').join('');
   modal('Revisão da sincronização',body,[['Cancelar',()=>dialog.close()],...(changes.length?[['Aplicar alterações',async()=>{const result=await rpc('qt_sincronizar_cnae',{alteracoes:changes});window.qtCnaeLog?.('SINCRONIZAR_CNAE',{total:result.length});modal('Sincronização concluída','<p>'+result.length+' registros gravados. Recarregue o módulo para atualizar a base local.</p>',[['Recarregar',()=>location.reload()]]);}]]:[])]);
 }
 function report(rows,meta,kind){
   const headers=['Família','Descrição da família','CNAE','Descrição anterior','Nova descrição','Resultado','Responsável','Data'];
   const values=rows.map(r=>[r.familia,r.nome,r.codigo,r.anterior,r.nova,'Corrigido',meta.user,meta.date]);
   if(kind==='csv'){
     const cell=v=>'"'+String(v??'').replace(/^[=+@\-\t\r]/,"'$&").replace(/"/g,'""')+'"';
     const text=[headers,...values].map(r=>r.map(cell).join(';')).join('\r\n');
     const url=URL.createObjectURL(new Blob(['\uFEFF',text],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='correcoes-cnae.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
   }else{
     const doc=new window.jspdf.jsPDF();let y=18;const line=(str)=>{for(const l of doc.splitTextToSize(String(str),180)){if(y>280){doc.addPage();y=18;}doc.text(l,15,y);y+=5;}};
     doc.setFontSize(14);line('Relatório de correções de CNAE');doc.setFontSize(10);line(meta.user+' | '+meta.date);line(rows.length+' vínculos corrigidos');
     for(const r of values){line(r[0]+' — '+r[1]+' | '+r[2]);line('Anterior: '+(r[3]??''));line('Nova: '+r[4]);line('Resultado: Corrigido');y+=3;}doc.save('correcoes-cnae.pdf');
   }
 }
 async function correct(code=null){
   await authorized(); const args={codigo_filtro:code?digits(code):null,aprovado:null};
   const rows=await rpc('qt_corrigir_descricoes',args);const families=new Map();
   for(const r of rows){const k=String(r.familia);if(!families.has(k))families.set(k,[]);families.get(k).push(r);}
   const body='<p>'+rows.length+' vínculos • '+families.size+' famílias • '+new Set(rows.map(r=>digits(r.codigo))).size+' CNAEs</p>'+[...families.values()].map(list=>'<details><summary>'+esc(list[0].familia)+' — '+esc(list[0].nome)+' ('+list.length+')</summary>'+list.map(r=>'<p><b>'+esc(r.codigo)+'</b><br>Anterior: '+esc(r.anterior)+'<br>Nova: '+esc(r.nova)+'</p>').join('')+'</details>').join('');
   modal('Revisar correções de descrição',body,[['Cancelar',()=>dialog.close()],...(rows.length?[['Confirmar correções',async()=>{
     const {data}=await client().auth.getUser();const meta={user:data?.user?.email||data?.user?.id||'Usuário autenticado',date:new Date().toLocaleString('pt-BR')};
     const actual=await rpc('qt_corrigir_descricoes',{...args,aprovado:rows});
     window.qtCnaeLog?.('CORRIGIR_DESCRICOES_CNAE',{total:actual.length,familias:families.size});
     modal('Correções concluídas','<p>'+actual.length+' vínculos efetivamente corrigidos em '+families.size+' famílias. Nenhuma falha: transação concluída.</p><p>'+esc(meta.user)+' — '+esc(meta.date)+'</p>',[['Exportar CSV',()=>report(actual,meta,'csv')],['Exportar PDF',()=>report(actual,meta,'pdf')],['Recarregar',()=>location.reload()]]);
   }]]:[])]);
 }
 async function backup(){const rows=await QTCnaeData.load();const a=document.createElement('a');const url=URL.createObjectURL(new Blob([JSON.stringify(rows,null,2)],{type:'application/json'}));a.href=url;a.download='cnae_catalogo-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 return {sync:()=>run(sync),correct:c=>run(()=>correct(c)),backup:()=>run(backup)};
})();
