(function(global){
  'use strict';

  const fromBase64=value=>{
    if(typeof Buffer!=='undefined')return new Uint8Array(Buffer.from(value,'base64'));
    const raw=atob(value),out=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i);
    return out;
  };
  const xml=value=>String(value??'').replace(/[&<>"']/g,ch=>({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'
  }[ch]));
  const column=n=>{let out='';for(;n;n=Math.floor((n-1)/26))out=String.fromCharCode(65+(n-1)%26)+out;return out;};
  const address=(row,col)=>`${column(col)}${row}`;

  function replaceCell(source,cell,value){
    const content=`<is><t xml:space="preserve">${xml(value)}</t></is>`;
    const target=new RegExp(`<c\\s+([^>]*\\br="${cell}"[^>]*?)(?:\\s*\\/\\s*>|>[\\s\\S]*?<\\/c>)`);
    const build=attrs=>`<c ${attrs.replace(/\s+t="[^"]*"/g,'')} t="inlineStr">${content}</c>`;
    if(target.test(source))return source.replace(target,(_,attrs)=>build(attrs));
    throw new Error(`Sel template ${cell} tidak ditemukan.`);
  }

  function trimSheet(source,count){
    const endRow=count*26;
    source=source.replace(/<dimension\b[^>]*\bref="[^"]*"/,`<dimension ref="B1:F${endRow}"`);
    source=source.replace(/<sheetData>([\s\S]*?)<\/sheetData>/,(_,body)=>{
      const rows=[...body.matchAll(/<row\b[\s\S]*?<\/row>|<row\b[^>]*\/>/g)]
        .map(match=>match[0])
        .filter(row=>Number(row.match(/\br="(\d+)"/)?.[1]||0)<=endRow);
      return `<sheetData>${rows.join('')}</sheetData>`;
    });
    source=source.replace(/<mergeCells\b[^>]*>([\s\S]*?)<\/mergeCells>/,(_,body)=>{
      const merges=[...body.matchAll(/<mergeCell\b[^>]*\bref="([^"]+)"[^>]*\/>/g)]
        .filter(match=>Math.max(...[...match[1].matchAll(/\d+/g)].map(x=>Number(x[0])))<=endRow)
        .map(match=>match[0]);
      return `<mergeCells count="${merges.length}">${merges.join('')}</mergeCells>`;
    });
    source=source.replace(/<rowBreaks\b[^>]*>[\s\S]*?<\/rowBreaks>/g,'');
    const breaks=[];
    /* Tiap lembar = baris 52k+2 s.d. 52k+53 (lembar 1 mulai baris 1): form atas, jeda, form bawah,
     * baris kosong penutup. Dengan batas di baris 53, 105, ... semua lembar mulai tepat dari
     * baris pertama form, sehingga letak form sama di setiap lembar (lihat alignHalves). */
    for(let id=53;id<endRow;id+=52)breaks.push(`<brk id="${id}" man="true" max="16383" min="0"/>`);
    if(breaks.length){
      const block=`<rowBreaks count="${breaks.length}" manualBreakCount="${breaks.length}">${breaks.join('')}</rowBreaks>`;
      source=source.replace(/<drawing\b/,`${block}<drawing`);
    }
    return source;
  }

  function trimDrawing(source,count){
    const endRow=count*26;
    return source.replace(/<xdr:(oneCellAnchor|twoCellAnchor)\b[\s\S]*?<\/xdr:\1>/g,block=>{
      const fromRow=Number(block.match(/<xdr:from>[\s\S]*?<xdr:row>(\d+)<\/xdr:row>/)?.[1]||0);
      return fromRow<endRow?block:'';
    });
  }

  /* Logo form ke-3 dan ke-4 di template merentang dua baris sehingga turun
   * menimpa "Hari/Tanggal". Samakan ukuran dan letaknya dengan logo form 1. */
  function normalizeDrawing(source){
    const anchor=/<xdr:(oneCellAnchor|twoCellAnchor)\b[\s\S]*?<\/xdr:\1>/g;
    const rowOf=block=>Number(block.match(/<xdr:from>[\s\S]*?<xdr:row>(\d+)<\/xdr:row>/)?.[1]||0);
    const reference=(source.match(anchor)||[]).filter(block=>rowOf(block)===0);
    if(!reference.length)return source;
    const counter=new Map();
    return source.replace(anchor,block=>{
      const row=rowOf(block),k=counter.get(row)||0;counter.set(row,k+1);
      const ref=reference[k%reference.length];
      const shift=part=>(ref.match(new RegExp(`<xdr:${part}>[\\s\\S]*?<\\/xdr:${part}>`))?.[0]||'').replace(/<xdr:row>(\d+)<\/xdr:row>/,(_,r)=>`<xdr:row>${Number(r)+row}</xdr:row>`);
      for(const part of ['from','to']){
        const replacement=shift(part);
        if(replacement)block=block.replace(new RegExp(`<xdr:${part}>[\\s\\S]*?<\\/xdr:${part}>`),replacement);
      }
      return block;
    });
  }

  function trimWorkbook(source,count){
    return source.replace(/(&apos;Form Langsir&apos;!\$B\$1:\$F\$)\d+/,(_,prefix)=>`${prefix}${count*26}`);
  }

  /*
   * Tulisan jalur (Posisi Awal / Posisi Akhir) dan nomor kereta (R/L)
   * dicetak besar, tebal, dan di tengah sel. Kolom lain tidak diubah.
   */
  const TRACK_FONT_SIZE=20,CODE_FONT_SIZE=22,HEADER_ROW_HEIGHT=30;
  const trackText=value=>String(value||'').replace(/^(JAKK|DAO) /,'$1\n');

  /* Baris judul tabel ("Rangkaian / No Kereta / No Gerbong" dst.) di sebagian
   * form template terlalu pendek (12,75) sehingga tulisannya terpotong.
   * Samakan dengan tinggi baris judul form lain. */
  function fixHeaderRow(sheet,row){return setRowHeight(sheet,row,HEADER_ROW_HEIGHT);}

  function cellStyle(sheet,cell){
    const tag=sheet.match(new RegExp(`<c\\s+[^>]*\\br="${cell}"[^>]*>`));
    return Number(tag?.[0].match(/\bs="(\d+)"/)?.[1]||0);
  }
  function setCellStyle(sheet,cell,style){
    return sheet.replace(new RegExp(`<c\\s+([^>]*\\br="${cell}"[^>]*?)(\\s*\\/?>)`),(_,attrs,end)=>`<c ${attrs.replace(/\s*\bs="\d+"/,'')} s="${style}"${end}`);
  }
  /* Mulai lembar ke-2 (form ke-3 dst.) tinggi baris template lebih pendek dari
   * lembar pertama, sehingga form terlihat rapat dan logo menimpa tulisan.
   * Salin tinggi baris lembar pertama: form ganjil mengikuti form 1, form genap
   * mengikuti form 2, baris jeda antarform mengikuti baris 26/27. */
  function setRowHeight(sheet,row,height){
    if(height==null)return sheet;
    return sheet.replace(new RegExp(`<row\\s+([^>]*\\br="${row}"[^>]*?)(\\s*\\/?>)`),(_,attrs,end)=>{
      attrs=attrs.replace(/\s*\bht="[^"]*"/,'').replace(/\s*\bcustomHeight="[^"]*"/,'');
      return `<row ${attrs} ht="${height}" customHeight="true"${end}`;
    });
  }
  function normalizeRowHeights(sheet,count,formStart){
    const heights=new Map([...sheet.matchAll(/<row\s+[^>]*>/g)].map(([tag])=>[Number(tag.match(/\br="(\d+)"/)?.[1]),tag.match(/\bht="([\d.]+)"/)?.[1]]));
    for(let index=2;index<count;index++){
      const start=formStart(index),model=formStart(index%2);
      sheet=setRowHeight(sheet,start,heights.get(index%2===0?26:27));
      for(let r=1;r<=25;r++)sheet=setRowHeight(sheet,start+r,heights.get(model+r));
    }
    return sheet;
  }

  /* Baris area gerakan yang tinggi (>= 20 pt, baris 7–17 tiap form) diperkecil supaya
   * dua form muat dalam satu lembar. Baris judul, tanggal, dan petugas tidak diubah.
   * Dibulatkan ke kelipatan 0,75 pt karena Excel menyimpan tinggi baris per piksel. */
  const MOVEMENT_ROW_SCALE=0.667;
  function compressMovementRows(sheet,count,formStart){
    const heights=new Map([...sheet.matchAll(/<row\s+[^>]*>/g)].map(([tag])=>[Number(tag.match(/\br="(\d+)"/)?.[1]),Number(tag.match(/\bht="([\d.]+)"/)?.[1])]));
    for(let index=0;index<count;index++){
      const start=formStart(index);
      for(let r=7;r<=17;r++){
        const row=start+r,height=heights.get(row);
        if(height>=20)sheet=setRowHeight(sheet,row,Math.round(height*MOVEMENT_ROW_SCALE/0.75)*0.75);
      }
    }
    return sheet;
  }

  /*
   * Kertas Letter dibelah dua di tengah (5,5 inci). Supaya tumpukan kertas bisa dipotong
   * sekaligus, setiap lembar harus persis sama:
   * - semua form memakai tinggi baris form 1 (form bawah tidak lagi lebih pendek);
   * - form atas seluruhnya di atas garis potong, form bawah seluruhnya di bawahnya;
   * - lembar ke-2 dst. tidak lagi bergeser satu baris kosong dibanding lembar 1.
   *
   * PENTING: di printer Epson LX-310, Excel membulatkan tiap baris ke resolusi printer sehingga
   * baris menjadi sampai ±13% lebih tinggi daripada di file (diukur dari pratinjau cetak
   * 22-12-2026; baris Nama/NIPP form bawah terlempar ke lembar baru). Karena itu tata letak
   * harus tetap muat bila baris melar 15%: 34 + 2 x form x 1,15 + jeda < 778 pt.
   */
  const PAGE_HEIGHT_PT=792,HALF_PT=PAGE_HEIGHT_PT/2,PAD_ROW_PT=15,END_ROW_PT=3,FORM_SCALE=70,TOP_PT=34,CUT_CLEARANCE_PT=8;
  /* Seperti setRowHeight, tetapi membuat baris kosong bila baris itu belum ada di template. */
  function forceRowHeight(sheet,row,height){
    if(new RegExp(`<row\\s+[^>]*\\br="${row}"`).test(sheet))return setRowHeight(sheet,row,height);
    const tag=`<row r="${row}" ht="${height}" customHeight="true"/>`;
    let placed=false;
    sheet=sheet.replace(/<row\s+[^>]*\br="(\d+)"[^>]*>/g,(m,r)=>{if(!placed&&Number(r)>row){placed=true;return tag+m;}return m;});
    return placed?sheet:sheet.replace('</sheetData>',tag+'</sheetData>');
  }
  function alignHalves(sheet,count,formStart){
    const heights=new Map([...sheet.matchAll(/<row\s+[^>]*>/g)].map(([tag])=>[Number(tag.match(/\br="(\d+)"/)?.[1]),Number(tag.match(/\bht="([\d.]+)"/)?.[1]||15)]));
    /* Skala sama untuk 1 form maupun banyak form, supaya ukuran dan letak form selalu sama. */
    sheet=sheet.replace(/(<pageSetup\b[^>]*\bscale=")\d+"/,`$1${FORM_SCALE}"`);
    const scale=FORM_SCALE/100;
    const model=[];for(let r=1;r<=25;r++)model[r]=heights.get(r)||15;
    const formPt=model.slice(1).reduce((a,b)=>a+b,0);
    for(let index=1;index<count;index++){
      const start=formStart(index);
      for(let r=1;r<=25;r++)sheet=forceRowHeight(sheet,start+r,model[r]);
    }
    /* Tanpa pelebaran baris pun, form bawah mulai sedikit di bawah garis potong. */
    const gap=Math.round((HALF_PT+CUT_CLEARANCE_PT-TOP_PT-formPt*scale)/scale/0.75)*0.75;
    if(count>1)sheet=forceRowHeight(sheet,26,PAD_ROW_PT);
    for(let index=1;index<count;index+=2){
      const row=formStart(index);
      sheet=forceRowHeight(sheet,row,index===1?Math.round((gap-PAD_ROW_PT)*100)/100:gap);
      if(index+1<count)sheet=forceRowHeight(sheet,formStart(index+1),END_ROW_PT);
    }
    const top=TOP_PT/72;
    sheet=sheet.replace(/<pageMargins\b[^>]*\/>/,tag=>tag.replace(/\btop="[^"]*"/,`top="${top.toFixed(4)}"`).replace(/\bheader="[^"]*"/,'header="0.1"').replace(/\bfooter="[^"]*"/,'footer="0.1"'));
    return sheet;
  }

  function addBigStyle(styles,baseStyle,size){
    let fontId=-1;
    styles=styles.replace(/<fonts\b([^>]*)>([\s\S]*?)<\/fonts>/,(_,attrs,body)=>{
      const fonts=body.match(/<font\b[\s\S]*?<\/font>|<font\s*\/>/g)||[];
      fontId=fonts.length;
      const font=`<font><b val="true"/><sz val="${size}"/><color rgb="FF000000"/><name val="Calibri"/><family val="2"/></font>`;
      return `<fonts${attrs.replace(/\s*\bcount="\d+"/,'')} count="${fonts.length+1}">${body}${font}</fonts>`;
    });
    let styleId=-1;
    styles=styles.replace(/<cellXfs\b([^>]*)>([\s\S]*?)<\/cellXfs>/,(_,attrs,body)=>{
      const xfs=body.match(/<xf\b[^>]*\/>|<xf\b[^>]*>[\s\S]*?<\/xf>/g)||[];
      styleId=xfs.length;
      const base=xfs[baseStyle]||xfs[0]||'<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>';
      const align='<alignment horizontal="center" vertical="center" wrapText="true"/>';
      let xf=base.replace(/\bfontId="\d+"/,`fontId="${fontId}"`).replace(/\s*\bapplyFont="[^"]*"/,'').replace(/\s*\bapplyAlignment="[^"]*"/,'');
      xf=xf.replace(/^<xf\b/,'<xf applyFont="true" applyAlignment="true"');
      xf=/\/>$/.test(xf)&&!/<\/xf>$/.test(xf)?xf.replace(/\s*\/>$/,`>${align}</xf>`):xf.replace(/<alignment\b[^>]*\/>/,'').replace(/^(<xf\b[^>]*>)/,`$1${align}`);
      return `<cellXfs${attrs.replace(/\s*\bcount="\d+"/,'')} count="${xfs.length+1}">${body}${xf}</cellXfs>`;
    });
    if(fontId<0||styleId<0)throw new Error('Gaya template Excel tidak dikenali.');
    return {styles,styleId};
  }

  class XlsxTemplate {
    constructor(templates){this.templates=templates||{};}
    formStart(index){return index===0?0:26*index+1;}
    /* Baris awal tiap gerakan. Form biasa: 2 gerakan (baris 7–12 dan 13–17).
     * Form 3 gerakan (langsir 1 kereta bagasi): area yang sama dibagi menjadi
     * baris 7–10, 11–13, dan 14–17, sehingga ukuran form tidak berubah. */
    movementRows(order){return (order?.steps?.length||0)>=3?[7,11,14]:[7,13];}
    trackCells(index,order){const o=this.formStart(index);return this.movementRows(order).flatMap(row=>[address(row+o,3),address(row+o,4)]);}
    codeCells(index,order){const o=this.formStart(index);return this.movementRows(order).map(row=>address(row+o,2));}
    splitMovementArea(sheet,index){
      const o=this.formStart(index),cols=['B','C','D','E','F'];
      const old=new Set(cols.flatMap(c=>[`${c}${7+o}:${c}${12+o}`,`${c}${13+o}:${c}${17+o}`]));
      const fresh=cols.flatMap(c=>[[7,10],[11,13],[14,17]].map(([a,b])=>`<mergeCell ref="${c}${a+o}:${c}${b+o}"/>`));
      sheet=sheet.replace(/<mergeCells\b[^>]*>([\s\S]*?)<\/mergeCells>/,(_,body)=>{
        const kept=(body.match(/<mergeCell\b[^>]*\/>/g)||[]).filter(m=>!old.has(m.match(/\bref="([^"]+)"/)?.[1]));
        const all=[...kept,...fresh];
        return `<mergeCells count="${all.length}">${all.join('')}</mergeCells>`;
      });
      for(const col of ['E','F']){
        const style=cellStyle(sheet,`${col}${7+o}`);
        for(const row of [11,14])sheet=setCellStyle(sheet,`${col}${row+o}`,style);
      }
      return sheet;
    }
    fields(order,index){
      const values=new Map(),offset=this.formStart(index),set=(row,col,value)=>values.set(address(row+offset,col),value);
      let suffix='';
      if(order?.service_date){
        const d=new Date(`${order.service_date}T00:00:00`),roman=['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'];
        suffix=`       /${roman[d.getMonth()]}/JAKK/${d.getFullYear()}`;
      }
      set(2,2,'NOMOR : '+suffix);
      let date='';
      if(order?.service_date){
        const p=order.service_date.split('-'),day=order.service_day||['MINGGU','SENIN','SELASA','RABU','KAMIS','JUMAT','SABTU'][new Date(`${order.service_date}T00:00:00`).getDay()];
        date=`${day}, ${p[2]} / ${p[1]} / ${p[0]}`;
      }
      set(3,3,': '+date);set(4,3,': '+(order?.start_time||''));set(5,3,': '+(order?.end_time||''));
      const rows=this.movementRows(order);
      if(rows.length===3)for(let col=2;col<=6;col++)set(13,col,'');
      rows.forEach((row,i)=>{
        const step=order?.steps?.[i]||{};
        set(row,2,step.train_code||'');set(row,3,trackText(step.from_track));set(row,4,trackText(step.to_track));set(row,5,step.movement||'');
        set(row,6,'Melalui sinyal langsir :'+(Object.keys(step).length?'\n'+(step.signals||''):'')+'\nwesel : '+(step.switches||''));
      });
      const columns={'SCHOWING':2,'PLR':3,'MAS':5,'PAP/PPKA':6};
      for(const [role,col] of Object.entries(columns)){
        const person=order?.staff?.[role]||{};
        set(24,col,'Nama : '+(person.name||''));set(25,col,'NIPP   : '+(person.nipp||''));
      }
      return values;
    }
    async export(orders){
      if(!global.JSZip)throw new Error('Mesin XLSX belum dimuat.');
      if(!orders.length||orders.length>23)throw new Error('Pilih 1 sampai 23 form.');
      const capacity=orders.length===1?1:orders.length<=4?4:orders.length<=10?10:23;
      const template=this.templates[String(capacity)];
      if(!template)throw new Error('Template Excel tidak tersedia.');
      const archive=await global.JSZip.loadAsync(fromBase64(template));
      const sheetFile=archive.file('xl/worksheets/sheet1.xml');
      if(!sheetFile)throw new Error('Worksheet template tidak ditemukan.');
      let sheet=trimSheet(await sheetFile.async('string'),orders.length);
      orders.forEach((order,index)=>{
        for(const [cell,value] of this.fields(order,index))sheet=replaceCell(sheet,cell,value);
        if(this.movementRows(order).length===3)sheet=this.splitMovementArea(sheet,index);
      });
      const stylesFile=archive.file('xl/styles.xml');
      if(stylesFile){
        const track=addBigStyle(await stylesFile.async('string'),cellStyle(sheet,'C7'),TRACK_FONT_SIZE);
        const code=addBigStyle(track.styles,cellStyle(sheet,'B7'),CODE_FONT_SIZE);
        archive.file('xl/styles.xml',code.styles);
        orders.forEach((order,index)=>{
          for(const cell of this.trackCells(index,order))sheet=setCellStyle(sheet,cell,track.styleId);
          for(const cell of this.codeCells(index,order))sheet=setCellStyle(sheet,cell,code.styleId);
        });
      }
      sheet=normalizeRowHeights(sheet,orders.length,index=>this.formStart(index));
      orders.forEach((_,index)=>{sheet=fixHeaderRow(sheet,6+this.formStart(index));});
      sheet=compressMovementRows(sheet,orders.length,index=>this.formStart(index));
      sheet=alignHalves(sheet,orders.length,index=>this.formStart(index));
      archive.file('xl/worksheets/sheet1.xml',sheet);
      const drawingFile=archive.file('xl/drawings/drawing1.xml');
      if(drawingFile)archive.file('xl/drawings/drawing1.xml',normalizeDrawing(trimDrawing(await drawingFile.async('string'),orders.length)));
      const workbookFile=archive.file('xl/workbook.xml');
      if(workbookFile)archive.file('xl/workbook.xml',trimWorkbook(await workbookFile.async('string'),orders.length));
      return archive.generateAsync({type:'uint8array',compression:'DEFLATE',compressionOptions:{level:6},platform:'DOS'});
    }
  }

  global.XlsxTemplate=XlsxTemplate;
})(typeof window!=='undefined'?window:globalThis);
