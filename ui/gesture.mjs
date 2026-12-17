/* A hand event stream controls only objects on the board. Units are pixels and ms. */
import {clamp,canFlick} from './logic.mjs';
import {tr} from './i18n.mjs';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
export function describe(points, width, height) {
  const p=points.map(v=>({x:(1-v.x)*width,y:v.y*height}));
  const size=Math.max(10,dist(p[5],p[17]),dist(p[0],p[9])*.8);
  const gap=dist(p[4],p[8])/size;
  const tips=[8,12,16,20];
  const spread=tips.filter(i=>dist(p[i],p[0])>dist(p[i-2],p[0])*1.13).length;
  const pos=mid(p[4],p[8]);
  return {...pos,size,gap,open:spread===4 && gap>.68,fist:spread===0,
    aim:spread>=1 && spread<=3 && gap>.68 && gap<1.8,
    angle:Math.atan2(p[5].x-p[17].x, p[5].y-p[17].y),
    palm:mid(p[9],p[0])};
}
const degrees=t=>Math.atan2(Math.sin(t),Math.cos(t))*180/Math.PI;
export class Hands {
  constructor(board) { this.board=board; this.cool=0; this.clear(); }
  clear() { this.held=null; this.zoom=null; this.last=null; this.aim=null; this.apart=0; this.velocity=0; }
  update(hands,t) {
    const b=this.board;
    if (!hands.length) { this.clear(); return tr('Muestra una mano'); }
    if(t<this.cool) return tr('Listo');
    if (this.last && t-this.last.t>300) this.clear();
    let [a,d]=hands;
    if(d && this.last && dist(d,this.last)<dist(a,this.last)) [d,a]=[a,d];
    const dt=this.last?Math.max(10,t-this.last.t):30;
    const dx=this.last?a.x-this.last.x:0, dy=this.last?a.y-this.last.y:0;
    this.last={...a,t};
    if (d && a.open && d.open) {
      const sep=dist(a.palm,d.palm)/Math.max(a.size,d.size);
      if(sep>3.2) this.apart=t;
      if(sep<1.6 && this.apart && t-this.apart<800) {
        b.reset();this.clear();this.cool=t+1250;return tr('Tablero reunido');
      }
    }
    if (d && a.gap<.49 && d.gap<.49 && !a.fist && !d.fist) {
      const middle=mid(a,d), len=Math.max(25,dist(a,d));
      if(!this.zoom){
        const card=this.held?.card||b.hit(middle)||b.hit(a)||b.current();
        if(card) { b.choose(card); this.zoom={card,len,initial:card.z}; }
      }
      this.held=null;
      if(this.zoom) {
        const {card,initial,len:base}=this.zoom;
        card.z=clamp(initial*len/base,.45,2.6);
        card.x=middle.x;card.y=middle.y;b.paint(card);
        return tr('Dos manos · escala');
      }
    }
    if(this.zoom) {this.clear();this.cool=t+130;return tr('Escala fijada');}
    if (this.held) {
      const h=this.held, c=h.card;
      if (a.gap>.57 || a.fist) {
        const flying=!h.rotation && canFlick(h.vx,h.vy) && t-h.moved<110;
        if(flying) b.hide(c);
        this.clear(); this.cool=t+160;
        return flying?tr('Tarjeta apartada'):tr('Suelta');
      }
      if(!h.rotation) {
        h.vx=.38*h.vx+.62*dx/dt; h.vy=.38*h.vy+.62*dy/dt;
        if(Math.hypot(dx,dy)>2) h.moved=t;
        c.x+=.68*(a.x+h.ox-c.x); c.y+=.68*(a.y+h.oy-c.y);
        if (dist(a,h.rest)>Math.max(17,a.size*.28)) {h.rest=a;h.since=t;}
        if(t-h.since>900) h.rotation={a,rx:c.rx,ry:c.ry,spin:c.spin,tilt:c.tilt};
      } else {
        const r=h.rotation, yaw=degrees(a.angle-r.a.angle), pitch=(r.a.y-a.y)*.38;
        if(c.mesh){c.spin=r.spin+yaw*.03;c.tilt=r.tilt+pitch*.02;}
        else {c.ry=clamp(r.ry+yaw*1.25,-75,75);c.rx=clamp(r.rx+pitch,-65,65);}
      }
      b.paint(c);
      return h.rotation?tr('Gira la muñeca'):tr('Pinza · mueve');
    }
    if(a.fist && this.aim && t-this.aim.time>440 && t-this.aim.last<450) {
      const c=this.aim.card;
      c.x=a.palm.x;c.y=a.palm.y; b.choose(c);b.paint(c);
      this.clear();this.cool=t+650;return tr('Tarjeta atraída');
    }
    if(a.aim) {
      const c=b.hit(a);
      if(c && c!==this.aim?.card) this.aim={card:c,time:t,last:t};
      if(c) {this.aim.last=t;return t-this.aim.time>440?tr('Cierra el puño'):tr('Apunta para atraer');}
    }
    if(this.aim && t-this.aim.last>450) this.aim=null;
    if(a.gap<.34 && !a.fist) {
      const c=b.hit(a);
      if(c){
        this.held={card:c,ox:c.x-a.x,oy:c.y-a.y,rest:a,since:t,moved:t,vx:0,vy:0};
        b.choose(c);this.aim=null;
        return tr('Pinza · mueve');
      }
    }
    return tr('Junta índice y pulgar');
  }
}
export async function makeTracker() {
  const {FilesetResolver,HandLandmarker}=await import('/hands/vision_bundle.mjs');
  const files=await FilesetResolver.forVisionTasks('/hands/wasm');
  return HandLandmarker.createFromOptions(files,{
    baseOptions:{modelAssetPath:'/hands/hand_landmarker.task',delegate:'CPU'},
    runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.57,minTrackingConfidence:.55
  });
}
