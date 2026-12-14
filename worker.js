// Lee planos DWG/DXF fuera de la pantalla para que la app no se pegue
const D2R=Math.PI/180;
const prog=(stage,p)=>postMessage({type:'prog',stage,p});
/* ---------- lector DXF ---------- */
function parseDXF(text){
  const N=text.length;let at=0;const rd=()=>{let e=text.indexOf('\n',at);if(e<0)e=N;const r=text.slice(at,e);at=e+1;return r};let it=0;
  const sg=[],ly=[],layers=[],lix={},texts=[];let inserts=0;
  const li=name=>{name=(name||'0').trim();if(lix[name]==null){lix[name]=layers.length;layers.push(name)}return lix[name]};
  const seg=(l,a,b,c,d,e,f)=>{if(a===d&&b===e)return;sg.push(a,b,c,d,e,f);ly.push(l)};
  const poly=(l,P,closed)=>{for(let k=1;k<P.length;k++)seg(l,P[k-1][0],P[k-1][1],P[k-1][2],P[k][0],P[k][1],P[k][2]);if(closed&&P.length>2){const a=P[P.length-1],b=P[0];seg(l,a[0],a[1],a[2],b[0],b[1],b[2])}};
  let inEnt=false,cur=null,pl=null;
  const fin=e=>{
    if(!e)return;const t=e.t,c=e.c,v=e.v;
    const g=(code,def)=>{const k=c.indexOf(code);return k<0?def:v[k]};
    const gn=(code,def=0)=>{const k=c.indexOf(code);return k<0?def:parseFloat(v[k])};
    const flip=gn(230,1)<0?-1:1;
    if(t==='LINE'){seg(li(g(8)),gn(10),gn(20),gn(30),gn(11),gn(21),gn(31))}
    else if(t==='LWPOLYLINE'){const z=gn(38),P=[];for(let k=0;k<c.length;k++){if(c[k]===10)P.push([flip*parseFloat(v[k]),0,z]);else if(c[k]===20&&P.length)P[P.length-1][1]=parseFloat(v[k])}poly(li(g(8)),P,gn(70)&1)}
    else if(t==='POLYLINE'){const f=gn(70);pl={l:li(g(8)),f,z:gn(30),P:[],skip:!!(f&(16|64))}}
    else if(t==='VERTEX'){if(pl&&!pl.skip){const vf=gn(70);if(!(vf&16))pl.P.push([gn(10),gn(20),(pl.f&8)?gn(30):pl.z])}}
    else if(t==='SEQEND'){if(pl&&!pl.skip)poly(pl.l,pl.P,pl.f&1);pl=null}
    else if(t==='ARC'||t==='CIRCLE'){const cx=flip*gn(10),cy=gn(20),z=gn(30),r=gn(40);let a0=t==='ARC'?gn(50):0,a1=t==='ARC'?gn(51):360;if(flip<0){const A=180-a1,B=180-a0;a0=A;a1=B}if(a1<=a0)a1+=360;const N=Math.max(6,Math.ceil((a1-a0)/10)),P=[];for(let k=0;k<=N;k++){const a=(a0+(a1-a0)*k/N)*D2R;P.push([cx+r*Math.cos(a),cy+r*Math.sin(a),z])}poly(li(g(8)),P,false)}
    else if(t==='SPLINE'){const P=[],F=[];for(let k=0;k<c.length;k++){const cd=c[k],x=parseFloat(v[k]);if(cd===10)P.push([x,0,0]);else if(cd===20&&P.length)P[P.length-1][1]=x;else if(cd===30&&P.length)P[P.length-1][2]=x;else if(cd===11)F.push([x,0,0]);else if(cd===21&&F.length)F[F.length-1][1]=x;else if(cd===31&&F.length)F[F.length-1][2]=x}poly(li(g(8)),F.length>1?F:P,false)}
    else if(t==='TEXT'||t==='MTEXT'){let s=(t==='MTEXT'?c.map((cd,k)=>cd===3?v[k]:'').join(''):'')+(g(1,'')||'');s=s.replace(/\\P/g,' ').replace(/\\[A-Za-z][^;\\]*;/g,'').replace(/\\[A-Za-z]/g,'').replace(/[{}]/g,'').trim();if(s)texts.push({x:gn(10),y:gn(20),z:gn(30),h:gn(40,1)||1,r:gn(50),s,l:li(g(8))})}
    else if(t==='INSERT')inserts++;
  };
  while(at<N){
    const code=parseInt(rd(),10),val=rd().trim();
    if(++it%200000===0)prog('Leyendo plano',at/N);
    if(isNaN(code))continue;
    if(!inEnt){if(code===2&&val==='ENTITIES')inEnt=true;continue}
    if(code===0){fin(cur);cur=null;if(val==='ENDSEC')break;cur={t:val,c:[],v:[]};continue}
    if(cur){cur.c.push(code);cur.v.push(val)}
  }
  fin(cur);
  if(!sg.length)throw new Error('No se encontraron líneas en el DXF. Revisa que el dibujo esté en el espacio modelo y que los bloques estén explotados.');
  let mx=Infinity,my=Infinity,Mx=-Infinity,My=-Infinity;
  for(let k=0;k<sg.length;k+=3){const x=sg[k],y=sg[k+1];if(x<mx)mx=x;if(y<my)my=y;if(x>Mx)Mx=x;if(y>My)My=y}
  const ox=Math.floor(mx),oy=Math.floor(my);
  const segs=new Float64Array(sg);for(let k=0;k<segs.length;k+=3){segs[k]-=ox;segs[k+1]-=oy}
  for(const t of texts){t.x-=ox;t.y-=oy}
  return {segs,lay:Uint16Array.from(ly),layers,texts,ox,oy,bounds:[mx-ox,my-oy,Mx-ox,My-oy],inserts};
}


async function dwgToDxf(buf){
  prog('Abriendo lector DWG',0);
  const {createModule}=await import('./dwg/libredwg-web.js');
  const m=await createModule({locateFile:f=>new URL('dwg/'+f,self.location.href).href});
  prog('Convirtiendo DWG (puede tardar)',0.05);
  m.FS.writeFile('in.dwg',new Uint8Array(buf));buf=null;
  let rc=0;try{rc=m.dwg_write_dxf('in.dwg','out.dxf')}catch(e){throw new Error('No se pudo leer el DWG ('+e.message+'). Prueba guardarlo como DXF en AutoCAD.')}
  try{m.FS.unlink('in.dwg')}catch(e){}
  let txt='';try{txt=m.FS.readFile('out.dxf',{encoding:'utf8'})}catch(e){}
  try{m.FS.unlink('out.dxf')}catch(e){}
  if(!txt||txt.indexOf('ENTITIES')<0)throw new Error('No se pudo convertir el DWG (código '+rc+'). Prueba guardarlo como DXF en AutoCAD 2010.');
  return txt}
onmessage=async e=>{
  try{
    const {kind,buf,text}=e.data;let t=text;
    if(kind==='dwg')t=await dwgToDxf(buf);
    else if(kind==='dxf'){prog('Abriendo archivo',0);t=new TextDecoder('utf-8').decode(buf)}
    const p=parseDXF(t);t=null;
    postMessage({type:'done',plan:p},[p.segs.buffer,p.lay.buffer]);
  }catch(err){postMessage({type:'err',msg:(err&&err.message)||String(err)})}
};
