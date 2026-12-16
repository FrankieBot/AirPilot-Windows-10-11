import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MAX_AGE,reasons,pointFor,aim,scenes,rehearse} from '../ui/target.mjs';

const fixture=JSON.parse(readFileSync(new URL('./targets.json',import.meta.url),'utf8'));
const shot={share:7,surface:'monitor',width:1920,height:1080,at:1000};
const seen={share:7,surface:'monitor',width:1920,height:1080};
const point={x:25,y:50,width:840,height:410,age:0};
const refusal=fn=>{try{fn()}catch(e){return e}assert.fail('Se esperaba una negativa.')};

test('los mensajes y el plazo coinciden con el lado de Windows',()=>{
  assert.equal(MAX_AGE,fixture.max_age);
  assert.deepEqual(reasons,{...fixture.native,...fixture.app});
});
test('el simulador decide igual que Python en cada escritorio ficticio',()=>{
  for(const c of fixture.cases){
    const run=()=>aim(c.monitors,c.cursor,c.point,c.armed??null);
    if(c.refuse){
      const e=refusal(run);
      assert.equal(e.code,c.refuse,c.name);assert.equal(e.manual,true,c.name);assert.equal(e.message,fixture.native[c.refuse],c.name);
    }else assert.deepEqual(run(),{bounds:c.bounds,at:c.at},c.name);
  }
});
test('un monitor completo, vigente y sin cambios produce el contrato exacto',()=>{
  assert.deepEqual(pointFor(shot,seen,25,50,8500),{point:{x:25,y:50,width:1920,height:1080,age:7500}});
  assert.deepEqual(pointFor(shot,seen,0,100,1000+MAX_AGE).point,{x:0,y:100,width:1920,height:1080,age:MAX_AGE});
});
test('la fuente terminada o sustituida invalida el punto',()=>{
  assert.deepEqual(pointFor(shot,null,25,50,2000),{reason:'source'});
  assert.deepEqual(pointFor(null,seen,25,50,2000),{reason:'source'});
  assert.deepEqual(pointFor(shot,{...seen,share:8},25,50,2000),{reason:'source'});
  assert.deepEqual(pointFor(shot,{...seen,surface:'window'},25,50,2000),{reason:'source'});
});
test('una ventana, una pestaña o un origen desconocido se marcan a mano',()=>{
  for(const surface of ['window','browser',undefined,'screen'])
    assert.deepEqual(pointFor({...shot,surface},{...seen,surface},25,50,2000),{reason:'window'});
});
test('un cambio de geometría invalida el punto',()=>{
  assert.deepEqual(pointFor(shot,{...seen,width:2560,height:1440},25,50,2000),{reason:'geometry'});
  assert.deepEqual(pointFor(shot,{...seen,height:1200},25,50,2000),{reason:'geometry'});
  for(const width of [0,NaN,undefined,1920.5])
    assert.deepEqual(pointFor({...shot,width},{...seen,width},25,50,2000),{reason:'geometry'});
});
test('una captura vieja o con reloj incoherente no se proyecta',()=>{
  assert.deepEqual(pointFor(shot,seen,25,50,1001+MAX_AGE),{reason:'stale'});
  assert.deepEqual(pointFor(shot,seen,25,50,999),{reason:'stale'});
  assert.deepEqual(pointFor({...shot,at:NaN},seen,25,50,2000),{reason:'stale'});
});
test('ensayo con un solo monitor a 100 %, 125 % y 150 % en 0 %, 50 % y 100 %',()=>{
  const sizes={solo:[840,410],solo125:[1050,513],solo150:[1260,615]};
  for(const [scene,[w,h]] of Object.entries(sizes)){
    for(const [x,y,at] of [[0,0,[0,0]],[50,50,[Math.round((w-1)/2),Math.round((h-1)/2)]],[100,100,[w-1,h-1]]]){
      const result=rehearse(scene,{...point,x,y});
      assert.deepEqual(result.bounds,[0,0,w,h],scene);
      assert.ok(Math.abs(result.at[0]-at[0])<=1&&Math.abs(result.at[1]-at[1])<=1,scene+' '+x);
    }
    assert.deepEqual(rehearse(scene,{...point,x:100,y:100}).at,[w-1,h-1]);
  }
});
test('ensayo con Monitor A y Monitor B iguales nunca recibe una marca automática',()=>{
  for(const scene of ['a','b']){
    const e=refusal(()=>rehearse(scene,point));
    assert.equal(e.code,'twins');assert.equal(e.manual,true);
  }
});
test('ensayo de F8 ocupado falla sin ofrecer una marca',()=>{
  const e=refusal(()=>rehearse('busy',point));
  assert.equal(e.manual,undefined);assert.match(e.message,/F8 está ocupado/);
});
test('ensayo con una captura vencida se niega también en el escritorio ficticio',()=>{
  assert.equal(refusal(()=>rehearse('solo',{...point,age:MAX_AGE+1})).code,'stale');
});
test('la lista de ensayos nombra Monitor A, Monitor B y la ventana movida',()=>{
  const names=Object.fromEntries(scenes);
  assert.match(names.a,/Monitor A/);assert.match(names.b,/Monitor B/);assert.match(names.moved,/Ventana movida/);
  assert.throws(()=>rehearse('otro',point));
});
