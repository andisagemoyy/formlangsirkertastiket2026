(() => {
  'use strict';
  // Mode Pengembang: kelola daftar petugas.
  // Password disimpan sebagai hash SHA-256, bukan teks biasa.
  // Catatan: aplikasi ini berjalan tanpa server, jadi password ini hanya
  // mencegah perubahan tidak sengaja, bukan pengamanan penuh.
  const DEFAULT_HASH='8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918'; // hash password awal; ganti lewat panel Mode Pengembang
  const KEY_LIST='formLangsirPetugasV1',KEY_HASH='formLangsirDevHash',KEY_SESSION='formLangsirDevOn';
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
  function loadList(){try{const saved=JSON.parse(localStorage.getItem(KEY_LIST));if(Array.isArray(saved))return saved;}catch{}return (window.PETUGAS_DEFAULT||[]).map(p=>({...p}));}
  function saveList(list){localStorage.setItem(KEY_LIST,JSON.stringify(list));}
  let list=loadList();
  const isOn=()=>{try{return sessionStorage.getItem(KEY_SESSION)==='1';}catch{return false;}};
  const personText=p=>p.nipp?`${p.name} / ${p.nipp}`:p.name;

  function syncDatalists(){
    for(const [role,,inputId] of ROLES){
      const input=document.getElementById(inputId);if(!input)continue;
      let dl=document.getElementById('dl-'+role);
      if(!dl){dl=document.createElement('datalist');dl.id='dl-'+role;document.body.appendChild(dl);input.setAttribute('list',dl.id);input.setAttribute('autocomplete','off');}
      dl.innerHTML=list.filter(p=>p.role===role&&p.name).sort((a,b)=>a.name.localeCompare(b.name)).map(p=>`<option value="${esc(personText(p))}"></option>`).join('');
    }
  }
  function toast(msg){const el=$('#toast');if(!el)return alert(msg);el.textContent=msg;el.className='toast';el.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>el.hidden=true,3500);}

  function renderPanel(){
    const roleOpts=cur=>ROLES.map(([v,l])=>`<option value="${v}" ${v===cur?'selected':''}>${l}</option>`).join('');
    $('#devRows').innerHTML=list.length?list.map((p,i)=>`<tr data-i="${i}"><td><select data-f="role">${roleOpts(p.role)}</select></td><td><input data-f="name" value="${esc(p.name)}" placeholder="Nama petugas"></td><td><input data-f="nipp" value="${esc(p.nipp)}" placeholder="NIPP" inputmode="numeric"></td><td><button type="button" class="danger-text" data-del="${i}" title="Hapus">Hapus</button></td></tr>`).join(''):'<tr><td colspan="4" class="dev-empty">Belum ada petugas. Klik "+ Tambah petugas".</td></tr>';
    const counts=ROLES.map(([v,l])=>`${l}: ${list.filter(p=>p.role===v).length}`).join(' · ');
    $('#devCount').textContent=`${list.length} petugas · ${counts}`;
  }
  function readRows(){
    $$('#devRows tr[data-i]').forEach(tr=>{const p=list[+tr.dataset.i];$$('[data-f]',tr).forEach(el=>p[el.dataset.f]=el.value.trim());});
  }
  function setMode(on){
    try{on?sessionStorage.setItem(KEY_SESSION,'1'):sessionStorage.removeItem(KEY_SESSION);}catch{}
    $('#devBadge').textContent=on?'Mode Pengembang (aktif)':'Mode Pengembang';$('#devBadge').classList.toggle('on',on);
  }
  function openPanel(){list=loadList();renderPanel();$('#devPanel').showModal();}
  function requestDev(){
    if(isOn())return openPanel();
    $('#devPassword').value='';$('#devError').hidden=true;$('#devLogin').showModal();setTimeout(()=>$('#devPassword').focus(),50);
  }
  function download(name,text,type='text/javascript'){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),20000);}

  function init(){
    $('#devBadge').onclick=requestDev;

    $('#devLoginForm').onsubmit=async e=>{e.preventDefault();
      if(await sha256($('#devPassword').value)===currentHash()){$('#devLogin').close();setMode(true);toast('Mode pengembang aktif.');openPanel();}
      else{$('#devError').hidden=false;$('#devPassword').select();}};
    $$('[data-dev-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());

    $('#devAdd').onclick=()=>{readRows();list.push({role:'SCHOWING',name:'',nipp:''});renderPanel();const last=$$('#devRows [data-f="name"]').pop();last?.focus();};
    $('#devRows').onclick=e=>{const b=e.target.closest('[data-del]');if(!b)return;readRows();const p=list[+b.dataset.del];if(p.name&&!confirm(`Hapus ${p.name}?`))return;list.splice(+b.dataset.del,1);renderPanel();};
    $('#devSave').onclick=()=>{readRows();list=list.filter(p=>p.name);saveList(list);syncDatalists();renderPanel();toast('Daftar petugas disimpan.');};
    $('#devExport').onclick=()=>{readRows();const clean=list.filter(p=>p.name);
      download('petugas.js',`// Daftar petugas bawaan. Dibuat dari Mode Pengembang ${new Date().toLocaleString('id-ID')}.\n// role: SCHOWING | PLR | MAS | PAP\nwindow.PETUGAS_DEFAULT = ${JSON.stringify(clean,null,2)};\n`);
      toast('petugas.js diunduh. Ganti file petugas.js di repo agar berlaku di semua komputer.');};
    $('#devImport').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const text=await f.text(),json=JSON.parse(text.slice(text.indexOf('['),text.lastIndexOf(']')+1));
      if(!Array.isArray(json))throw new Error('format');list=json.filter(p=>p&&p.name).map(p=>({role:ROLES.some(r=>r[0]===p.role)?p.role:'SCHOWING',name:String(p.name),nipp:String(p.nipp||'')}));renderPanel();toast(`${list.length} petugas dimuat. Klik Simpan untuk menerapkan.`);}
      catch{toast('File tidak dikenali. Pakai petugas.js hasil unduhan.');}e.target.value='';};
    $('#devPassForm').onsubmit=async e=>{e.preventDefault();const a=$('#devNewPass').value,b=$('#devNewPass2').value;
      if(a.length<4)return toast('Password minimal 4 karakter.');if(a!==b)return toast('Konfirmasi password tidak sama.');
      localStorage.setItem(KEY_HASH,await sha256(a));$('#devNewPass').value=$('#devNewPass2').value='';toast('Password mode pengembang diganti (berlaku di browser ini).');};
    $('#devReset').onclick=()=>{if(!confirm('Kembalikan daftar petugas ke isi petugas.js bawaan?'))return;localStorage.removeItem(KEY_LIST);list=loadList();renderPanel();syncDatalists();toast('Daftar petugas dikembalikan ke bawaan.');};
    $('#devExit').onclick=()=>{setMode(false);$('#devPanel').close();toast('Mode pengembang dimatikan.');};

    setMode(isOn());syncDatalists();
  }
  document.readyState==='loading'?document.addEventListener('DOMContentLoaded',init):init();
})();
