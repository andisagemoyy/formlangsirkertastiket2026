(() => {
  'use strict';
  /*
   * AUTOSAVE MODE PENGEMBANG
   * Selama Mode Pengembang aktif (situs dibuka dari internet), isian jalur, centang, data petugas/jam,
   * dan KA Nataru tambahan tersimpan sendiri ke server per tanggal dinas. Perangkat lain yang masuk
   * Mode Pengembang dan membuka tanggal yang sama langsung mendapat isian itu.
   *
   * "base" = isi server terakhir yang diketahui perangkat ini. Selisih layar dengan base = belum terkirim.
   */
  const F=window.FormLangsir,D=F.draft,$=s=>document.querySelector(s);
  const KEY_BASE='formLangsirDraftBase:',KEY_SEL='formLangsirDraftSel:',DELAY=700,RETRY=10000,POLL=30000,IDLE=600000;
  const read=k=>{try{return JSON.parse(localStorage.getItem(k));}catch{return null;}};
  const write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch{}};
  const str=(k,v)=>{const c=D.clean(k,v);return c===null?null:JSON.stringify(c);};
  const isNat=k=>k.startsWith('nat|');
  let on=false,ctx=null,timer=0,lastActive=Date.now();

  function status(text,cls=''){const el=$('#autosaveStatus');el.hidden=!text;el.textContent=text;el.className='autosave-status '+cls;}
  const saved=()=>status(`Autosave aktif · tersimpan ${new Date().toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'})}`,'ok');
  function strings(items){const out={};for(const [k,v] of Object.entries(items))out[k]=str(k,v);return out;}
  function saveBase(c){
    const dated={},common={};for(const [k,v] of Object.entries(c.base))(isNat(k)?common:dated)[k]=v;
    write(KEY_BASE+c.date,dated);write(KEY_BASE+'umum',common);
  }
  function diff(c){
    const local=strings(D.collect(c.date)),out={};
    for(const k of new Set([...Object.keys(local),...Object.keys(c.base)]))if((local[k]??null)!==(c.base[k]??null))out[k]=local[k]??null;
    return out;
  }
  const parse=changes=>Object.fromEntries(Object.entries(changes).map(([k,v])=>[k,v===null?null:JSON.parse(v)]));
  function later(ms,force=false){clearTimeout(timer);timer=setTimeout(()=>{if(!ctx)return;ctx.ready?push(force):start();},ms);}
  function failed(c,err){
    if(c!==ctx)return;
    if(err.status===401){window.DevMode.lostSession();return;}
    status('Belum tersimpan ke server · tersimpan di perangkat ini, dicoba lagi otomatis','bad');later(RETRY,true);
  }

  /* Buka tanggal: ambil draf server lalu gabung dengan isian di perangkat ini. */
  async function start(){
    if(!on)return;
    clearTimeout(timer);
    const c=ctx={date:F.date(),base:{},ready:false,sending:false,again:false};
    if(!c.date){status('Pilih tanggal dinas untuk memakai autosave.','bad');return;}
    const keep=read(KEY_SEL+c.date);
    if(Array.isArray(keep)){
      const now=new Set(D.selection()),next=new Set(keep);
      for(const k of D.touched)now.has(k)?next.add(k):next.delete(k);
      D.setSelection([...next]);
    }
    write(KEY_SEL+c.date,D.selection());
    status('Memuat isian dari server…');
    let items;
    try{items=(await window.DevMode.draft(c.date,{})).items||{};}catch(err){return failed(c,err);}
    if(c!==ctx)return;
    const server=strings(items),local=strings(D.collect(c.date)),dated=read(KEY_BASE+c.date),common=read(KEY_BASE+'umum'),take={};
    for(const k of Object.keys(server)){
      const mine=local[k]??null,known=isNat(k)?common:dated,isSel=k.startsWith('sel|');
      if(mine===server[k])continue;
      if(isSel&&D.touched.has(k.slice(4)))continue;               // baru saja dicentang/dilepas di sini
      const changedHere=known&&mine!==(known[k]??null),changedThere=!known||server[k]!==(known[k]??null);
      if(changedHere&&!changedThere&&(mine!==null||isSel))continue; // hanya berubah di sini: kirim
      take[k]=items[k];
    }
    c.base=server;c.ready=true;D.touched.clear();
    D.apply(c.date,take);saveBase(c);
    // Tanggal yang belum punya draf: pakai Rencana jalur bila ada.
    if(!Object.keys(server).some(k=>!isNat(k)))await F.syncPlanFromServer(true);
    if(c===ctx)push(true);
  }

  /* Kirim perubahan, terima isi terbaru dari perangkat lain. */
  async function push(force=false,opts={}){
    const c=ctx;if(!on||!c?.ready)return;
    if(c.sending){c.again=true;return;}
    const changes=diff(c),count=Object.keys(changes).length;
    if(!count&&!force)return;
    clearTimeout(timer);c.sending=true;if(count)status('Menyimpan…');
    let items;
    try{items=(await window.DevMode.draft(c.date,parse(changes),opts)).items||{};}
    catch(err){c.sending=false;return failed(c,err);}
    c.sending=false;
    if(c!==ctx){Object.assign(c.base,changes);saveBase(c);return;}
    const server=strings(items),take={},local=strings(D.collect(c.date)),busy=D.busy();
    for(const k of Object.keys(server)){
      if(k in changes){c.base[k]=changes[k];continue;}
      if(busy||server[k]===(c.base[k]??null))continue;
      if((local[k]??null)===(c.base[k]??null))take[k]=items[k];
      c.base[k]=server[k];
    }
    if(Object.keys(take).length)D.apply(c.date,take);
    saveBase(c);
    c.again=false;
    if(Object.keys(diff(c)).length)later(DELAY);else saved();
  }

  window.Autosave={
    isOn:()=>on,start,flush:()=>push(false,{keepalive:true}),
    setOn(value){
      if(value===on)return;on=value;
      if(on)start();else{clearTimeout(timer);ctx=null;status('');}
    },
    /* Dipanggil script.js setiap ada perubahan isian atau centang. */
    changed(){
      if(!on||!ctx)return;
      write(KEY_SEL+ctx.date,D.selection());
      if(ctx.ready&&Object.keys(diff(ctx)).length){status('Menyimpan…');later(DELAY);}
    },
    /* Centang disimpan per tanggal: kirim sisa tanggal lama, lalu mulai dari centang tanggal baru. */
    beforeDateChange(){
      if(!on||!ctx)return;
      const old=ctx;if(old.ready){const changes=diff(old);
        if(Object.keys(changes).length)window.DevMode.draft(old.date,parse(changes)).then(()=>{Object.assign(old.base,changes);saveBase(old);}).catch(()=>{});}
      ctx=null;clearTimeout(timer);D.touched.clear();D.setSelection([]);
    }
  };

  for(const ev of ['pointerdown','keydown'])document.addEventListener(ev,()=>{lastActive=Date.now();},{passive:true});
  document.addEventListener('visibilitychange',()=>{
    if(!on||!ctx)return;
    if(document.visibilityState==='hidden')push(false,{keepalive:true});
    else if(ctx.ready)push(true);else start();
  });
  window.addEventListener('focus',()=>{if(on&&ctx?.ready)push(true);});
  setInterval(()=>{if(on&&ctx?.ready&&document.visibilityState==='visible'&&Date.now()-lastActive<IDLE)push(true);},POLL);
})();
