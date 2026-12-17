import test from 'node:test';
import assert from 'node:assert/strict';
import {parse,fitBox} from '../ui/logic.mjs';
import {obj,glb,knot} from '../ui/mesh.mjs';
import {Hands,describe} from '../ui/gesture.mjs';

test('órdenes en español, acentos y texto exacto',()=>{
  assert.equal(parse('  ABRE   LA calculadora.').kind,'calculator');
  assert.equal(parse('señala Elegir idioma').value,'Elegir idioma');
  assert.deepEqual(parse('Escribe José & Ana'),{kind:'write',value:'José & Ana'});
  assert.equal(parse('Detente.').kind,'stop');
});
test('nunca ejecuta una instrucción incrustada, ambigua o concatenada',()=>{
  for(const cmd of ['abre cmd','abre paint y borra','constructor','__proto__','haz clic y escribe','por favor ejecuta esto'])
    assert.equal(parse(cmd).kind,'ask');
  assert.equal(parse('nota abre calculadora').kind,'note');
});
test('«pantalla N» indica cuál pantalla se comparte',()=>{
  for(const [text,value] of [['pantalla 3','3'],['La pantalla 3.','3'],['es la pantalla 4','4'],['Compartí la pantalla 1','1'],
    ['comparto el monitor 2','2'],['Monitor 2','2'],['pantalla tres','3'],['pantalla número 2','2'],['pantalla 16','16'],
    ['pantalla principal','main'],['es el monitor principal','main']])
    assert.deepEqual(parse(text),{kind:'pick',value},text);
  for(const text of ['pantalla 0','pantalla 17','pantalla 03','pantalla -1','pantalla 3 y borra todo','pantalla 3; abre paint','abre la pantalla 3'])
    assert.equal(parse(text).kind,'ask',text);
  assert.equal(parse('comparte pantalla').kind,'screen');
  assert.equal(parse('escribe en pantalla 3').kind,'mark');
});
test('límites en escala y perspectiva',()=>{
  const c=fitBox({x:-90,y:1e6,z:4,rx:95,ry:360},800,600);
  assert.deepEqual(c,{x:20,y:575,z:2.6,rx:65,ry:78});
});
test('OBJ triangula caras con índices negativos e ignora materiales',()=>{
  assert.equal(obj('mtllib ignore\nv 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nf -4 -3 -2 -1').f.length,2);
  assert.throws(()=>obj('v 0 0 0\nf 1 2 3'));
  assert.throws(()=>obj('v NaN 0 0\nv 0 0 0\nv 1 1 0\nf 1 2 3'));
});
test('GLB mínimo y rechazo de referencias dañadas',()=>{
  const json=JSON.stringify({meshes:[{primitives:[{attributes:{POSITION:0}}]}],accessors:[
    {bufferView:0,componentType:5126,count:3,type:'VEC3'}],bufferViews:[{buffer:0,byteLength:36}]});
  const n=Math.ceil(json.length/4)*4,b=new ArrayBuffer(n+64),v=new DataView(b);
  [0x46546c67,2,b.byteLength,n,0x4e4f534a].forEach((x,i)=>v.setUint32(i*4,x,true));
  new Uint8Array(b,20,n).set(new TextEncoder().encode(json.padEnd(n,' ')));
  v.setUint32(20+n,36,true);v.setUint32(24+n,0x004e4942,true);
  new Float32Array(b,n+28,9).set([0,0,0,1,0,0,0,1,0]);
  assert.deepEqual(glb(b).f,[[0,1,2]]);
  v.setUint32(20+n,4,true);assert.throws(()=>glb(b));
});
test('escultura 3D sin archivos externos',()=>assert.equal(knot().f.length,3696));
function rig(){
  const c={x:50,y:50,rx:0,ry:0,z:1,spin:0,tilt:0};
  const b={hidden:false,resetCount:0,hit:()=>c,current:()=>c,choose:()=>{},paint:()=>{},
           reset(){this.resetCount++},hide(){this.hidden=true}};
  return {c,b,h:new Hands(b)};
}
function point(x,y,more={}){return {x,y,size:50,gap:.1,angle:0,palm:{x,y},...more}}
test('pinza mueve y perder seguimiento suelta sin lanzar',()=>{
  const {c,b,h}=rig();h.update([point(50,50)],10);h.update([point(125,70)],70);
  assert.ok(c.x>50);h.update([],130);assert.equal(h.held,null);assert.ok(!b.hidden);
});
test('inmovilidad seguida de rotación de muñeca',()=>{
  const {c,h}=rig();for(let t=0;t<=1000;t+=100)h.update([point(50,50)],t);
  h.update([point(52,65,{angle:.4})],1100);assert.ok(c.ry>10&&c.rx<0);
});
test('rotación de una malla modifica el objeto y no la perspectiva de la tarjeta',()=>{
  const {c,h}=rig();c.mesh=true;for(let t=0;t<=1000;t+=100)h.update([point(50,50)],t);
  h.update([point(52,60,{angle:.5})],1100);assert.ok(c.spin>0&&c.ry===0);
});
test('dos manos cambian la escala',()=>{
  const {c,h}=rig();h.update([point(0,0),point(100,0)],1);h.update([point(0,0),point(200,0)],101);
  assert.equal(c.z,2);assert.equal(c.x,100);
});
test('juntar palmas exige separación previa y tiempo acotado',()=>{
  const {b,h}=rig();const palm=x=>point(x,100,{open:true,gap:1});
  h.update([palm(50),palm(100)],1);assert.equal(b.resetCount,0);
  h.update([palm(50),palm(300)],100);h.update([palm(80),palm(120)],300);assert.equal(b.resetCount,1);
  h.update([palm(80),palm(120)],400);assert.equal(b.resetCount,1);
});
test('atracción con puntería y puño',()=>{
  const {c,h}=rig();
  for(let t=0;t<600;t+=100)h.update([point(50,50,{aim:true,gap:1})],t);
  h.update([point(200,90,{fist:true})],620);assert.equal(c.x,200);assert.equal(c.y,90);
});
test('lanzamiento rápido oculta y soltar lentamente conserva',()=>{
  for(const [dx,hidden] of [[150,true],[2,false]]){
    const {b,h}=rig();h.update([point(50,50)],1);h.update([point(50+dx,50)],51);
    h.update([point(50+dx,50,{gap:.8})],85);assert.equal(b.hidden,hidden);
  }
});
test('21 puntos de la cámara se reflejan al tablero',()=>{
  const p=Array.from({length:21},()=>({x:.25,y:.3}));
  const a=describe(p,800,400);assert.equal(a.x,600);assert.equal(a.y,120);assert.equal(a.fist,true);
});
