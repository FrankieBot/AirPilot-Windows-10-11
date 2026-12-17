import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MAX_AGE,POINTER,reasons,pointFor,aim,order,number,keep,choose,declare,desktop,scenes,rehearse} from '../ui/target.mjs';

const fixture=JSON.parse(readFileSync(new URL('./targets.json',import.meta.url),'utf8'));
const shot={share:7,surface:'monitor',width:1920,height:1080,at:1000};
const seen={share:7,surface:'monitor',width:1920,height:1080};
const point={x:25,y:50,width:840,height:410,age:0};
const refusal=fn=>{try{fn()}catch(e){return e}assert.fail('Se esperaba una negativa.')};
const twins=[[-1920,0,0,1080,96],[0,0,1920,1080,96]],third=[1920,0,4480,1440,96];
const full={x:25,y:50,width:1920,height:1080,age:0};

test('los mensajes y el plazo coinciden con el lado de Windows',()=>{
  assert.equal(MAX_AGE,fixture.max_age);
  assert.deepEqual(reasons,{...fixture.native,...fixture.app});
});
test('el simulador decide igual que Python en cada escritorio ficticio',()=>{
  for(const c of fixture.cases){
    const run=()=>aim(c.monitors,c.cursor,c.point,c.armed??null,c.claim??null);
    if(c.refuse){
      const e=refusal(run);
      assert.equal(e.code,c.refuse,c.name);assert.equal(e.manual,true,c.name);assert.equal(e.message,fixture.native[c.refuse],c.name);
    }else{
      assert.deepEqual(run(),{bounds:c.bounds,at:c.at},c.name);
      if(c.number)assert.equal(number(c.monitors,c.bounds),c.number,c.name);
    }
  }
});
test('las pantallas se numeran en orden de lectura igual que en Python',()=>{
  for(const c of fixture.orders){
    assert.deepEqual(order(c.monitors),c.order,c.name);
    c.order.forEach((m,i)=>assert.equal(number(c.monitors,m.slice(0,4)),i+1,c.name));
  }
  assert.equal(number(twins,[5,5,10,10]),0);
});
test('una declaración mal formada no llega a decidir nada',()=>{
  for(const bad of [0,1,'3','POINTER',true,[],{},{number:1},{layout:twins},{number:0,layout:twins},{number:3,layout:twins},
    {number:1.5,layout:twins},{number:'1',layout:twins},{number:1,layout:[]},{number:1,layout:'monitores'}]){
    const e=refusal(()=>aim(twins,[5,5],full,null,bad));
    assert.equal(e.manual,undefined,JSON.stringify(bad));assert.equal(e.message,'Pantalla no válida.');
  }
});
test('la pantalla indicada vale solo mientras siga la misma pantalla compartida',()=>{
  const said=declare(twins,'2',seen);
  assert.deepEqual(said,{share:7,width:1920,height:1080,number:2,layout:twins});
  assert.notEqual(said.layout,twins);
  assert.equal(keep(said,seen),said);
  for(const now of [{...seen,share:8},{...seen,width:2560,height:1440},{...seen,height:1200},{...seen,surface:'window'},null])
    assert.equal(keep(said,now),null);
  assert.equal(keep(null,seen),null);
});
test('«pantalla N» y «pantalla principal» se resuelven contra la disposición',()=>{
  assert.equal(declare(twins,'1',seen).number,1);
  assert.equal(declare(twins,'main',seen).number,2);
  assert.equal(declare([twins[1],twins[0]],'main',seen).number,2);
  for(const bad of ['0','3','1.5','x','',undefined])
    assert.equal(refusal(()=>declare(twins,bad,seen)).message,'Hay 2 pantallas. Indica un número del 1 al 2.');
  assert.match(refusal(()=>declare([twins[1]],'1',seen)).message,/Solo hay una pantalla/);
  for(const now of [null,{...seen,surface:'window'},{...seen,surface:'browser'}]){
    const e=refusal(()=>declare(twins,'1',now));
    assert.match(e.message,/Comparte primero una pantalla completa/);assert.equal(e.manual,undefined);
  }
  const e=refusal(()=>declare([...twins,third],'3',seen));
  assert.equal(e.code,'claim');assert.equal(e.message,fixture.native.claim);
});
test('con una sola pantalla que coincide no hace falta indicar nada',()=>{
  assert.equal(choose([twins[1]],full,null),null);
  assert.equal(choose([twins[1],third],full,null),null);
  assert.equal(choose([third],full,null),null);
  assert.equal(choose([twins[1]],full,declare(twins,'1',seen)),null);
});
test('entre pantallas iguales se usa la indicada y si no se pide señalarla',()=>{
  assert.equal(choose(twins,full,null),POINTER);
  const said=declare(twins,'1',seen);
  assert.deepEqual(choose(twins,full,said),{number:1,layout:twins});
  assert.deepEqual(choose([twins[1],twins[0]],full,said),{number:1,layout:twins});
  assert.equal(choose([...twins,[1920,0,3840,1080,96]],full,said),POINTER);
  assert.equal(choose(twins,{...full,width:2560,height:1440},said),null);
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
test('ensayo con pantallas iguales dibuja en la que se señala o se indica',()=>{
  const a=rehearse('a',point,POINTER),b=rehearse('b',point,POINTER);
  assert.deepEqual(a.bounds,[-840,0,0,410]);assert.deepEqual(b.bounds,[0,0,840,410]);
  assert.deepEqual(a.at,b.at);
  const desk=desktop('a',point).monitors;
  assert.deepEqual(a.screen,{number:1,layout:desk});assert.deepEqual(b.screen,{number:2,layout:desk});
  assert.deepEqual(rehearse('a',point,a.screen),a);
  assert.equal(refusal(()=>rehearse('a',point,b.screen)).code,'aim');
  assert.equal(rehearse('solo',point).screen,undefined);
});
test('ensayo con cuatro pantallas iguales y F8 en la 3',()=>{
  const {monitors,cursor}=desktop('quad',point);
  assert.equal(monitors.length,4);assert.deepEqual(cursor,[9,419]);
  assert.equal(choose(monitors,point,null),POINTER);
  assert.equal(refusal(()=>rehearse('quad',point)).code,'twins');
  const spot=rehearse('quad',point,POINTER);
  assert.deepEqual(spot.bounds,[0,410,840,820]);assert.deepEqual(spot.screen,{number:3,layout:monitors});
  assert.deepEqual(rehearse('quad',point,spot.screen),spot);
  assert.equal(refusal(()=>rehearse('quad',point,{number:1,layout:monitors})).code,'aim');
  assert.equal(declare(monitors,'main',{share:1,surface:'monitor',width:840,height:410}).number,1);
  assert.match(Object.fromEntries(scenes).quad,/Cuatro pantallas iguales/);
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
