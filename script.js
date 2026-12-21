(() => {
  'use strict';
  const DB=window.LANGSIR_DB,STORAGE='formLangsirJakkGapeka2026V1',SHIFT='HARIAN';
  const minutes=t=>{const [h,m]=String(t||'0:0').split(':').map(Number);return h*60+m;};
  /* KA tanpa jam (mis. KA tambahan yang jamnya belum ada) ditaruh paling akhir. */
  const hasTime=k=>/^\d{1,2}:\d{2}$/.test(k?.time||'');
  const sortMinutes=k=>hasTime(k)?minutes(k.time):9999;
  /* Jam mulai langsir otomatis = jam KA + LANGSIR_DB.startOffsetMinutes (bawaan 4 menit). */
  const START_OFFSET=Number.isFinite(window.LANGSIR_DB?.startOffsetMinutes)?window.LANGSIR_DB.startOffsetMinutes:4;
  const startTimeFor=k=>{if(!hasTime(k))return '';const t=(minutes(k.time)+START_OFFSET)%1440;return `${String(Math.floor(t/60)).padStart(2,'0')}:${String(t%60).padStart(2,'0')}`;};
  const sortKA=list=>[...list].sort((a,b)=>sortMinutes(a)-sortMinutes(b)||a.type.localeCompare(b.type));
  const KA=sortKA(window.KA_LIST);
  /* KA Nataru: daftar resmi dari database.js + KA yang ditambah sendiri di perangkat ini. */
  const NATARU_BASE=(window.KA_NATARU||[]).map(k=>({...k,nataru:true}));
  const nataruAll=()=>sortKA([...NATARU_BASE,...(state.data.nataru||[]).map(k=>({...k,nataru:true,custom:true}))]);
  /* Langsir KRL: pola tetap dari database.js (KA_KRL). */
  const KRL=sortKA((window.KA_KRL||[]).map(k=>({...k,type:'K',krl:true})));
  const krlPoint=t=>/^JAKK /.test(t)?`JALUR ${t.slice(5)}`:t;
  const krlSteps=k=>(k?.steps||[]).map(([from,to])=>({train_code:k.code,from_track:from,to_track:to,via:'',signals:'',switches:'',movement:`${k.code} LANGSIR KRL DARI ${krlPoint(from)} KE ${krlPoint(to)}.`,verified:false}));
  const krlPattern=k=>(k.steps||[]).map(([from,to],i)=>i===0?`${from} → ${to}`:`→ ${to}`).join(' ');
  const kaInfo=(type,code)=>allShiftOrders().find(k=>k.type===type&&k.code===code);
  const $=(s,root=document)=>root.querySelector(s),$$=(s,root=document)=>[...root.querySelectorAll(s)];
  const unique=values=>[...new Set(values.filter(Boolean))];
  const reverse=values=>[...values].reverse();
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const state={shift:SHIFT,view:'ALL',formType:'R',hourFrom:0,hourTo:24,editing:'',data:loadData(),routes:[],selected:new Set()};

  function loadData(){let data;try{data=JSON.parse(localStorage.getItem(STORAGE));}catch{data=null;}data=data||{records:{},counters:{},duty:{}};if(!Array.isArray(data.nataru))data.nataru=[];return data;}
  function saveData(){localStorage.setItem(STORAGE,JSON.stringify(state.data));window.Autosave?.changed();}
  function localDate(){const d=new Date(),pad=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;}
  const dayNames=['MINGGU','SENIN','SELASA','RABU','KAMIS','JUMAT','SABTU'];
  function automaticDay(date=$('#serviceDate').value){if(!date)return '';const d=new Date(`${date}T00:00:00`);return Number.isNaN(d.getTime())?'':dayNames[d.getDay()];}
  function syncDayControl(){const auto=automaticDay(),option=$('#serviceDay option[value=""]');if(option)option.textContent=auto?`Otomatis — ${auto}`:'Otomatis';$('#dayHint').textContent=$('#serviceDay').value?'Pilihan manual':'Mengikuti tanggal';}
  function currentServiceDay(){return $('#serviceDay').value||automaticDay();}
  function label(key){if(key.startsWith('dao-'))return 'DAO '+key.slice(4);const found=DB.jakkTracks.find(x=>x[0]===key);return 'JAKK '+(found?.[1]||key);}
  function levelSwitches(origin,targetLevel){const start=DB.level[origin]??targetLevel,step=start<=targetLevel?1:-1,out=[];for(let n=start;step>0?n<=targetLevel:n>=targetLevel;n+=step)out.push(...(DB.levelSwitches[n]||[]));return unique(out);}
  function daoInternalSwitches(from,to){
    if(!from||!to||from===to)return [];
    const graph=new Map();
    for(const [a,b] of DB.daoEastEdges||[]){if(!graph.has(a))graph.set(a,[]);if(!graph.has(b))graph.set(b,[]);graph.get(a).push(b);graph.get(b).push(a);}
    const queue=[[from,[from]]],seen=new Set([from]);
    while(queue.length){const [node,path]=queue.shift();for(const next of graph.get(node)||[]){if(seen.has(next))continue;const nextPath=[...path,next];if(next===to)return nextPath.filter(item=>/^W/.test(item));seen.add(next);queue.push([next,nextPath]);}}
    return [];
  }
  function routeId(from,to,via=''){return [from,to,via].join('|');}
  function buildRoutes(){
    const routes=[];
    for(const jakk of DB.serviceTracks)for(const [dao] of DB.daoTracks){
      const exact=DB.verifiedRoutes[`${jakk}|${dao}`],signals=exact?.signals||[DB.startSignals[jakk],'L44B'],jakkW=exact?.jakk||DB.jakkDaoSwitches[jakk],daoW=exact?.dao||DB.daoWestSwitches[dao];
      routes.push({id:routeId(label(jakk),label(dao)),from:label(jakk),to:label(dao),via:'',signals,switches:[...jakkW,...daoW],verified:!!exact?.verified||DB.verifiedJakkDao===true,movement:'{{ka}} LANGSIR DARI JALUR {{dari}} KE JALUR {{ke}}.'});
      routes.push({id:routeId(label(dao),label(jakk)),from:label(dao),to:label(jakk),via:'',signals:['L46A','L44A'],switches:[...daoW].reverse().concat([...jakkW].reverse()),verified:!!exact?.verified||DB.verifiedJakkDao===true,movement:'{{ka}} LANGSIR DARI JALUR {{dari}} KE JALUR {{ke}}.'});
    }
    for(const jakk of DB.serviceTracks)for(const [entry] of DB.daoTracks)for(const [coupling] of DB.daoTracks){
      if(entry===coupling)continue;
      const via=`MASUK DAO ${entry.slice(4)} UNTUK GANDENG`,internal=daoInternalSwitches(entry,coupling);
      routes.push({id:routeId(label(jakk),label(coupling),via),from:label(jakk),to:label(coupling),via,signals:[DB.startSignals[jakk],'L44B'],switches:unique([...DB.jakkDaoSwitches[jakk],...(DB.daoWestSwitches[entry]||[]),...internal]),verified:DB.verifiedJakkDao===true&&DB.verifiedDaoTopology===true&&internal.length>0,movement:`{{ka}} LANGSIR DARI JALUR {{dari}} MASUK JALUR ${entry.slice(4)} DAO, GANDENG RANGKAIAN DI JALUR ${coupling.slice(4)} DAO.`});
    }
    for(const [origin] of DB.jakkTracks)for(const cabin of DB.cabinSignals)for(const target of DB.serviceTracks){
      const via=`DEPAN KABIN ${cabin}`;
      routes.push({id:routeId(label(origin),label(target),via),from:label(origin),to:label(target),via,signals:unique([DB.startSignals[origin],cabin]),switches:unique([...levelSwitches(origin,DB.cabinLevel[cabin]),...reverse(levelSwitches(target,DB.cabinLevel[cabin]))]),verified:false,movement:`{{ka}} LANGSIR DARI JALUR {{dari}} KE DEPAN KABIN ${cabin}, GANDENG RANGKAIAN DI JALUR ${target.slice(5).toUpperCase()} JAKK.`});
    }
    return routes;
  }
  state.routes=buildRoutes();

  const dutyKey=()=>`${$('#serviceDate').value}|${state.shift}`;
  const recordKey=(code,type=state.formType)=>`${$('#serviceDate').value}|${state.shift}|${type}|${code}`;
  const selectionKey=(type,code)=>`${type}|${code}`;
  const inHours=k=>{if(!hasTime(k))return true;const h=Math.floor(minutes(k.time)/60),{hourFrom:f,hourTo:t}=state;if(f===t)return true;return f<t?h>=f&&h<t:h>=f||h<t;};
  const visibleOrders=()=>{if(state.view==='KOSONG')return [];const source=state.view==='NATARU'?nataruAll():state.view==='KRL'?KRL:KA,list=source.filter(k=>(state.view==='R'||state.view==='L'?k.type===state.view:true)&&inHours(k)),f=state.hourFrom;const wrap=k=>hasTime(k)?(minutes(k.time)-f*60+1440)%1440:9999;return state.hourFrom>state.hourTo?list.sort((a,b)=>wrap(a)-wrap(b)):list;};
  const allShiftOrders=()=>sortKA([...KA,...nataruAll(),...KRL]);
  const selectedOrders=()=>allShiftOrders().filter(({code,type})=>state.selected.has(selectionKey(type,code)));
  const codePair=code=>code.startsWith('R')?'L'+code.slice(1):'R'+code.slice(1);
  const roman=['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'];
  function nextNumber(date){const next=(state.data.counters[date]||0)+1;state.data.counters[date]=next;return next;}
  function numberText(n,date){const d=new Date(`${date}T00:00:00`);return `${String(n).padStart(3,'0')}/${roman[d.getMonth()]}/JAKK/${d.getFullYear()}`;}
  function splitPerson(value){const parts=value.split('/').map(x=>x.trim());return {name:parts[0]||'',nipp:parts.slice(1).join('/')};}
  function currentDuty(){return state.data.duty[dutyKey()]||{};}
  function staff(){const duty=currentDuty();return {'SCHOWING':splitPerson(duty.staffSchowing||''),'PLR':splitPerson(duty.staffPlr||''),'MAS':splitPerson(duty.staffMas||''),'PAP/PPKA':splitPerson(duty.staffPap||'')};}

    function loadDuty(){const d=currentDuty();$('#serviceDay').value=d.serviceDay||'';syncDayControl();$('#startTime').value=d.startTime||'';$('#endTime').value=d.endTime||'';$('#staffSchowing').value=d.staffSchowing||'';$('#staffPlr').value=d.staffPlr||'';$('#staffMas').value=d.staffMas||'';$('#staffPap').value=d.staffPap||'';}
  function saveDuty(){state.data.duty[dutyKey()]={serviceDay:$('#serviceDay').value,startTime:$('#startTime').value,endTime:$('#endTime').value,staffSchowing:$('#staffSchowing').value,staffPlr:$('#staffPlr').value,staffMas:$('#staffMas').value,staffPap:$('#staffPap').value};saveData();}
  function describe(record){
    if(!record)return 'Jalur belum diisi — tetap masuk Excel';
    if(record.input?.mode==='bagasi')return 'Langsir 1 kereta bagasi<br>'+record.steps.map((s,i)=>`${i+1}. ${s.train_code}: ${s.from_track||'Jalur kosong'} → ${s.to_track||'Jalur kosong'}`).join('<br>');
    if(record.type==='L'&&record.input)return `1. JAKK VII → ${record.input.entry||'DAO kosong'}, gandeng ${record.input.coupling||'DAO kosong'}<br>2. ${record.input.coupling||'DAO kosong'} → ${record.input.return||'JAKK kosong'}`;
    return record.steps.map((s,i)=>`${i+1}. ${s.from_track||'Jalur kosong'} → ${s.to_track||'Jalur kosong'}`).join('<br>');
  }
  function render(){
    const visible=visibleOrders(),selected=selectedOrders(),pages=Math.ceil(selected.length/2),selectAll=$('#selectAllShift');
    const savedVisible=visible.filter(k=>state.data.records[recordKey(k.code,k.type)]).length,selectedVisible=visible.filter(k=>state.selected.has(selectionKey(k.type,k.code))).length;
    $$('.type-tabs button').forEach(b=>b.classList.toggle('active',b.dataset.view===state.view));
    $$('[data-preset]').forEach(b=>b.classList.toggle('on',b.dataset.preset===`${state.hourFrom},${state.hourTo}`));
    const hh=n=>String(n).padStart(2,'0')+':00';
    const blank=state.view==='KOSONG';
    $('#blankPanel').hidden=!blank;$$('.hour-filter,.selection-bar,.toolbar,#trainList,.bottom-bar').forEach(el=>el.hidden=blank);
    $('#addNataru').hidden=state.view!=='NATARU';
    $('#nCount').textContent=`${nataruAll().length} KA`;$('#kCount').textContent=`${KRL.length} KA`;
    if(blank)updateBlankSummary();
    $('#listTitle').textContent=(state.view==='R'?'Langsir Rangkaian':state.view==='L'?'Lok Dinas':state.view==='NATARU'?'KA Nataru':state.view==='KRL'?'Langsir KRL':'Semua langsir reguler')+` · ${hh(state.hourFrom)}–${hh(state.hourTo)}`;
    $('#listMeta').textContent=`${visible.length} tampil · ${savedVisible} sudah diisi · ${selectedVisible} dicentang`;
    $('#allCount').textContent=`${KA.length} form`;$('#rCount').textContent=`${KA.filter(k=>k.type==='R').length} KA`;$('#lCount').textContent=`${KA.filter(k=>k.type==='L').length} lok`;
    $('#selectionHint').textContent=`${selectedVisible} dari ${visible.length} yang tampil · total ${selected.length} dipilih`;
    selectAll.checked=visible.length>0&&selectedVisible===visible.length;selectAll.indeterminate=selectedVisible>0&&selectedVisible<visible.length;
    $('#savedSummary').textContent=selected.length?`${selected.length} form dipilih · ${pages} lembar Letter`:'Belum ada form dipilih';
    $('#downloadExcel').disabled=$('#downloadExcelBottom').disabled=selected.length===0;
    $('#clearSelection').disabled=selected.length===0;
    let lastHour=-1;
    $('#trainList').innerHTML=visible.length?visible.map(k=>{
      const record=state.data.records[recordKey(k.code,k.type)],checked=state.selected.has(selectionKey(k.type,k.code)),hour=hasTime(k)?Math.floor(minutes(k.time)/60):99;
      const head=hour!==lastHour?`<div class="hour-head">${hour===99?'JAM BELUM ADA':`JAM ${String(hour).padStart(2,'0')}.00`}</div>`:'';lastHour=hour;
      if(k.type==='K')return `${head}<article class="train-row ${checked?'selected':''}"><label class="form-check" title="Pilih ${esc(k.code)} untuk dicetak"><input type="checkbox" data-select-code="${esc(k.code)}" data-select-type="K" ${checked?'checked':''}><span></span></label><div class="train-time">${esc(hasTime(k)?k.time:'--:--')}<small>KRL</small></div><b class="train-code">${esc(k.code)}<span class="tag krl">KRL</span></b><div class="route-text"><span class="train-name">Langsir KRL · pola tetap${hasTime(k)?` · mulai langsir ${startTimeFor(k)}`:''}</span>${krlSteps(k).map((st,i)=>`${i+1}. ${esc(st.from_track)} → ${esc(st.to_track)}`).join('<br>')}</div><div class="row-actions"><span class="krl-note">Siap cetak</span></div></article>`;
      const timeLabel=k.type==='R'?'DATANG':'LOK DINAS',extra=(k.type==='R'?`tiba DAO ${k.dao}`:`brkt JAKK ${k.jakk} · ${k.ket}`)+(hasTime(k)?` · mulai langsir ${startTimeFor(k)}`:'')+(k.perkiraan?' · jam perkiraan':'');
      return `${head}<article class="train-row ${record?'saved':''} ${checked?'selected':''}"><label class="form-check" title="Pilih ${esc(k.code)} untuk dicetak"><input type="checkbox" data-select-code="${esc(k.code)}" data-select-type="${k.type}" ${checked?'checked':''}><span></span></label><div class="train-time">${esc(hasTime(k)?k.time:'--:--')}<small>${timeLabel}</small></div><b class="train-code">${esc(k.code)}<span class="tag ${k.type==='R'?'r':''}">${k.type}</span>${k.nataru?'<span class="tag nataru">NATARU</span>':''}</b><div class="route-text"><span class="train-name">${esc(k.name)} · ${esc(k.relasi)} · ${esc(extra)}</span>${record?'<b>Sudah disimpan</b>':''}${describe(record)}</div><div class="row-actions"><button class="edit-route" data-code="${esc(k.code)}" data-type="${k.type}">${record?'Ubah jalur':'Isi jalur'}</button>${k.custom?`<button class="del-nataru" type="button" data-del-nataru="${esc(k.code)}">Hapus KA</button>`:''}</div></article>`;
    }).join(''):`<div class="empty-list">${state.view==='NATARU'&&!nataruAll().length?'Belum ada KA Nataru. Tekan + Tambah KA Nataru.':'Tidak ada KA pada rentang jam ini.'}</div>`;
    window.Autosave?.changed();
  }

  function options(values,current,placeholder){return `<option value="">${placeholder}</option>`+values.map(v=>`<option value="${esc(v)}" ${v===current?'selected':''}>${esc(v)}</option>`).join('');}
  function routeById(id){return state.routes.find(r=>r.id===id);}
  const serviceLabels=()=>DB.serviceTracks.map(label);
  const daoLabels=()=>DB.daoTracks.map(([key])=>label(key));
  const shortTrack=track=>String(track||'').replace(/^JAKK |^DAO /,'');
  /* Jalur yang belum diisi dicetak sebagai spasi kosong agar bisa ditulis tangan. */
  const SPASI='      ';
  const isi=track=>track?` ${shortTrack(track)} `:SPASI;
  const blankMovement=code=>`${code} LANGSIR DARI JALUR${SPASI}KE JALUR${SPASI}DAO.`;
  const directRoute=(from,to)=>state.routes.find(r=>r.from===from&&r.to===to&&!r.via);
  function couplingRoute(from,entry,coupling){
    if(entry===coupling)return directRoute(from,coupling);
    const via=`MASUK DAO ${shortTrack(entry)} UNTUK GANDENG`;
    return state.routes.find(r=>r.from===from&&r.to===coupling&&r.via===via);
  }
  function routeResult(route,movement){
    if(!route)return 'Jalur belum lengkap. Form tetap masuk Excel; jalur, sinyal, dan wesel yang belum tersedia akan dikosongkan.';
    return `<b>Sinyal:</b> ${esc(route.signals.join(', '))}<br><b>Wesel:</b> ${esc(route.switches.join(', '))}<br><b>Perintah:</b> ${esc(movement)}${route.verified?'':'<span class="source-warning">Status sumber: belum terverifikasi</span>'}`;
  }
  function rStage1Html(code){return `<div class="stage-head"><b>Pergerakan 1 · ${esc(code)}</b><small>Rangkaian masuk DAO</small></div><div class="stage-grid"><label>Dari jalur<select class="r-from">${options(serviceLabels(),'','Pilih VII, VIII, atau IX')}</select></label><label>Ke jalur DAO<select class="r-dao">${options(daoLabels(),'','Pilih jalur DAO')}</select></label></div><div class="stage-result">Pilih jalur asal dan jalur DAO.</div>`;}
  function rStage2Html(code){return `<div class="stage-head"><b>Pergerakan 2 · ${esc(code)}</b><small>Terisi otomatis dari gerakan 1</small></div><div class="stage-grid"><label>Dari jalur DAO<span class="auto-field r-auto-dao">Otomatis dari gerakan 1</span></label><label>Ke jalur<select class="r-return">${options(serviceLabels(),'','Pilih VII, VIII, atau IX')}</select></label></div><div class="stage-result">Jalur asal otomatis mengikuti tujuan gerakan 1.</div>`;}
  function lStageHtml(code){return `<div class="stage-head"><b>Pergerakan 1 · ${esc(code)}</b><small>Lok masuk dan gandeng di DAO</small></div><div class="stage-grid three"><label>Dari jalur<span class="auto-field">JAKK VII</span></label><label>Masuk jalur DAO<select class="l-entry">${options(daoLabels(),'','Boleh dikosongkan')}</select></label><label>Gandeng jalur DAO<select class="l-coupling">${options(daoLabels(),'','Boleh dikosongkan')}</select></label></div><div class="stage-result">Jalur asal Lok Dinas otomatis JAKK VII.</div>`;}
  function lStage2Html(code){return `<div class="stage-head"><b>Pergerakan 2 · ${esc(code)}</b><small>Setelah gandeng menjadi rangkaian</small></div><div class="stage-grid"><label>Dari jalur DAO<span class="auto-field l-auto-dao">Otomatis dari jalur gandeng</span></label><label>Ke jalur<select class="l-return">${options(serviceLabels(),'','Pilih VII, VIII, atau IX')}</select></label></div><div class="stage-result">Jalur asal R otomatis mengikuti jalur DAO tempat gandeng.</div>`;}
  function updateRPreview(){
    const code=$('#recordKey').value,from=$('.r-from').value,dao=$('.r-dao').value,to=$('.r-return').value,route1=directRoute(from,dao),route2=directRoute(dao,to);
    $('.r-auto-dao').textContent=dao||'Otomatis dari gerakan 1';
    const movement1=route1?`${code} LANGSIR DARI JALUR ${shortTrack(from)} KE JALUR ${shortTrack(dao)} DAO.`:'';
    const movement2=route2?`${codePair(code)} LANGSIR DARI JALUR ${shortTrack(dao)} DAO KE JALUR ${shortTrack(to)}.`:'';
    const result1=$('.stage-result',$('#stage1')),result2=$('.stage-result',$('#stage2'));
    result1.classList.toggle('ready',!!route1);result1.innerHTML=routeResult(route1,movement1);
    result2.classList.toggle('ready',!!route2);result2.innerHTML=routeResult(route2,movement2);
  }
  function updateLPreview(){
    const code=$('#recordKey').value,from='JAKK VII',entry=$('.l-entry').value,coupling=$('.l-coupling').value,to=$('.l-return').value,route1=couplingRoute(from,entry,coupling),route2=directRoute(coupling,to);
    $('.l-auto-dao').textContent=coupling||'Otomatis dari jalur gandeng';
    const movement1=route1?`${code} LANGSIR DARI JALUR VII KE JALUR ${shortTrack(entry)} DAO, GANDENG JALUR ${shortTrack(coupling)} DAO.`:'';
    const movement2=route2?`${codePair(code)} LANGSIR DARI JALUR ${shortTrack(coupling)} DAO KE JALUR ${shortTrack(to)}.`:'';
    const result1=$('.stage-result',$('#stage1')),result2=$('.stage-result',$('#stage2'));
    result1.classList.toggle('ready',!!route1);result1.innerHTML=routeResult(route1,movement1);
    result2.classList.toggle('ready',!!route2);result2.innerHTML=routeResult(route2,movement2);
  }
  function stepsForR(code,input={}){
    const from=input.from||'',dao=input.dao||'',to=input.return||'',route1=directRoute(from,dao),route2=directRoute(dao,to);
    // Jalur kosong: "R53 LANGSIR DARI JALUR … KE JALUR … DAO." dan "L53 LANGSIR DARI JALUR … DAO KE JALUR … ."
    const movement1=route1?`${code} LANGSIR DARI JALUR ${shortTrack(from)} KE JALUR ${shortTrack(dao)} DAO.`:`${code} LANGSIR DARI JALUR${isi(from)}KE JALUR${isi(dao)}DAO.`;
    const movement2=route2?`${codePair(code)} LANGSIR DARI JALUR ${shortTrack(dao)} DAO KE JALUR ${shortTrack(to)}.`:`${codePair(code)} LANGSIR DARI JALUR${isi(dao)}DAO KE JALUR${isi(to)}.`;
    return [
      {train_code:code,route_id:route1?.id||'',from_track:route1?from:'',to_track:route1?dao:'',via:'',signals:route1?.signals.join(', ')||'',switches:route1?.switches.join(', ')||'',movement:movement1,verified:!!route1?.verified},
      {train_code:codePair(code),route_id:route2?.id||'',from_track:route2?dao:'',to_track:route2?to:'',via:'',signals:route2?.signals.join(', ')||'',switches:route2?.switches.join(', ')||'',movement:movement2,verified:!!route2?.verified}
    ];
  }
  function stepsForL(code,input={}){
    const from='JAKK VII',entry=input.entry||'',coupling=input.coupling||'',to=input.return||'',route1=couplingRoute(from,entry,coupling),route2=directRoute(coupling,to);
    // Lok dinas: dari jalur VII ke jalur x DAO, gandeng jalur x DAO.
    // Jalur belum lengkap: "L54 LANGSIR DARI JALUR … KE JALUR … DAO, GANDENG JALUR … DAO." (jalur asal ikut dikosongkan).
    const movement1=route1?`${code} LANGSIR DARI JALUR VII KE JALUR ${shortTrack(entry)} DAO, GANDENG JALUR ${shortTrack(coupling)} DAO.`:`${code} LANGSIR DARI JALUR${SPASI}KE JALUR${isi(entry)}DAO, GANDENG JALUR${isi(coupling)}DAO.`;
    const movement2=route2?`${codePair(code)} LANGSIR DARI JALUR ${shortTrack(coupling)} DAO KE JALUR ${shortTrack(to)}.`:`${codePair(code)} LANGSIR DARI JALUR${isi(coupling)}DAO KE JALUR${isi(to)}.`;
    return [
      {train_code:code,route_id:route1?.id||'',from_track:route1?from:'',to_track:route1?coupling:'',via:'',signals:route1?.signals.join(', ')||'',switches:route1?.switches.join(', ')||'',movement:movement1,verified:!!route1?.verified},
      {train_code:codePair(code),route_id:route2?.id||'',from_track:route2?coupling:'',to_track:route2?to:'',via:'',signals:route2?.signals.join(', ')||'',switches:route2?.switches.join(', ')||'',movement:movement2,verified:!!route2?.verified}
    ];
  }
  /* Opsi langsir 1 kereta bagasi (lihat LANGSIR_DB.bagasi di database.js). */
  const BAG=DB.bagasi||{trains:[]};
  const isBagasiTrain=code=>(BAG.trains||[]).includes(code);
  const bagasiOrigin=()=>label(BAG.origin||'jakk-ix');
  const bagasiStorage=()=>`DAO ${BAG.storageTrack||'11A'}`;
  function stepsForBagasi(code,input={}){
    const from=bagasiOrigin(),dao=input.dao||'',to=input.return||'',storage=bagasiStorage(),store=shortTrack(storage),pair=codePair(code);
    const route1=directRoute(from,dao),daoW=dao?(DB.daoWestSwitches['dao-'+shortTrack(dao)]||[]):[];
    const toSig=BAG.toStorage?.signals||[],backSig=BAG.fromStorage?.signals||[],backW=BAG.fromStorage?.switches||[];
    return [
      {train_code:code,route_id:route1?.id||'',from_track:route1?from:'',to_track:route1?dao:'',via:'',signals:route1?.signals.join(', ')||'',switches:route1?.switches.join(', ')||'',
        movement:route1?`${code} LANGSIR DARI JALUR ${shortTrack(from)} KE JALUR ${shortTrack(dao)} DAO.`:`${code} LANGSIR DARI JALUR ${shortTrack(from)} KE JALUR    DAO.`,verified:!!route1?.verified},
      {train_code:'1 BAGASI',route_id:'',from_track:dao,to_track:dao?storage:'',via:'',signals:dao?toSig.join(', '):'',switches:reverse(daoW).join(', '),
        movement:`LANGSIR 1 KERETA BAGASI DARI JALUR ${dao?shortTrack(dao):'   '} DAO KE JALUR ${store} DAO.`,verified:!!dao},
      {train_code:pair,route_id:'',from_track:to?storage:'',to_track:to,via:'',signals:to?backSig.join(', '):'',switches:to?backW.join(', '):'',
        movement:`${pair} LANGSIR DARI JALUR ${store} DAO KE JALUR ${to?shortTrack(to):'   '}.`,verified:!!to&&backSig.length>0}
    ];
  }
  function currentSteps(code,type,input){if(type==='K')return krlSteps(kaInfo('K',code));return type==='R'?(input?.mode==='bagasi'?stepsForBagasi(code,input):stepsForR(code,input)):stepsForL(code,input);}
  function bagasiStagesHtml(code){
    const pair=codePair(code),storage=bagasiStorage();
    return [
      `<div class="stage-head"><b>Pergerakan 1 · ${esc(code)}</b><small>Rangkaian masuk DAO</small></div><div class="stage-grid"><label>Dari jalur<span class="auto-field">${esc(bagasiOrigin())}</span></label><label>Ke jalur DAO<select class="r-dao">${options(daoLabels(),'','Pilih jalur DAO')}</select></label></div><div class="stage-result"></div>`,
      `<div class="stage-head"><b>Pergerakan 2 · 1 BAGASI</b><small>1 kereta bagasi ke jalur ${esc(shortTrack(storage))}</small></div><div class="stage-grid"><label>Dari jalur DAO<span class="auto-field b-auto-dao">Otomatis dari gerakan 1</span></label><label>Ke jalur<span class="auto-field">${esc(storage)}</span></label></div><div class="stage-result"></div>`,
      `<div class="stage-head"><b>Pergerakan 3 · ${esc(pair)}</b><small>Dari jalur ${esc(shortTrack(storage))} ke emplasemen JAKK</small></div><div class="stage-grid"><label>Dari jalur<span class="auto-field">${esc(storage)}</span></label><label>Ke jalur<select class="r-return">${options(serviceLabels(),'','Pilih VII, VIII, atau IX')}</select></label></div><div class="stage-result"></div>`
    ];
  }
  function stepResult(step,ready){
    if(!ready)return 'Jalur belum lengkap. Form tetap masuk Excel; bagian yang belum diisi akan dikosongkan.';
    const missing=!step.signals&&!step.switches;
    return `<b>Sinyal:</b> ${esc(step.signals||'—')}<br><b>Wesel:</b> ${esc(step.switches||'—')}<br><b>Perintah:</b> ${esc(step.movement)}${missing?'<span class="source-warning">Sinyal dan wesel belum ada di database: kolom keterangan dicetak kosong untuk diisi tangan.</span>':step.verified?'':'<span class="source-warning">Status sumber: belum terverifikasi</span>'}`;
  }
  function updateBagasiPreview(){
    const code=$('#recordKey').value,dao=$('.r-dao').value,to=$('.r-return').value,steps=stepsForBagasi(code,{dao,return:to});
    $('.b-auto-dao').textContent=dao||'Otomatis dari gerakan 1';
    const ready=[!!steps[0].route_id,!!dao,!!to];
    ['#stage1','#stage2','#stage3'].forEach((id,i)=>{const el=$('.stage-result',$(id));el.classList.toggle('ready',ready[i]);el.innerHTML=stepResult(steps[i],ready[i]);});
  }
  function renderRStages(code,mode,values){
    const bagasi=mode==='bagasi';
    if(bagasi){
      $('#routeHelp').textContent=`Langsir 1 kereta bagasi, tiga gerakan: ${code} dari ${bagasiOrigin()} ke DAO, 1 bagasi ke ${bagasiStorage()}, lalu ${codePair(code)} kembali ke JAKK.`;
      const [s1,s2,s3]=bagasiStagesHtml(code);$('#stage1').innerHTML=s1;$('#stage2').innerHTML=s2;$('#stage3').innerHTML=s3;
    }else{
      $('#routeHelp').textContent='Otomatis dua gerakan: R masuk DAO, lalu L kembali dari jalur DAO yang sama.';
      $('#stage1').innerHTML=rStage1Html(code);$('#stage2').innerHTML=rStage2Html(codePair(code));$('#stage3').innerHTML='';
      $('.r-from').value=values.from||'';
    }
    $('#stage2').hidden=false;$('#stage3').hidden=!bagasi;
    $('.r-dao').value=values.dao||'';$('.r-return').value=values.return||'';
    const update=bagasi?updateBagasiPreview:updateRPreview;
    $$('#stage1 select,#stage2 select,#stage3 select').forEach(select=>select.onchange=update);update();
  }
  function openRoute(code,type){
    state.formType=type;state.editing=recordKey(code,type);const record=state.data.records[state.editing];$('#recordKey').value=code;$('#dialogTitle').textContent=code;$('#deleteRoute').hidden=!record;
    const canBagasi=type==='R'&&isBagasiTrain(code);
    $('#modeChoice').hidden=!canBagasi;$('#routeMode').value=canBagasi&&record?.input?.mode==='bagasi'?'bagasi':'';
    if(state.formType==='R'){
      const values={from:record?.input?.from||record?.steps?.[0]?.from_track||'',dao:record?.input?.dao||record?.steps?.[0]?.to_track||'',return:record?.input?.return||record?.steps?.[record?.steps?.length===3?2:1]?.to_track||''};
      renderRStages(code,$('#routeMode').value,values);
      $('#routeMode').onchange=()=>{const keep={from:$('.r-from')?.value||'',dao:$('.r-dao').value,return:$('.r-return').value};renderRStages(code,$('#routeMode').value,keep);};
    }else{
      $('#stage3').hidden=true;$('#stage3').innerHTML='';
      $('#routeHelp').textContent='Otomatis dua gerakan: L dari jalur VII masuk dan gandeng di DAO, lalu berubah menjadi R untuk kembali ke JAKK.';
      $('#stage1').innerHTML=lStageHtml(code);$('#stage2').innerHTML=lStage2Html(codePair(code));$('#stage2').hidden=false;
      $('.l-entry').value=record?.input?.entry||record?.steps?.[0]?.to_track||'';
      $('.l-coupling').value=record?.input?.coupling||record?.steps?.[0]?.to_track||'';
      $('.l-return').value=record?.input?.return||record?.steps?.[1]?.to_track||'';
      $$('#stage1 select,#stage2 select').forEach(select=>select.onchange=updateLPreview);updateLPreview();
    }
    $('#routeDialog').showModal();
  }
  function saveRoute(){
    const code=$('#recordKey').value;let input;
    if(state.formType==='R'){
      input=$('#routeMode').value==='bagasi'&&isBagasiTrain(code)
        ?{kind:'R',mode:'bagasi',from:bagasiOrigin(),dao:$('.r-dao').value,return:$('.r-return').value}
        :{kind:'R',from:$('.r-from').value,dao:$('.r-dao').value,return:$('.r-return').value};
    }else{
      input={kind:'L',from:'JAKK VII',entry:$('.l-entry').value,coupling:$('.l-coupling').value,return:$('.l-return').value};
    }
    const steps=currentSteps(code,state.formType,input);
    const date=$('#serviceDate').value,existing=state.data.records[state.editing],daily=existing?.daily_number||nextNumber(date);
    state.data.records[state.editing]={date,shift:state.shift,type:state.formType,code,daily_number:daily,number:existing?.number||numberText(daily,date),input,steps,updated_at:new Date().toISOString()};saveData();saveDuty();$('#routeDialog').close();render();toast(`${code} berhasil disimpan.`);return true;
  }
  function deleteRoute(){if(!state.data.records[state.editing])return;delete state.data.records[state.editing];saveData();$('#routeDialog').close();render();toast('Isian dihapus.');}
  async function exportOrders(codes=selectedOrders()){
    if(!codes.length)return toast('Checklist dulu form yang ingin dicetak.');
    saveDuty();const date=$('#serviceDate').value,duty=currentDuty();
    const prepared=codes.map(({code,type})=>{const saved=state.data.records[`${date}|${state.shift}|${type}|${code}`],blankSteps=type==='L'?stepsForL(code,{}):stepsForR(code,{}),fresh=type==='K'?krlSteps(kaInfo(type,code)):saved?.input?currentSteps(code,type,saved.input):null,steps=fresh||[saved?.steps?.[0]||blankSteps[0],saved?.steps?.[1]||blankSteps[1]];return {...(saved||{}),date,shift:state.shift,type,code,steps,service_day:currentServiceDay(),service_date:date,start_time:startTimeFor(kaInfo(type,code))||duty.startTime||'',end_time:duty.endTime||'',staff:staff()};});
    try{const bytes=await new window.XlsxTemplate(window.XLSX_TEMPLATES).export(prepared),blob=new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=prepared.length===1?`Form_Langsir_${prepared[0].code}_${date}.xlsx`:`Form_Langsir_${prepared.length}_Terpilih_${date}.xlsx`;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);toast(`${prepared.length} form terpilih dibuat menjadi ${Math.ceil(prepared.length/2)} lembar Letter.`);}catch(error){console.error(error);toast('Excel gagal dibuat: '+error.message);}
  }
  function clearShift(){const prefix=`${$('#serviceDate').value}|${state.shift}|`,count=Object.keys(state.data.records).filter(k=>k.startsWith(prefix)).length;if(!count)return toast('Belum ada isian pada tanggal ini.');if(!confirm(`Hapus ${count} isian pada tanggal ${$('#serviceDate').value}?${window.Autosave?.isOn()?'\n\nMode Pengembang aktif: isian di SEMUA perangkat (HP dan PC) ikut terhapus.':''}`))return;for(const key of Object.keys(state.data.records))if(key.startsWith(prefix))delete state.data.records[key];saveData();render();toast('Isian tanggal ini dikosongkan.');}
  /* Tambah KA Nataru: nomor ganjil = R (kedatangan), genap = L (lok dinas). */
  function parseNataruCode(raw){
    const m=String(raw||'').toUpperCase().replace(/\s+/g,'').match(/^([RL])?(\d+)([A-Z]*)$/);
    if(!m)return {error:'Isi nomor KA, mis. 79F atau 80F.'};
    const type=Number(m[2])%2===1?'R':'L';
    if(m[1]&&m[1]!==type)return {error:`Nomor ${m[2]} ${type==='R'?'ganjil':'genap'}, jadi kodenya ${type}${m[2]}${m[3]}.`};
    return {type,code:`${type}${m[2]}${m[3]}`};
  }
  function syncNataruForm(){
    const parsed=parseNataruCode($('#nataruCode').value),type=parsed.type||'R';
    $('#nataruType').textContent=$('#nataruCode').value?(parsed.error||`${parsed.code} · ${type==='R'?'R · kedatangan (langsir rangkaian)':'L · lok dinas'}`):'';
    $('#nataruTimeLabel').firstChild.textContent=type==='R'?'Jam datang':'Jam dinas lok';
    $$('#nataruForm .only-r').forEach(el=>el.hidden=type!=='R');$$('#nataruForm .only-l').forEach(el=>el.hidden=type!=='L');
  }
  function openNataru(){$('#nataruForm').reset();syncNataruForm();$('#nataruDialog').showModal();$('#nataruCode').focus();}
  function saveNataru(){
    const parsed=parseNataruCode($('#nataruCode').value);
    if(parsed.error)return toast(parsed.error);
    if(allShiftOrders().some(k=>k.code===parsed.code))return toast(`${parsed.code} sudah ada di daftar.`);
    const base={type:parsed.type,code:parsed.code,name:$('#nataruName').value.trim().toUpperCase(),relasi:$('#nataruRelasi').value.trim().toUpperCase(),time:$('#nataruTime').value};
    const ka=parsed.type==='R'?{...base,dao:$('#nataruDao').value||'-'}:{...base,jakk:$('#nataruJakk').value||'-',ket:$('#nataruKet').value};
    state.data.nataru.push(ka);saveData();$('#nataruDialog').close();render();toast(`${ka.code} ditambahkan ke KA Nataru.`);
  }
  function deleteNataru(code){
    if(!confirm(`Hapus ${code} dari daftar KA Nataru di perangkat ini?`))return;
    state.data.nataru=state.data.nataru.filter(k=>k.code!==code);
    for(const key of [...state.selected])if(key.endsWith(`|${code}`))state.selected.delete(key);
    saveData();render();toast(`${code} dihapus dari KA Nataru.`);
  }

  /* Form kosong: nomor kereta dan jalur dikosongkan, kalimat perintah tetap tercetak. */
  const GAP='........';
  const blankCount=id=>Math.max(0,Math.min(99,parseInt($(id).value,10)||0));
  function blankSteps(type){
    const step=movement=>({train_code:'',from_track:'',to_track:'',signals:'',switches:'',movement});
    return type==='R'
      ?[step(`${GAP} LANGSIR DARI JALUR ${GAP} KE JALUR ${GAP} DAO.`),step(`${GAP} LANGSIR DARI JALUR ${GAP} DAO KE JALUR ${GAP}.`)]
      :[step(`${GAP} LANGSIR DARI JALUR ${GAP} KE JALUR ${GAP} DAO, GANDENG JALUR ${GAP} DAO.`),step(`${GAP} LANGSIR DARI JALUR ${GAP} DAO KE JALUR ${GAP}.`)];
  }
  function updateBlankSummary(){
    const total=blankCount('#blankR')+blankCount('#blankL'),ok=total>=1&&total<=23;
    $('#blankSummary').textContent=ok?`${total} form kosong · ${Math.ceil(total/2)} lembar Letter`:total>23?'Maksimal 23 form sekali cetak.':'Isi jumlah form minimal 1.';
    $('#downloadBlank').disabled=!ok;
  }
  async function exportBlank(){
    const nR=blankCount('#blankR'),nL=blankCount('#blankL'),total=nR+nL;
    if(total<1||total>23)return toast('Jumlah form kosong 1 sampai 23.');
    saveDuty();const date=$('#serviceDate').value,duty=currentDuty();
    const head={service_day:currentServiceDay(),service_date:date,start_time:duty.startTime||'',end_time:duty.endTime||'',staff:staff()};
    const orders=[...Array(nR).fill('R'),...Array(nL).fill('L')].map(type=>({...head,type,code:'',steps:blankSteps(type)}));
    try{const bytes=await new window.XlsxTemplate(window.XLSX_TEMPLATES).export(orders),blob=new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`Form_Langsir_Kosong_${total}_${date}.xlsx`;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);toast(`${total} form kosong dibuat menjadi ${Math.ceil(total/2)} lembar Letter.`);}catch(error){console.error(error);toast('Excel gagal dibuat: '+error.message);}
  }

  /*
   * RENCANA JALUR (tempel dari Mode Pengembang). Satu KA per baris, pemisah bebas:
   *   R7001 > 1   |  R29 6  |  59=4 (ganjil = R)  |  L76F 3-2 (masuk 3, gandeng 2)  |  L58 > (kosong)
   * Aturan jalur JAKK (window.PLAN_RULES di database.js; tetap bisa diubah lewat Isi jalur):
   *   - Sembrani & Pandalungan: rangkaian selalu di JAKK IX.
   *   - KA lain: rangkaian acak VIII/IX, lok mantan acak VII/VIII. Acak-nya tetap untuk
   *     tanggal + KA yang sama, jadi semua PC mendapat jalur yang sama.
   *   - Form L dinas: gerakan 1 selalu dari JAKK VII masuk DAO, gandeng DAO.
   * Semua KA yang disebut otomatis dicentang. Baris kosong: dicentang, jalur tidak diubah.
   */
  const RULES={jalurIX:['SEMBRANI','PANDALUNGAN'],rangkaianLain:['JAKK VIII','JAKK IX'],lokMantan:['JAKK VII','JAKK VIII'],...(window.PLAN_RULES||{})};
  const mustIX=ka=>RULES.jalurIX.some(w=>String(ka?.name||'').toUpperCase().includes(String(w).toUpperCase()));
  const pick=(list,seed)=>{let h=2166136261;for(const c of seed){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return list[(h>>>0)%list.length];};
  function parsePlan(text){
    const out=[];
    for(const raw of String(text||'').split(/[\n;]+/)){
      const line=raw.trim();if(!line)continue;
      const s=line.toUpperCase().replace(/^\s*KA\b\.?/,'').trim();
      const m=s.match(/^([RL])?\s*(\d+)([A-Z]?)(?![A-Z0-9])(.*)$/);
      if(!m){out.push({line,error:'Tidak terbaca'});continue;}
      const [,prefix,digits,suffix,rest]=m,parity=Number(digits)%2===1?'R':'L';
      if(prefix&&prefix!==parity){out.push({line,error:parity==='R'?'Nomor ganjil selalu R (L ganjil tidak dibuat form)':'Nomor genap = L'});continue;}
      const type=parity,code=`${type}${digits}${suffix}`,nums=(rest.match(/\d+/g)||[]).map(Number);
      const bad=nums.find(n=>n<1||n>11);
      if(bad!==undefined){out.push({line,code,type,error:`Jalur DAO ${bad} tidak ada (1–11)`});continue;}
      out.push({line,code,type,dao:nums[0]||null,dao2:nums[1]||null});
    }
    return out;
  }
  function applyPlan(text,{fromServer=false}={}){
    const items=parsePlan(text),date=$('#serviceDate').value,report=[];let filled=0,selected=0;
    for(const it of items){
      if(it.error){report.push({...it,ok:false,note:it.error});continue;}
      const ka=kaInfo(it.type,it.code);
      if(!ka){report.push({...it,ok:false,note:'Tidak ada di daftar KA'});continue;}
      state.selected.add(selectionKey(it.type,it.code));selected++;
      const key=`${date}|${state.shift}|${it.type}|${it.code}`,existing=state.data.records[key],old=existing?.input||{};
      if(!it.dao){report.push({...it,ok:true,note:'Dicentang, jalur belum diisi'});continue;}
      if(fromServer&&existing&&existing.source!=='plan'){report.push({...it,ok:true,note:'Dicentang, isian manual dipertahankan'});continue;}
      const ix=mustIX(ka),rangkaian=ix?'JAKK IX':pick(RULES.rangkaianLain,`${date}|${it.code}|rangkaian`),lok=pick(RULES.lokMantan,`${date}|${it.code}|lok`);let input;
      if(it.type==='R'){
        const dao=`DAO ${it.dao}`;
        input=old.mode==='bagasi'?{...old,dao,return:old.return||lok}
          :{kind:'R',from:old.from||rangkaian,dao,return:old.return||lok};
      }else{
        input={kind:'L',from:'JAKK VII',entry:`DAO ${it.dao}`,coupling:`DAO ${it.dao2||it.dao}`,return:old.return||rangkaian};
      }
      const steps=currentSteps(it.code,it.type,input),daily=existing?.daily_number||nextNumber(date);
      state.data.records[key]={date,shift:state.shift,type:it.type,code:it.code,daily_number:daily,number:existing?.number||numberText(daily,date),input,steps,source:'plan',updated_at:new Date().toISOString()};
      filled++;
      const route=it.type==='R'?`${input.from} → ${input.dao} → ${input.return}`:`VII → ${input.entry}${input.coupling!==input.entry?` gandeng ${input.coupling}`:''} → ${input.return}`;
      report.push({...it,ok:true,note:route+(ix?' (Sembrani/Pandalungan: IX)':'')});
    }
    saveData();render();
    return {date,report,filled,selected,errors:report.filter(r=>!r.ok).length};
  }
  async function syncPlanFromServer(force=false){
    if(!window.DevMode?.loadPlan)return;
    if(!force&&window.Autosave?.isOn())return; // autosave.js yang mengatur urutannya
    const date=$('#serviceDate').value;
    try{const plan=await window.DevMode.loadPlan(date);if(date!==$('#serviceDate').value||!plan?.text)return;
      const r=applyPlan(plan.text,{fromServer:true});
      if(r.selected)toast(`Rencana jalur ${date} dimuat: ${r.selected} KA dicentang, ${r.filled} jalur terisi.`);}catch{}
  }

  /*
   * DRAF untuk autosave.js: isi satu tanggal dinas dipecah menjadi butir kecil supaya
   * perubahan dari HP dan PC bisa digabung per KA:
   *   rec|R|R53 = isian jalur · sel|R|R53 = centang · duty|startTime = data petugas/jam
   *   nat|R81F  = KA Nataru tambahan (berlaku untuk semua tanggal)
   * cleanItem memeriksa isi butir (data dari server ikut ditampilkan sebagai HTML).
   */
  const touched=new Set(); // centang yang disentuh tangan sebelum autosave tersambung
  const DUTY_FIELDS=['serviceDay','startTime','endTime','staffSchowing','staffPlr','staffMas','staffPap'];
  const trackOk=v=>v===''||/^(JAKK [IVX]{1,4}|DAO \d{1,2}[A-Z]?)$/.test(v);
  function cleanItem(key,value){
    if(value==null||value===false||value==='')return null;
    const [kind,a,b]=key.split('|');
    if(kind==='sel')return /^[RLK]$/.test(a)&&/^[RL]?\d+[A-Z]*$/.test(b||'')?true:null;
    if(kind==='duty')return DUTY_FIELDS.includes(a)?String(value).slice(0,120):null;
    if(kind==='rec'){
      const input=value.input;if(!input||!/^[RL]$/.test(a)||!/^[RL]\d+[A-Z]*$/.test(b||''))return null;
      const fields=a==='R'?['from','dao','return']:['from','entry','coupling','return'],out={kind:a};
      if(a==='R'&&input.mode==='bagasi')out.mode='bagasi';
      for(const f of fields){const v=String(input[f]??'');if(!trackOk(v))return null;out[f]=v;}
      return value.source==='plan'?{input:out,source:'plan'}:{input:out};
    }
    if(kind==='nat'){
      if(!/^[RL]\d+[A-Z]*$/.test(a||'')||value.code!==a)return null;
      const t=v=>String(v??'').slice(0,80),base={type:a[0],code:a,name:t(value.name),relasi:t(value.relasi),time:t(value.time)};
      return a[0]==='R'?{...base,dao:t(value.dao)}:{...base,jakk:t(value.jakk),ket:t(value.ket)};
    }
    return null;
  }
  function draftCollect(date){
    const out={},put=(k,v)=>{v=cleanItem(k,v);if(v!==null)out[k]=v;},prefix=`${date}|${state.shift}|`;
    for(const [k,rec] of Object.entries(state.data.records))if(k.startsWith(prefix))put(`rec|${k.slice(prefix.length)}`,rec);
    for(const k of state.selected)put(`sel|${k}`,true);
    const duty=state.data.duty[`${date}|${state.shift}`]||{};for(const f of DUTY_FIELDS)put(`duty|${f}`,duty[f]);
    for(const k of state.data.nataru)put(`nat|${k.code}`,k);
    return out;
  }
  function draftApply(date,items){
    const prefix=`${date}|${state.shift}|`,dk=`${date}|${state.shift}`;
    for(const [key,raw] of Object.entries(items)){
      const v=cleanItem(key,raw),[kind,a,b]=key.split('|');
      if(kind==='sel'){if(v)state.selected.add(`${a}|${b}`);else state.selected.delete(`${a}|${b}`);}
      else if(kind==='duty'){state.data.duty[dk]={...(state.data.duty[dk]||{}),[a]:v||''};}
      else if(kind==='nat'){state.data.nataru=state.data.nataru.filter(k=>k.code!==a);if(v&&!NATARU_BASE.some(k=>k.code===a))state.data.nataru.push(v);}
      else if(kind==='rec'){
        const k=`${prefix}${a}|${b}`,old=state.data.records[k];
        if(!v){delete state.data.records[k];continue;}
        const daily=old?.daily_number||nextNumber(date);
        state.data.records[k]={date,shift:state.shift,type:a,code:b,daily_number:daily,number:old?.number||numberText(daily,date),input:v.input,steps:currentSteps(b,a,v.input),...(v.source?{source:v.source}:{}),updated_at:new Date().toISOString()};
      }
    }
    saveData();loadDuty();render();
  }
  const draft={
    collect:draftCollect,apply:draftApply,clean:cleanItem,touched,
    selection:()=>[...state.selected],
    setSelection:list=>{state.selected=new Set(list);},
    /* Jangan menimpa layar saat petugas sedang mengisi. */
    busy:()=>$('#routeDialog').open||$('#nataruDialog').open||(!!document.activeElement?.closest?.('.staff-grid')&&document.activeElement.value!==(currentDuty()[document.activeElement.id]||''))
  };
  window.FormLangsir={applyPlan,parsePlan,syncPlanFromServer,draft,date:()=>$('#serviceDate').value};

  let toastTimer;function toast(message){clearTimeout(toastTimer);const el=$('#toast');el.textContent=message;el.className='toast';el.hidden=false;toastTimer=setTimeout(()=>el.hidden=true,3500);}

  $('#serviceDate').value=localDate();
  const hourOpts=(max,min=0)=>Array.from({length:max-min+1},(_,i)=>i+min).map(n=>`<option value="${n}">${String(n).padStart(2,'0')}:00</option>`).join('');
  $('#hourFrom').innerHTML=hourOpts(23);$('#hourTo').innerHTML=hourOpts(24,1);
  const setHours=(f,t)=>{state.hourFrom=f;state.hourTo=t;$('#hourFrom').value=f;$('#hourTo').value=t;render();};
  $('#hourFrom').onchange=$('#hourTo').onchange=()=>setHours(+$('#hourFrom').value,+$('#hourTo').value);
  $$('[data-preset]').forEach(b=>b.onclick=()=>{const [f,t]=b.dataset.preset.split(',').map(Number);setHours(f,t);});
  $$('.type-tabs button').forEach(b=>b.onclick=()=>{state.view=b.dataset.view;render();});
  $('#trainList').onchange=e=>{const input=e.target.closest('[data-select-code]');if(!input)return;const key=selectionKey(input.dataset.selectType,input.dataset.selectCode);touched.add(key);if(input.checked)state.selected.add(key);else state.selected.delete(key);render();};
  $('#trainList').onclick=e=>{const del=e.target.closest('[data-del-nataru]');if(del)return deleteNataru(del.dataset.delNataru);const b=e.target.closest('[data-code]');if(b)openRoute(b.dataset.code,b.dataset.type);};
  $('#addNataru').onclick=openNataru;$('#nataruCode').oninput=syncNataruForm;
  $('#nataruForm').onsubmit=e=>{e.preventDefault();saveNataru();};
  $$('[data-close-nataru]').forEach(b=>b.onclick=()=>$('#nataruDialog').close());
  $('#blankR').oninput=$('#blankL').oninput=updateBlankSummary;$('#downloadBlank').onclick=exportBlank;
  $('#routeForm').onsubmit=e=>{e.preventDefault();saveRoute();};
  $$('[data-close]').forEach(b=>b.onclick=()=>$('#routeDialog').close());
  $('#deleteRoute').onclick=deleteRoute;$('#clearShift').onclick=clearShift;
  $('#selectAllShift').onchange=e=>{for(const {code,type} of visibleOrders()){const key=selectionKey(type,code);touched.add(key);if(e.target.checked)state.selected.add(key);else state.selected.delete(key);}render();};
  $('#clearSelection').onclick=()=>{for(const key of state.selected)touched.add(key);state.selected.clear();render();};
  $('#downloadExcel').onclick=$('#downloadExcelBottom').onclick=()=>exportOrders();
  $('#serviceDate').onchange=()=>{window.Autosave?.beforeDateChange();loadDuty();render();if(window.Autosave?.isOn())window.Autosave.start();else syncPlanFromServer();};
  $('#serviceDay').onchange=()=>{syncDayControl();saveDuty();};
  $$('#startTime,#endTime,#staffSchowing,#staffPlr,#staffMas,#staffPap').forEach(el=>el.onchange=saveDuty);
  setHours(0,24);loadDuty();
})();
