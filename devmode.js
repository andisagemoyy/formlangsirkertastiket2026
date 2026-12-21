(() => {
  'use strict';
  // Mode Pengembang: kelola daftar petugas.
  // Saat dibuka dari situs (https), daftar petugas dan password disimpan di server
  // (Netlify Function /api/devmode) sehingga sinkron di semua PC. Password dicek di server.
  // Saat dibuka dari file (file://) atau server tidak terjangkau, memakai penyimpanan
  // browser seperti sebelumnya (tidak sinkron).
  const KEY_LIST='formLangsirPetugasV1',KEY_SESSION='formLangsirDevOn',KEY_PASS='formLangsirDevPass',KEY_RESET='formLangsirDevResetAt';
  const API='/api/devmode',REMOTE=/^https?:$/.test(location.protocol);
  const ROLES=[['SCHOWING','Schowing','staffSchowing'],['PLR','PLR','staffPlr'],['MAS','Masinis','staffMas'],['PAP','PAP / PPKA','staffPap']];
  const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  const defaults=()=>(window.PETUGAS_DEFAULT||[]).map(p=>({...p}));
  const hasLocal=()=>{try{const v=JSON.parse(localStorage.getItem(KEY_LIST));return Array.isArray(v);}catch{return false;}};
  function loadList(){try{const saved=JSON.parse(localStorage.getItem(KEY_LIST));if(Array.isArray(saved))return saved;}catch{}return defaults();}
  function saveList(list){try{localStorage.setItem(KEY_LIST,JSON.stringify(list));}catch{}}
  let list=loadList();
  const sess={get:k=>{try{return sessionStorage.getItem(k);}catch{return null;}},set:(k,v)=>{try{sessionStorage.setItem(k,v);}catch{}},del:k=>{try{sessionStorage.removeItem(k);}catch{}}};
  const isOn=()=>sess.get(KEY_SESSION)==='1';
  const personText=p=>p.nipp?`${p.name} / ${p.nipp}`:p.name;

  // ---- Sinkron server ----
  const sync={state:REMOTE?'memuat':'lokal',updatedAt:null,pendingUpload:false};
  const fmtTime=iso=>{try{return new Date(iso).toLocaleString('id-ID',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});}catch{return iso;}};
  function renderSync(){
    const el=$('#devSync');if(!el)return;
    const t={memuat:'Menghubungkan ke server…',sinkron:`Tersinkron ke semua PC${sync.updatedAt?` · terakhir diubah ${fmtTime(sync.updatedAt)}`:''}`,offline:'Server tidak terjangkau: perubahan hanya tersimpan di PC ini.',lokal:'Dibuka dari file: daftar hanya tersimpan di PC ini (tidak sinkron).'}[sync.state];
    el.textContent=sync.note||t+(sync.pendingUpload?' · Daftar di PC ini belum ada di server: klik "Simpan daftar" untuk mengunggah.':'');
    el.className='dev-sync '+sync.state;
  }
  // Terapkan data server: daftar server menang. Jika server belum pernah diisi,
  // daftar lama di PC ini dipertahankan (bisa diunggah dengan Simpan).
  function applyServer(data){
    sync.updatedAt=data.updatedAt||null;sync.state='sinkron';
    let lastReset=null;try{lastReset=localStorage.getItem(KEY_RESET);}catch{}
    if(Array.isArray(data.petugas)){list=data.petugas.map(p=>({...p}));saveList(list);sync.pendingUpload=false;}
    else if(data.resetAt&&data.resetAt!==lastReset){try{localStorage.removeItem(KEY_LIST);localStorage.setItem(KEY_RESET,data.resetAt);}catch{}list=defaults();sync.pendingUpload=false;}
    else{list=loadList();sync.pendingUpload=hasLocal()&&list.length>0;}
    syncDatalists();renderSync();
  }
  async function api(payload,query='',opts={}){
    const res=await fetch(API+query,payload?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload),cache:'no-store',...opts}:{cache:'no-store'});
    let data={};try{data=await res.json();}catch{}
    if(!res.ok){const err=new Error(data.error||`Server ${res.status}`);err.status=res.status;throw err;}
    return data;
  }
  let lastPull=0;
  async function pull(force){
    if(!REMOTE||(!force&&Date.now()-lastPull<30000))return;
    if($('#devPanel')?.open)return; // jangan menimpa isian yang sedang diedit
    lastPull=Date.now();
    try{applyServer(await api());}catch{sync.state='offline';renderSync();}
  }
  // Password hanya untuk daftar petugas, ganti password, dan reset. Diingat sampai tab ditutup.
  let askDone=null;
  function askPassword(){
    return new Promise((resolve,reject)=>{
      $('#devPassword').value='';$('#devError').hidden=true;$('#devLogin').showModal();setTimeout(()=>$('#devPassword').focus(),50);
      askDone=ok=>{askDone=null;ok?resolve():reject(Object.assign(new Error('Dibatalkan.'),{cancelled:true}));};
    });
  }
  async function secured(payload){
    for(;;){
      if(!sess.get(KEY_PASS))await askPassword();
      try{return await api({...payload,password:sess.get(KEY_PASS)});}
      catch(err){if(err.status!==401)throw err;sess.del(KEY_PASS);}
    }
  }

  function syncDatalists(){
    for(const [role,,inputId] of ROLES){
      const input=document.getElementById(inputId);if(!input)continue;
      let dl=document.getElementById('dl-'+role);
      if(!dl){dl=document.createElement('datalist');dl.id='dl-'+role;document.body.appendChild(dl);input.setAttribute('list',dl.id);input.setAttribute('autocomplete','off');}
      dl.innerHTML=list.filter(p=>p.role===role&&p.name).sort((a,b)=>a.name.localeCompare(b.name)).map(p=>`<option value="${esc(personText(p))}"></option>`).join('');
    }
  }
  function toast(msg){const el=$('#toast');if(!el)return alert(msg);el.textContent=msg;el.className='toast';el.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>el.hidden=true,4000);}

  function renderPanel(){
    const roleOpts=cur=>ROLES.map(([v,l])=>`<option value="${v}" ${v===cur?'selected':''}>${l}</option>`).join('');
    $('#devRows').innerHTML=list.length?list.map((p,i)=>`<tr data-i="${i}"><td><select data-f="role">${roleOpts(p.role)}</select></td><td><input data-f="name" value="${esc(p.name)}" placeholder="Nama petugas"></td><td><input data-f="nipp" value="${esc(p.nipp)}" placeholder="NIPP" inputmode="numeric"></td><td><button type="button" class="danger-text" data-del="${i}" title="Hapus">Hapus</button></td></tr>`).join(''):'<tr><td colspan="4" class="dev-empty">Belum ada petugas. Klik "+ Tambah petugas".</td></tr>';
    const counts=ROLES.map(([v,l])=>`${l}: ${list.filter(p=>p.role===v).length}`).join(' · ');
    $('#devCount').textContent=`${list.length} petugas · ${counts}`;
    renderSync();
  }
  function readRows(){
    $$('#devRows tr[data-i]').forEach(tr=>{const p=list[+tr.dataset.i];$$('[data-f]',tr).forEach(el=>p[el.dataset.f]=el.value.trim());});
  }
  function setMode(on){
    if(on)sess.set(KEY_SESSION,'1');else{sess.del(KEY_SESSION);sess.del(KEY_PASS);}
    $('#devBadge').textContent=on?'Mode Pengembang (aktif)':'Mode Pengembang';$('#devBadge').classList.toggle('on',on);
    window.Autosave?.setOn(on&&REMOTE);
  }
  // ---- Rencana jalur per tanggal (disimpan di server agar sinkron) ----
  const KEY_PLAN='formLangsirPlan:';
  async function loadPlan(date){
    if(REMOTE){try{const data=await api(null,`?date=${encodeURIComponent(date)}`);if(data.plan?.text)try{localStorage.setItem(KEY_PLAN+date,data.plan.text);}catch{}return data.plan||null;}catch{}}
    try{const text=localStorage.getItem(KEY_PLAN+date);return text?{text,local:true}:null;}catch{return null;}
  }
  function renderPlanReport(r){
    const box=$('#planReport');if(!box)return;
    if(!r){box.innerHTML='';return;}
    box.innerHTML=`<p><b>${r.selected} KA dicentang · ${r.filled} jalur terisi${r.errors?` · ${r.errors} baris bermasalah`:''}</b></p><ul>${r.report.map(x=>`<li class="${x.ok?'ok':'bad'}"><b>${esc(x.code||x.line)}</b> ${esc(x.note)}</li>`).join('')}</ul>`;
  }
  async function preparePlanBox(){
    const date=window.FormLangsir?.date?.()||'';$('#planDate').textContent=date;renderPlanReport(null);
    const box=$('#planText');box.value='';
    const plan=await loadPlan(date);if(!box.value)box.value=plan?.text||''; // jangan menimpa yang baru ditempel
  }
  window.DevMode={loadPlan,draft:(date,changes,opts)=>api({action:'draft',date,changes},'',opts)};

  async function openPanel(){
    if(REMOTE){try{applyServer(await api());}catch{sync.state='offline';}}else list=loadList();
    dirty=false;sync.note='';renderPanel();preparePlanBox();$('#devPanel').showModal();
  }
  // ---- Autosave daftar petugas: tersimpan sendiri sesaat setelah diubah ----
  let dirty=false,listTimer,listChain=Promise.resolve();
  function autosaveList(){
    readRows();clearTimeout(listTimer);dirty=true;
    if(REMOTE&&!sess.get(KEY_PASS)){sync.note='Belum tersimpan: klik "Simpan daftar" (perlu password).';return renderSync();}
    sync.note='Menyimpan…';renderSync();
    listTimer=setTimeout(()=>{listTimer=0;listChain=listChain.then(saveListNow);},700);
  }
  function flushList(){if(listTimer){clearTimeout(listTimer);listTimer=0;listChain=listChain.then(saveListNow);}}
  async function saveListNow(){
    if(!isOn())return;
    if($('#devPanel').open)readRows();
    const clean=list.filter(p=>p.name).map(p=>({...p}));
    saveList(clean);syncDatalists();
    if(REMOTE){
      try{const data=await api({action:'save',password:sess.get(KEY_PASS),petugas:clean},'',{keepalive:true});sync.updatedAt=data.updatedAt;sync.state='sinkron';sync.pendingUpload=false;}
      catch(err){if(err.status===401){sess.del(KEY_PASS);sync.note='Belum tersimpan: password sudah diganti, klik "Simpan daftar".';return renderSync();}sync.state='offline';}
    }
    dirty=false;sync.note='';renderSync();
  }
  function requestDev(){
    if(isOn())return openPanel();
    setMode(true);toast('Mode pengembang aktif. Klik lagi untuk rencana jalur dan petugas.');
  }
  function download(name,text,type='text/javascript'){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),20000);}

  function init(){
    $('#devBadge').onclick=requestDev;

    $('#devLoginForm').onsubmit=async e=>{e.preventDefault();
      const pw=$('#devPassword').value,btn=$('#devLoginForm button.primary'),error=$('#devError');btn.disabled=true;error.hidden=true;
      try{await api({action:'login',password:pw});sess.set(KEY_PASS,pw);const done=askDone;askDone=null;$('#devLogin').close();done?.(true);}
      catch(err){error.textContent=err.status===401?'Password salah.':'Server tidak terjangkau, coba lagi.';error.hidden=false;$('#devPassword').select();}
      finally{btn.disabled=false;}};
    $('#devLogin').addEventListener('close',()=>askDone?.(false));
    $$('[data-dev-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());

    $('#devAdd').onclick=()=>{readRows();list.push({role:'SCHOWING',name:'',nipp:''});renderPanel();const last=$$('#devRows [data-f="name"]').pop();last?.focus();};
    $('#devRows').onclick=e=>{const b=e.target.closest('[data-del]');if(!b)return;readRows();const p=list[+b.dataset.del];if(p.name&&!confirm(`Hapus ${p.name}?`))return;list.splice(+b.dataset.del,1);renderPanel();autosaveList();};
    $('#devRows').oninput=autosaveList;$('#devPanel').addEventListener('close',()=>{if(listTimer)flushList();else if(dirty&&REMOTE&&!sess.get(KEY_PASS))toast('Perubahan daftar petugas belum disimpan.');});
    $('#devSave').onclick=async()=>{clearTimeout(listTimer);listTimer=0;await listChain;sync.note='';readRows();list=list.filter(p=>p.name);
      if(REMOTE&&sync.state!=='offline'){
        try{applyServer(await secured({action:'save',petugas:list}));dirty=false;renderPanel();return toast('Daftar petugas disimpan dan tersinkron ke semua PC.');}
        catch(err){if(err.cancelled){sync.note='Belum tersimpan.';return renderPanel();}if(err.status)return toast('Gagal menyimpan: '+err.message);sync.state='offline';}
      }
      saveList(list);syncDatalists();renderPanel();toast(REMOTE?'Server tidak terjangkau: daftar disimpan di PC ini saja.':'Daftar petugas disimpan di PC ini.');};
    $('#devExport').onclick=()=>{readRows();const clean=list.filter(p=>p.name);
      download('petugas.js',`// Daftar petugas bawaan. Dibuat dari Mode Pengembang ${new Date().toLocaleString('id-ID')}.\n// role: SCHOWING | PLR | MAS | PAP\nwindow.PETUGAS_DEFAULT = ${JSON.stringify(clean,null,2)};\n`);
      toast('petugas.js diunduh (cadangan).');};
    $('#devImport').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const text=await f.text(),json=JSON.parse(text.slice(text.indexOf('['),text.lastIndexOf(']')+1));
      if(!Array.isArray(json))throw new Error('format');list=json.filter(p=>p&&p.name).map(p=>({role:ROLES.some(r=>r[0]===p.role)?p.role:'SCHOWING',name:String(p.name),nipp:String(p.nipp||'')}));renderPanel();toast(`${list.length} petugas dimuat. Klik Simpan untuk menerapkan.`);}
      catch{toast('File tidak dikenali. Pakai petugas.js hasil unduhan.');}e.target.value='';};
    $('#devPassForm').onsubmit=async e=>{e.preventDefault();const a=$('#devNewPass').value,b=$('#devNewPass2').value;
      if(a.length<4)return toast('Password minimal 4 karakter.');if(a!==b)return toast('Konfirmasi password tidak sama.');
      if(REMOTE&&sync.state!=='offline'){
        try{applyServer(await secured({action:'password',newPassword:a}));sess.set(KEY_PASS,a);$('#devNewPass').value=$('#devNewPass2').value='';return toast('Password mode pengembang diganti untuk semua PC.');}
        catch(err){if(err.cancelled)return;return toast('Gagal mengganti password: '+err.message);}
      }
      toast('Password hanya bisa diganti saat tersambung ke server.');};
    $('#devReset').onclick=async()=>{
      if(!confirm('Reset Mode Pengembang?\n\n• Daftar petugas di SEMUA PC kembali ke bawaan (petugas.js).\n• Password kembali ke password awal.\n\nTindakan ini tidak bisa dibatalkan.'))return;
      if(REMOTE&&sync.state!=='offline'){
        try{applyServer(await secured({action:'reset'}));}
        catch(err){if(err.cancelled)return;return toast('Gagal reset: '+err.message);}
      }else{try{localStorage.removeItem(KEY_LIST);}catch{}list=defaults();syncDatalists();}
      setMode(false);$('#devPanel').close();toast('Mode pengembang direset: daftar petugas kembali ke bawaan dan password kembali ke password awal. Segera ganti password.');};
    $('#devExit').onclick=async()=>{flushList();await listChain;await window.Autosave?.flush();setMode(false);$('#devPanel').close();toast('Mode pengembang dimatikan.');};
    $('#planApply').onclick=async()=>{
      const text=$('#planText').value,date=window.FormLangsir.date();
      if(!text.trim())return toast('Tempel dulu daftar rencana jalurnya.');
      const r=window.FormLangsir.applyPlan(text);renderPlanReport(r);
      try{localStorage.setItem(KEY_PLAN+date,text);}catch{}
      if(REMOTE&&sync.state!=='offline'){
        try{await api({action:'plan',date,text});toast(`Rencana jalur ${date}: ${r.selected} KA dicentang, ${r.filled} jalur terisi. Tersinkron ke semua PC.`);}
        catch(err){toast(`Jalur terisi di PC ini, tapi gagal sinkron: ${err.message}`);}
      }else toast(`Rencana jalur ${date}: ${r.selected} KA dicentang, ${r.filled} jalur terisi (PC ini saja).`);
    };

    setMode(isOn());
    syncDatalists();renderSync();pull(true);
    window.FormLangsir?.syncPlanFromServer?.();
    window.addEventListener('focus',()=>pull(false));
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')pull(false);});
  }
  document.readyState==='loading'?document.addEventListener('DOMContentLoaded',init):init();
})();
