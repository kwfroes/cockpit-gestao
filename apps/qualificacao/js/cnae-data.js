/* Fonte única do catálogo interno: Supabase. Não consulta arquivos estáticos. */
window.QTCnaeData = (() => {
 let pending=null;
 const digits=x=>String(x??'').replace(/\D/g,'');
 const format=d=>d.slice(0,4)+'-'+d[4]+'/'+d.slice(5);
 async function fetchRows(){
   const client=window.supabaseClient;
   if(!client)throw Error('Sessão Supabase indisponível.');
   const rows=[];const size=1000;
   for(let from=0;;from+=size){
     const {data,error}=await client.from('cnae_catalogo').select('codigo, descricao, secao, situacao, sucessores, sucessores_origem, observacao, versao_cnae, atualizado_em').order('codigo',{ascending:true}).range(from,from+size-1);
     if(error)throw error;if(!Array.isArray(data))throw Error('Resposta inválida do catálogo.');
     rows.push(...data);if(data.length<size)break;
   }
   const valid=rows.filter(x=>x.situacao==='vigente');
   if(valid.length<1000 || valid.some(x=>digits(x.codigo).length!==7 || !String(x.descricao??'').trim()) || new Set(valid.map(x=>digits(x.codigo))).size!==valid.length)throw Error('Catálogo CNAE incompleto ou inválido no Supabase.');
   return rows;
 }
 function load(){if(!pending)pending=fetchRows().finally(()=>pending=null);return pending;}
 function dictionary(rows){return rows.filter(x=>x.situacao==='vigente').map(x=>({CNAE:format(digits(x.codigo)),DESCRIÇÃO:x.descricao,SECAO:x.secao}));}
 return {load,dictionary};
})();
