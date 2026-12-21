(() => {
  'use strict';
  // Mode Pengembang: kelola daftar petugas.
  // Saat dibuka dari situs (https), daftar petugas dan password disimpan di server
  // (Netlify Function /api/devmode) sehingga sinkron di semua PC. Password dicek di server.
  // Saat dibuka dari file (file://) atau server tidak terjangkau, memakai penyimpanan
  // browser seperti sebelumnya (tidak sinkron).
  const DEFAULT_HASH='8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918'; // hash password awal; ganti lewat panel Mode Pengembang
  const KEY_LIST='formLangsirPetugasV1',KEY_HASH='formLangsirDevHash',KEY_SESSION='formLangsirDevOn',KEY_PASS='formLangsirDevPass',KEY_RESET='formLangsirDevResetAt';
  const API='/api/devmode',REMOTE=/^https?:$/.test(location.protocol);
  const ROLES=[['SCHOWING','Schowing','staffSchowing'],['PLR','PLR','staffPlr'],['MAS','Masinis','staffMas'],['PAP','PAP / PPKA','staffPap']];
  const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  // SHA-256 (cadangan jika crypto.subtle tidak tersedia, mis. dibuka dari file://)
  function sha256Fallback(str){
    const bytes=new TextEncoder().encode(str),K=[],H=[];let n=2,c=0;
    const isPrime=x=>{for(let i=2;i*i<=x;i++)if(x%i===0)return false;return true;};
    while(c<64){if(isPrime(n)){if(c<8)H[c]=(Math.pow(n,1/2)*2**32)|0;K[c++]=(Math.pow(n,1/3)*2**32)|0;}n++;}
    const l=bytes.length,withPad=new Uint8Array(((l+9+63)>>6)<<6);withPad.set(bytes);withPad[l]=0x80;
    const dv=new DataView(withPad.buffer);dv.setUint32(withPad.length-4,l*8);dv.setUint32(withPad.length-8,Math.floor(l/2**29));
    const r=(x,s)=>(x>>>s)|(x<<(32-s)),W=new Array(64);
    for(let o=0;o<withPad.length;o+=64){
      for(let i=0;i<16;i++)W[i]=dv.getUint32(o+i*4);
      for(let i=16;i<64;i++){const a=W[i-15],b=W[i-2];W[i]=(W[i-16]+(r(a,7)^r(a,18)^(a>>>3))+W[i-7]+(r(b,17)^r(b,19)^(b>>>10)))|0;}
      let [a,b,c2,d,e,f,g,h]=H;
      for(let i=0;i<64;i++){const t1=(h+(r(e,6)^r(e,11)^r(e,25))+((e&f)^(~e&g))+K[i]+W[i])|0,t2=((r(a,2)^r(a,13)^r(a,22))+((a&b)^(a&c2)^(b&c2)))|0;h=g;g=f;f=e;e=(d+t1)|0;d=c2;c2=b;b=a;a=(t1+t2)|0;}
      [a,b,c2,d,e,f,g,h].forEach((v,i)=>H[i]=(H[i]+v)|0);
    }
    return H.map(v=>(v>>>0).toString(16).padStart(8,'0')).join('');
  }
  async function sha256(str){
    try{if(window.crypto?.subtle){const buf=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(str));return [...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,'0')).join('');}}catch{}
    return sha256Fallback(str);
  }
  const currentHash=()=>{try{return localStorage.getItem(KEY_HASH)||DEFAULT_HASH;}catch{return DEFAULT_HASH;}};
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
    else if(data.resetAt&&data.resetAt!==lastReset){try{localStorage.removeItem(KEY_LIST);localStorage.removeItem(KEY_HASH);localStorage.setItem(KEY_RESET,data.resetAt);}catch{}list=defaults();sync.pendingUpload=false;if(isOn()&&!$('#devPanel')?.open)setMode(false);}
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
  function lostSession(){setMode(false);$('#devPanel').open&&$('#devPanel').close();toast('Password mode pengembang sudah diganti atau direset dari PC lain. Silakan masuk lagi.');}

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
  function setMode(on,password){
    if(on){sess.set(KEY_SESSION,'1');if(password!=null)sess.set(KEY_PASS,password);}else{sess.del(KEY_SESSION);sess.del(KEY_PASS);}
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
    const plan=await loadPlan(date);$('#planText').value=plan?.text||'';
  }
  window.DevMode={loadPlan,lostSession,draft:(date,changes,opts)=>api({action:'draft',password:sess.get(KEY_PASS),date,changes},'',opts)};

  async function openPanel(){
    // Cek ulang sesi ke server: password bisa saja sudah diganti/di-reset dari PC lain.
    if(REMOTE&&sync.state!=='offline'){
      try{applyServer(await api({action:'login',password:sess.get(KEY_PASS)}));}
      catch(err){if(err.status===401){lostSession();return requestDev();}sync.state='offline';}
    }
    else if(!REMOTE)list=loadList();
    renderPanel();preparePlanBox();$('#devPanel').showModal();
  }
  // ---- Autosave daftar petugas: tersimpan sendiri sesaat setelah diubah ----
  let listTimer,listChain=Promise.resolve();
  function autosaveList(){
    readRows();clearTimeout(listTimer);sync.note='Menyimpan…';renderSync();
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
      catch(err){if(err.status===401)return lostSession();sync.state='offline';}
    }
    sync.note='';renderSync();
  }
  function requestDev(){
    if(isOn())return openPanel();
    $('#devPassword').value='';$('#devError').hidden=true;$('#devLogin').showModal();setTimeout(()=>$('#devPassword').focus(),50);
  }
  function download(name,text,type='text/javascript'){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),20000);}
  async function localLogin(pw){return await sha256(pw)===currentHash();}

  function init(){
    $('#devBadge').onclick=requestDev;

    $('#devLoginForm').onsubmit=async e=>{e.preventDefault();
      const pw=$('#devPassword').value,btn=$('#devLoginForm button.primary');btn.disabled=true;
      let ok=false,offline=false;
      try{
        if(REMOTE){try{const data=await api({action:'login',password:pw});applyServer(data);ok=true;}catch(err){if(err.status===401)ok=false;else{offline=true;sync.state='offline';ok=await localLogin(pw);}}}
        else ok=await localLogin(pw);
      }finally{btn.disabled=false;}
      if(ok){$('#devLogin').close();setMode(true,pw);toast(offline?'Mode pengembang aktif (offline, tidak sinkron).':'Mode pengembang aktif.');openPanel();}
      else{$('#devError').hidden=false;$('#devPassword').select();}};
    $$('[data-dev-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());

    $('#devAdd').onclick=()=>{readRows();list.push({role:'SCHOWING',name:'',nipp:''});renderPanel();const last=$$('#devRows [data-f="name"]').pop();last?.focus();};
    $('#devRows').onclick=e=>{const b=e.target.closest('[data-del]');if(!b)return;readRows();const p=list[+b.dataset.del];if(p.name&&!confirm(`Hapus ${p.name}?`))return;list.splice(+b.dataset.del,1);renderPanel();autosaveList();};
    $('#devRows').oninput=autosaveList;$('#devPanel').addEventListener('close',flushList);
    $('#devSave').onclick=async()=>{clearTimeout(listTimer);listTimer=0;await listChain;sync.note='';readRows();list=list.filter(p=>p.name);
      if(REMOTE&&sync.state!=='offline'){
        try{applyServer(await api({action:'save',password:sess.get(KEY_PASS),petugas:list}));renderPanel();return toast('Daftar petugas disimpan dan tersinkron ke semua PC.');}
        catch(err){if(err.status===401)return lostSession();if(err.status)return toast('Gagal menyimpan: '+err.message);sync.state='offline';}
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
        try{applyServer(await api({action:'password',password:sess.get(KEY_PASS),newPassword:a}));sess.set(KEY_PASS,a);$('#devNewPass').value=$('#devNewPass2').value='';return toast('Password mode pengembang diganti untuk semua PC.');}
        catch(err){if(err.status===401)return lostSession();return toast('Gagal mengganti password: '+err.message);}
      }
      localStorage.setItem(KEY_HASH,await sha256(a));$('#devNewPass').value=$('#devNewPass2').value='';toast('Password mode pengembang diganti (hanya di PC ini).');};
    $('#devReset').onclick=async()=>{
      if(!confirm('Reset Mode Pengembang?\n\n• Daftar petugas di SEMUA PC kembali ke bawaan (petugas.js).\n• Password kembali ke password awal.\n\nTindakan ini tidak bisa dibatalkan.'))return;
      if(REMOTE&&sync.state!=='offline'){
        try{applyServer(await api({action:'reset',password:sess.get(KEY_PASS)}));}
        catch(err){if(err.status===401)return lostSession();return toast('Gagal reset: '+err.message);}
      }else{try{localStorage.removeItem(KEY_LIST);localStorage.removeItem(KEY_HASH);}catch{}list=defaults();syncDatalists();}
      setMode(false);$('#devPanel').close();toast('Mode pengembang direset: daftar petugas kembali ke bawaan dan password kembali ke password awal. Segera ganti password.');};
    $('#devExit').onclick=async()=>{flushList();await listChain;await window.Autosave?.flush();setMode(false);$('#devPanel').close();toast('Mode pengembang dimatikan.');};
    $('#planApply').onclick=async()=>{
      const text=$('#planText').value,date=window.FormLangsir.date();
      if(!text.trim())return toast('Tempel dulu daftar rencana jalurnya.');
      const r=window.FormLangsir.applyPlan(text);renderPlanReport(r);
      try{localStorage.setItem(KEY_PLAN+date,text);}catch{}
      if(REMOTE&&sync.state!=='offline'){
        try{await api({action:'plan',password:sess.get(KEY_PASS),date,text});toast(`Rencana jalur ${date}: ${r.selected} KA dicentang, ${r.filled} jalur terisi. Tersinkron ke semua PC.`);}
        catch(err){if(err.status===401)return lostSession();toast(`Jalur terisi di PC ini, tapi gagal sinkron: ${err.message}`);}
      }else toast(`Rencana jalur ${date}: ${r.selected} KA dicentang, ${r.filled} jalur terisi (PC ini saja).`);
    };

    // Sesi lama (sebelum fitur sinkron) tanpa password tersimpan: minta masuk ulang.
    if(REMOTE&&isOn()&&!sess.get(KEY_PASS))setMode(false);else setMode(isOn());
    syncDatalists();renderSync();pull(true);
    window.FormLangsir?.syncPlanFromServer?.();
    window.addEventListener('focus',()=>pull(false));
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')pull(false);});
  }
  document.readyState==='loading'?document.addEventListener('DOMContentLoaded',init):init();
})();
