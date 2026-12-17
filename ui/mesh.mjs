/* Lightweight 3D preview. No scripts, textures or external references are resolved. */
import {tr} from './i18n.mjs';
const invalid=()=>{throw new Error(tr('Usa un OBJ o GLB 2.0 con triángulos, sin compresión y de hasta 50 000 caras.'))};
function normalize(v,f){
  if(!v.length||!f.length||v.length>60000||f.length>50000) invalid();
  const lo=[Infinity,Infinity,Infinity],hi=lo.map(n=>-n);
  for(const p of v){
    if(p.length!==3||p.some(n=>!Number.isFinite(n)||Math.abs(n)>1e12))invalid();
    p.forEach((n,i)=>{lo[i]=Math.min(n,lo[i]);hi[i]=Math.max(n,hi[i])});
  }
  for(const t of f)if(t.length!==3||!t.every(i=>Number.isInteger(i)&&i>=0&&i<v.length))invalid();
  const size=Math.max(...lo.map((n,i)=>hi[i]-n));
  if(!size)invalid();
  return {v:v.map(p=>p.map((n,i)=>(2*n-lo[i]-hi[i])/size)), f};
}
export function obj(text){
  const v=[], f=[];
  for(const line of text.split(/\r?\n/)){
    const [cmd,...rest]=line.split('#',1)[0].trim().split(/\s+/);
    if(cmd==='v')v.push(rest.slice(0,3).map(Number));
    if(cmd==='f'){
      if(rest.length>512)invalid();
      const ids=rest.map(s=>{const n=Number(s.split('/')[0]);return n<0?v.length+n:n-1});
      for(let i=2;i<ids.length;i++)f.push([ids[0],ids[i-1],ids[i]]);
    }
    if(v.length>60000||f.length>50000)invalid();
  }
  return normalize(v,f);
}
export function glb(buffer){
  const dv=new DataView(buffer),u=i=>dv.getUint32(i,true);
  if(u(0)!==0x46546c67||u(4)!==2||u(8)!==buffer.byteLength||u(16)!==0x4e4f534a)invalid();
  const start=20+u(12),bin=start+8;
  const file=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,u(12))));
  if(u(start+4)!==0x004e4942||bin+u(start)>buffer.byteLength)invalid();
  const part=file.meshes?.[0]?.primitives?.[0];
  if(!part||(part.mode??4)!==4||part.extensions?.KHR_draco_mesh_compression)invalid();
  function array(id,vec){
    const a=file.accessors[id], b=file.bufferViews[a.bufferView];
    const bytes=({5121:1,5123:2,5125:4,5126:4})[a.componentType];
    const width=vec?12:bytes,step=b.byteStride??width, offset=a.byteOffset??0, from=b.byteOffset??0;
    if(b.buffer!==0||a.sparse||!bytes||a.type!==(vec?'VEC3':'SCALAR')
        ||(a.componentType===5126)!==vec||a.count>(vec?60000:150000)
        ||![step,from,offset,a.count,b.byteLength].every(x=>Number.isSafeInteger(x)&&x>=0)
        ||step<width||offset+(a.count-1)*step+width>b.byteLength||from+b.byteLength>u(start))invalid();
    return Array.from({length:a.count},(_,i)=>{
      const j=bin+from+offset+i*step;
      return vec?[0,4,8].map(d=>dv.getFloat32(j+d,true)):
        bytes===1?dv.getUint8(j):bytes===2?dv.getUint16(j,true):u(j);
    });
  }
  const v=array(part.attributes.POSITION,true);
  const ids=part.indices===undefined?v.map((_,i)=>i):array(part.indices,false);
  if(ids.length%3)invalid();
  const f=[];
  for(let i=0;i<ids.length;i+=3) f.push(ids.slice(i,i+3));
  return normalize(v,f);
}
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const unit=p=>{const n=Math.hypot(...p)||1;return p.map(x=>x/n)};
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const tau=Math.PI*2;
export function knot(){
  const v=[], f=[], steps=132, sides=14;
  function path(t){
    const r=1.24+.52*Math.cos(3*t);
    return [r*Math.cos(2*t),r*Math.sin(2*t),.72*Math.sin(3*t)];
  }
  for(let i=0;i<steps;i++) {
    const t=i*tau/steps,p=path(t),d=unit(sub(path(t+.001),p));
    const a=unit(cross(d,[0,0,1])),b=cross(a,d);
    for(let j=0;j<sides;j++) {
      const u=j*tau/sides;
      v.push(p.map((x,k)=>x+.34*(Math.sin(u)*a[k]+Math.cos(u)*b[k])));
      const next=(i+1)%steps*sides,j1=(j+1)%sides;
      f.push([i*sides+j,i*sides+j1,next+j1],[next+j1,next+j,i*sides+j]);
    }
  }
  return normalize(v,f);
}
export function draw(canvas,mesh,yaw,pitch){
  const ctx=canvas.getContext('2d'),{width:w,height:h}=canvas;
  ctx.clearRect(0,0,w,h);
  const s=Math.sin(yaw),c=Math.cos(yaw),l=Math.sin(pitch),m=Math.cos(pitch);
  const points=mesh.v.map(([x,y,z])=>{
    const a=c*x+s*z,b=c*z-s*x;
    return [a,m*y-l*b,m*b+l*y];
  });
  const faces=mesh.f.map(([a,b,c])=>[a,b,c,points[a][2]+points[b][2]+points[c][2]]).sort((a,b)=>a[3]-b[3]);
  const pos=points.map(([x,y,z])=>{
    const ratio=.42*Math.min(w,h)/(1-z*.15);
    return [w/2+x*ratio,h/2-y*ratio];
  });
  ctx.lineWidth=.85;
  for(const [a,b,c,z] of faces){
    const [x,y,n]=unit(cross(sub(points[b],points[a]),sub(points[c],points[a])));
    const tone=Math.max(0,(-x*.35+y*.65+n*.68)*Math.sign(n));
    const hue=211+48*points[b][0]-14*points[b][1];
    const light=31+tone*35+Math.pow(tone,12)*19+z*2.3;
    ctx.fillStyle='hsl('+hue+' 85% '+light+'%)';
    ctx.strokeStyle='hsl('+hue+' 94% '+(light+6)+'%)';
    ctx.beginPath();ctx.moveTo(...pos[a]);ctx.lineTo(...pos[b]);ctx.lineTo(...pos[c]);ctx.closePath();
    ctx.fill();ctx.stroke();
  }
}
