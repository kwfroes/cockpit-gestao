/* Cockpit Guide PDF — motor compartilhado, versão 1.3.0. */
(() => {
  'use strict';
  const CDN='https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
  const LOGO='data:image/png;base64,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';
  let pending;
  const load=()=>{
    if(window.jspdf?.jsPDF)return Promise.resolve(window.jspdf.jsPDF);
    if(!pending)pending=new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.src=CDN;script.async=true;
      const timeout=setTimeout(()=>fail('Tempo limite ao carregar o gerador PDF.'),20000);
      const fail=message=>{clearTimeout(timeout);script.remove();reject(Error(message));};
      script.onload=()=>{clearTimeout(timeout);if(window.jspdf?.jsPDF)resolve(window.jspdf.jsPDF);else fail('Gerador PDF indisponível.');};
      script.onerror=()=>fail('Não foi possível carregar o gerador PDF. Verifique a conexão.');
      document.head.append(script);
    }).catch(e=>{pending=null;throw e;});
    return pending;
  };
  const str=(s,max=2000)=>typeof s==='string'&&s.trim().length>0&&s.length<=max;
  const list=(a,max=40)=>Array.isArray(a)&&a.length<=max&&a.every(x=>str(x));
  function validate(g){
    if(!g||![1,2].includes(g.schema_version)||!str(g.app,120)||!str(g.version,30)||!str(g.objetivo)||!Array.isArray(g.secoes)||!g.secoes.length||g.secoes.length>50)throw Error('Guia inválido ou versão de schema incompatível.');
    if(g.schema_version===2){
      if(!str(g.revisao_manual,30))throw Error('Revisão do manual inválida.');
      for(const section of g.secoes){
        if(!section||!str(section.titulo,150)||!Array.isArray(section.blocos)||!section.blocos.length||section.blocos.length>60)throw Error('Capítulo inválido.');
        for(const b of section.blocos){
          if(!b||!['texto','subtitulo','passos','lista','tabela','exemplo','dica','atencao','interface'].includes(b.tipo))throw Error('Bloco inválido.');
          if(['passos','lista'].includes(b.tipo)){if(!list(b.itens)||!b.itens.length)throw Error('Lista inválida.');}
          else if(b.tipo==='tabela'){
            if(!Array.isArray(b.linhas)||!b.linhas.length||b.linhas.length>40||!b.linhas.every(r=>Array.isArray(r)&&r.length===2&&r.every(v=>str(v))))throw Error('Tabela inválida.');
          } else if(!str(b.texto))throw Error('Texto inválido.');
        }
      }
      return g;
    }
    for(const s of g.secoes)if(!s||!str(s.titulo,150)||(!s.texto&&!s.passos?.length)|| (s.texto!==undefined&&!str(s.texto))||(s.passos!==undefined&&!list(s.passos))||(s.dicas!==undefined&&!list(s.dicas))||(s.advertencias!==undefined&&!list(s.advertencias)))throw Error('Seção inválida no guia.');
    return g;
  }
  function build(JS,guide){
    const g=validate(guide), doc=new JS({orientation:'portrait',unit:'mm',format:'a4'});
    const W=210,H=297,M=17,B=275;let y=0;
    const navy=[25,49,85], teal=[13,118,110], gray=[52,65,83];
    const color=c=>doc.setTextColor(...c);
    const font=(size,bold=false,c=gray)=>{doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(size);color(c);};
    function page(first=false){
      if(!first)doc.addPage();
      if(first){
        doc.setFillColor(...navy);doc.rect(0,0,W,3,'F');
        doc.addImage(LOGO,'PNG',W/2-10,12,20,20,'cockpit-logo');
        font(12,true,navy);doc.text('Cockpit Gestão',W/2,40,{align:'center'});
        font(21,true,navy);
        const title=doc.splitTextToSize(g.app,W-2*M);
        let top=51;
        for(const line of title){doc.text(line,W/2,top,{align:'center'});top+=9;}
        font(14,false,teal);doc.text(g.schema_version===2?'Manual de Utilização':'Guia de Utilização',W/2,top+1,{align:'center'});
        font(9,false,gray);doc.text('Versão '+g.version+(g.schema_version===2?'  |  Manual '+g.revisao_manual:''),W/2,top+8,{align:'center'});
        doc.setDrawColor(...teal);doc.setLineWidth(.8);doc.line(M,top+14,W-M,top+14);
        doc.setLineWidth(.2);y=top+23;
      }else{
        doc.setFillColor(...navy);doc.rect(0,0,W,3,'F');
        doc.addImage(LOGO,'PNG',M,7,9,9,'cockpit-logo');
        font(10,true,navy);doc.text('Cockpit Gestão',M+13,11);
        font(9,false,gray);doc.text(g.schema_version===2?'Manual de Utilização':'Guia de Utilização',W-M,11,{align:'right'});
        doc.setDrawColor(203,213,225);doc.line(M,20,W-M,20);
        y=29;
      }
    }
    function ensure(h){if(y+h>B)page();}
    function paragraph(text,{size=11,bold=false,c=gray,indent=0,after=3}={}){
      font(size,bold,c);const lh=size*.43;
      const lines=doc.splitTextToSize(String(text),W-2*M-indent);
      for(const line of lines){ensure(lh);font(size,bold,c);doc.text(line,M+indent,y);y+=lh;}
      y+=after;
    }
    function note(label,text,warning){
      const c=warning?[146,64,14]:teal;
      font(10,false,c);
      const lines=doc.splitTextToSize(label+': '+text,W-2*M-10);
      for(const line of lines){ensure(6);doc.setFillColor(...(warning?[255,247,230]:[236,253,245]));doc.rect(M,y-4,W-2*M,6,'F');font(10,false,c);doc.text(line,M+5,y);y+=6;}
      y+=3;
    }
    page(true);
    paragraph(g.objetivo,{after:7});
    if(g.schema_version===2){
      font(15,true,navy);paragraph('Sumário',{size:15,bold:true,c:navy,after:3});
      const entries=[];
      g.secoes.forEach((s,i)=>{
        font(10,false);const lines=doc.splitTextToSize(String(i+1).padStart(2,'0')+'  '+s.titulo,W-2*M-15);
        ensure(lines.length*5+2);entries.push({page:doc.getNumberOfPages(),y});
        lines.forEach(line=>{font(10,false,navy);doc.text(line,M,y);y+=5;});y+=2;
      });
      function row(label,value){
        const left=60,right=W-2*M-left;
        font(10,true,navy);const a=doc.splitTextToSize(label,left-8);
        font(10,false,gray);const b=doc.splitTextToSize(value,right-8);
        const n=Math.max(a.length,b.length);
        for(let i=0;i<n;i++){
          ensure(5);doc.setFillColor(241,245,249);doc.rect(M,y-4,left,5,'F');
          font(10,true,navy);if(a[i])doc.text(a[i],M+4,y);
          font(10,false,gray);if(b[i])doc.text(b[i],M+left+4,y);y+=5;
        }
        doc.setDrawColor(203,213,225);doc.line(M,y-3,W-M,y-3);y+=3;
      }
      g.secoes.forEach((s,i)=>{
        page();entries[i].target=doc.getNumberOfPages();
        paragraph(String(i+1).padStart(2,'0')+'  '+s.titulo,{size:18,bold:true,c:navy,after:5});
        for(const b of s.blocos){
          if(b.tipo==='subtitulo'){ensure(18);paragraph(b.texto,{size:13,bold:true,c:teal,after:3});}
          else if(b.tipo==='passos'||b.tipo==='lista')b.itens.forEach((v,j)=>paragraph((b.tipo==='passos'?(j+1)+'. ':'• ')+v,{indent:3,after:3}));
          else if(b.tipo==='tabela')b.linhas.forEach(r=>row(...r));
          else if(b.tipo==='texto')paragraph(b.texto,{after:5});
          else note({exemplo:'Exemplo prático',dica:'Dica',atencao:'Atenção',interface:'Na tela'}[b.tipo],b.texto,b.tipo==='atencao');
        }
      });
      for(const e of entries){doc.setPage(e.page);font(10,true,navy);doc.text(String(e.target),W-M,e.y,{align:'right'});}
    }else g.secoes.forEach((s,i)=>{
      ensure(22);paragraph(String(i+1).padStart(2,'0')+'  '+s.titulo,{size:14,bold:true,c:navy,after:3});
      if(s.texto)paragraph(s.texto);
      (s.passos||[]).forEach((p,j)=>paragraph((j+1)+'. '+p,{indent:3,after:2}));
      (s.dicas||[]).forEach(d=>note('Dica',d,false));
      (s.advertencias||[]).forEach(d=>note('Atenção',d,true));
      y+=4;
    });
    const pages=doc.getNumberOfPages();
    const date=new Date().toLocaleDateString('pt-BR');
    for(let p=1;p<=pages;p++){doc.setPage(p);doc.setDrawColor(203,213,225);doc.line(M,282,W-M,282);font(8,false,gray);doc.text('Cockpit Gestão | v'+g.version+' | '+date,M,288);doc.text(p+' / '+pages,W-M,288,{align:'right'});}
    doc.setProperties({title:(g.schema_version===2?'Manual de utilização — ':'Guia de utilização — ')+g.app,author:'Cockpit Gestão',subject:'Guia do usuário'});
    return doc;
  }
  async function generate(url,{expectedVersion}={}){
    const resolved=new URL(url,location.href);
    if(resolved.origin!==location.origin)throw Error('O guia deve estar na mesma origem do aplicativo.');
    const res=await fetch(resolved,{cache:'no-cache'});
    if(!res.ok)throw Error('Guia indisponível (HTTP '+res.status+').');
    const g=validate(await res.json());
    if(expectedVersion&&g.version!==expectedVersion)throw Error('Guia desatualizado. Atualize o aplicativo e tente novamente.');
    const JS=await load();
    const name=g.app.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'');
    const filename=(g.schema_version===2?'Manual-':'Guia-')+name+'-'+g.version.replace(/[^a-zA-Z0-9.-]/g,'')+'.pdf';
    return {blob:build(JS,g).output('blob'),filename};
  }
  function save({blob,filename}){
    const url=URL.createObjectURL(blob), a=document.createElement('a');
    a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  async function download(url,options){
    save(await generate(url,options));
  }
  window.CockpitGuidePDF=Object.freeze({download,generate,save,build,validate});
})();
