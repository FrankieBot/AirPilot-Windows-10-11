import test from 'node:test';
import assert from 'node:assert/strict';
import {Sequence,examples,lines,transform} from '../ui/tasks.mjs';
import {InkPad} from '../ui/layer.mjs';
import {parse} from '../ui/logic.mjs';

test('distingue escribir en pantalla de insertar texto en Windows',()=>{
  assert.deepEqual(parse('Escribe en pantalla Revisar esto'),{kind:'mark',value:'Revisar esto'});
  assert.equal(parse('Escribe Buenos días').kind,'write');
  assert.equal(parse('dibuja una flecha').kind,'arrow');
  assert.equal(parse('anotar pantalla').kind,'layer');
  assert.equal(parse('escribe en pantalla').kind,'layer');
});
test('indicar la pantalla no se admite dentro de una secuencia',()=>{
  assert.throws(()=>lines('pantalla 3; nota Revisar'),/Revisa el paso 1/);
  assert.throws(()=>lines('nota Revisar; pantalla principal'),/Revisa el paso 2/);
});
test('la capa queda inactiva hasta armar un trazo',()=>{
  const layer=new InkPad();layer.start(10,10);layer.end(70,60);
  assert.equal(layer.history.length,0);
});
test('libera el puntero después de cada herramienta',()=>{
  const layer=new InkPad();
  for(const tool of ['mark','arrow','box','draw']){
    layer.arm(tool,'prueba');layer.start(20,20);layer.move(33,44);layer.end(80,90);
    assert.equal(layer.tool,null);assert.equal(layer.history.at(-1).tool,tool);
  }
  assert.equal(layer.history.length,4);layer.undo();assert.equal(layer.history.length,3);
  layer.clear();assert.equal(layer.history.length,0);
});
test('las marcas de texto no se interpretan como órdenes',()=>{
  const layer=new InkPad();layer.arm('mark','<script>texto</script>');
  layer.start(45,30);layer.end(60,90);
  assert.equal(layer.history[0].text,'<script>texto</script>');
  assert.deepEqual(layer.history[0].points,[[45,30]]);
  assert.throws(()=>layer.arm('mark',''));assert.throws(()=>layer.arm('click'));
});
test('cancelar no elimina las marcas anteriores',()=>{
  const layer=new InkPad();
  layer.arm('mark','Original');layer.start(9,4);layer.end(9,4);
  layer.arm('arrow');layer.start(1,3);layer.move(50,180);layer.cancel();layer.end(50,90);
  assert.equal(layer.history.length,1);assert.equal(layer.history[0].text,'Original');
});
test('restringe trazos y límites de historial',()=>{
  const layer=new InkPad();
  for(let i=0;i<110;i++){
    layer.arm('draw');layer.start(0,0);layer.end(i,100);
  }
  assert.equal(layer.history.length,96);
  layer.arm('box');layer.start(5,4);layer.end(6,5);
  assert.equal(layer.history.at(-1).tool,'draw');
});
test('extrae dos pasos de una orden hablada',()=>{
  assert.deepEqual(lines('Abre el Bloc de notas y escribe José y Ana').map(p=>p.kind),['notepad','write']);
  assert.deepEqual(lines('nota cotizar y luego ordena').map(p=>p.kind),['note','reset']);
  for(const text of Object.values(examples))assert.ok(lines(text).length>=2);
});
test('rechaza lotes incompletos y acciones no permitidas antes del primer paso',()=>{
  for(const text of ['nota algo; haz clic','nota algo; abre powershell','abre cámara','comparte pantalla',
    'nota x;'.repeat(9),'pregunta cuánto es','escribe '+'A'.repeat(501),''])assert.throws(()=>lines(text));
});
test('las transformaciones usan la malla real y acotan el zoom',()=>{
  const mesh={mesh:true,spin:0,z:1};for(const s of lines(examples.orbit))transform(mesh,s.kind);
  assert.equal(mesh.spin,0);assert.equal(mesh.z,1);
  for(let i=0;i<40;i++)transform(mesh,'zoom');
  assert.equal(mesh.z,2.6);assert.throws(()=>transform(null,'spin'));
});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('pausa, cambia lo pendiente y conserva pasos completados',async()=>{
  const done=[];
  const q=new Sequence(async item=>{done.push(item.value);return 'ok'},()=>{},5000);
  q.load('nota primero; nota segundo');assert.equal(done.length,0);
  q.start();await tick();q.pause();assert.equal(q.at,1);
  q.load('nota corregido',true);q.start();await tick();
  assert.deepEqual(done,['primero','corregido']);assert.equal(q.state,'done');
});
test('si el usuario no confirma, se pausa y se puede omitir',async()=>{
  const q=new Sequence(async()=>null,()=>{});
  q.load(examples.pad);q.start();await tick();assert.equal(q.state,'paused');assert.equal(q.at,0);
  q.skip();assert.equal(q.at,1);assert.equal(q.entries[0].result,'Omitido');
});
test('detener invalida respuestas tardías y no ejecuta el siguiente paso',async()=>{
  let resolve,count=0;
  const q=new Sequence(()=>{count++;return new Promise(r=>resolve=r)},()=>{},0);
  q.load('nota A; nota B');q.start();q.start();q.cancel();resolve('ok');await tick();
  assert.equal(q.state,'cancelled');assert.equal(q.at,0);assert.equal(count,1);
});
test('no permite reemplazar un paso que sigue pendiente de confirmación',async()=>{
  let resolve;
  const q=new Sequence(()=>new Promise(r=>resolve=r),()=>{});
  q.load(examples.pad);q.start();q.pause();assert.throws(()=>q.load('nota nueva',true));
  resolve('ok');await tick();assert.equal(q.at,1);assert.equal(q.state,'paused');
});
test('un error no dispara reintentos de una operación externa',async()=>{
  let calls=0;const q=new Sequence(async()=>{calls++;throw new Error('destino perdido')},()=>{});
  q.load(examples.pad);q.start();await tick();assert.equal(q.state,'paused');assert.equal(q.error,'destino perdido');assert.equal(calls,1);
});
