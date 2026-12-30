import type {PeakFrame} from './peak'
import {smooth,ramp} from './sequence'

type Paint=CanvasRenderingContext2D
const turn=Math.PI*2
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const style=(css:CSSStyleDeclaration,key:string)=>css.getPropertyValue('--rw-'+key).trim()
export function metal(css:CSSStyleDeclaration){
  return {sapphire:style(css,'blue'),sale:style(css,'sale'),pearl:style(css,'pearl'),bright:style(css,'ribbon'),bronze:style(css,'brass'),
    ice:style(css,'ice'),blue:style(css,'snow'),night:style(css,'night'),gold:style(css,'gold')}
}

// Polar coordinates on the shelf. Above the lip the plane recedes in depth.
// Below it the same material bends toward the viewer, then hangs vertically.
function watch(c:Paint,x:number,y:number,r:number,fold:number,angle:number,lift:number,phase:number,m:ReturnType<typeof metal>,peak?:PeakFrame){
  c.save()
  c.translate(x,y)
  c.scale(r,r)
  function point(a:number,d:number):[number,number]{
    const u=Math.sin(a)*d,v=-Math.cos(a)*d
    const drop=Math.max(0,v+.12)
    const drape=fold*drop
    const xx=u+fold*(.13*v*v-.06*v)+drape*(.06-.29*u)
    const yy=.38*v+drape*(.88+.12*Math.sin(phase+u*4))+.06*fold*Math.sin(4*u+phase)
    return [mix(xx,u,lift),mix(yy,v,lift)]
  }
  const gradient=c.createLinearGradient(-.28,-.55,.24,1.28)
  const brass=c.createLinearGradient(-1,-.1,1,.5)
  ;[m.bronze,m.bright,m.bronze,m.gold,m.pearl,m.bronze].forEach((color,i)=>brass.addColorStop(i/5,color))
  const edge=.22+fold*.1
  gradient.addColorStop(0,m.bright)
  gradient.addColorStop(edge-.055,m.pearl)
  gradient.addColorStop(edge,m.gold)
  gradient.addColorStop(edge+.12,m.ice)
  gradient.addColorStop(.85,m.blue)
  gradient.addColorStop(1,m.bronze)
  const ring=(d:number)=>{
    c.beginPath()
    for(let i=0;i<=96;i++)c.lineTo(...point(turn*i/96,d))
    c.closePath()
  }
  ring(1)
  c.save()
  c.translate(0,.056)
  c.fillStyle=m.night
  c.globalAlpha*=.45
  ring(1)
  c.fill()
  c.restore()
  ring(1)
  c.fillStyle=gradient;c.fill()
  c.strokeStyle=brass;c.lineWidth=.067;c.stroke()
  c.strokeStyle=m.bronze;c.lineWidth=.012;ring(.938);c.stroke()
  if(peak){
    // The same face changes material as it lifts from the display.
    c.save()
    c.globalAlpha*=lift
    const face=c.createRadialGradient(-.25,-.48,.02,0,0,1)
    face.addColorStop(0,m.sapphire)
    face.addColorStop(.86,m.night)
    face.addColorStop(1,m.sapphire)
    c.fillStyle=face;ring(.967);c.fill()
    c.lineWidth=.012;c.strokeStyle=m.sale;c.stroke()
    c.restore()
    c.save()
    c.globalAlpha*=lift
    c.lineWidth=.03+.027*peak.pulse
    c.strokeStyle=m.ice
    c.shadowBlur=10+22*peak.flash
    c.shadowColor=m.sale
    c.beginPath()
    c.arc(0,0,.997,-Math.PI/2,turn*peak.fraction-Math.PI/2)
    c.stroke()
    if(peak.flash){
      c.globalAlpha*=peak.flash
      c.lineWidth=.048;ring(1.036);c.stroke()
    }
    c.restore()
  }
  c.fillStyle=c.strokeStyle=peak&&lift>.45?m.ice:m.night
  c.textAlign='center';c.textBaseline='middle'
  c.font='600 0.19px Georgia,serif'
  for(let i=0;i<60;i++){
    const a=turn*i/60
    c.beginPath()
    c.moveTo(...point(a,.91));c.lineTo(...point(a,i%5?.86:.78))
    c.lineWidth=i%5?.009:.024
    c.stroke()
    if(i%15===0){
      const [px,py]=point(a,.64)
      const [lx,ly]=point(a-.08,.64),[rx,ry]=point(a+.08,.64)
      c.save();c.translate(px,py)
      c.rotate(Math.atan2(ry-ly,rx-lx)-a)
      c.scale(1,mix(.47+.48*fold,1,lift))
      c.fillText(String(i/5||12),0,0)
      c.restore()
    }
  }
  c.lineCap='round'
  const hour=peak?mix(-.93+angle*.06,turn*((peak.hour%12)/12-2),peak.rewind)+turn*peak.fraction/12:-.93+angle*.06
  const minute=peak?mix(.88+angle,-turn*3,peak.rewind)+turn*peak.fraction:.88+angle
  for(const [a,d,w] of [[hour,.48,.05],[minute,.73,.026]]){
    if(peak&&lift>.45)c.strokeStyle=d===.48?m.sale:m.pearl
    c.beginPath()
    for(let i=-2;i<=16;i++)c.lineTo(...point(a,d*i/16))
    c.lineWidth=w;c.stroke()
  }
  c.beginPath();c.arc(...point(0,0),.045,0,turn);c.fillStyle=m.bronze;c.fill()
  c.restore()
}

export function drawWatches(canvas:HTMLCanvasElement,ms:number,palette:ReturnType<typeof metal>,peak?:PeakFrame){
  const c=canvas.getContext('2d')!
  const {clientWidth:w,clientHeight:h}=canvas
  const scale=Math.min(2,window.devicePixelRatio)
  if(canvas.width!==Math.round(w*scale)||canvas.height!==Math.round(h*scale)){
    canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale)
  }
  c.setTransform(scale,0,0,scale,0,0)
  c.clearRect(0,0,w,h)
  const reveal=peak?0:ms
  const lift=peak?smooth(ramp(ms,30,1110)):0
  const tall=w<h
  for(let i=0;i<3;i++){
    const front=i===2
    const x=w*[.17,.83,.5][i]
    const y=h*(front?.71:i===0?.495:.45)
    const radius=Math.min(w*(front?.185:.125),h*(front?.165:.123))
    const fade=peak?front?1:1-smooth(ramp(ms,50,600)):smooth(ramp(reveal,1560+i*255,770))
    if(!fade)continue
    c.globalAlpha=fade
    const bend=peak?1:smooth(ramp(ms,2110+i*260,1740))
    const spin=turn*2*smooth(ramp(reveal,4360,1760))
    const finish=peak?.settle??0
    const cy=mix(y,h*mix(.5,tall?.292:.235,finish),front?lift:0)
    const r=mix(radius,mix(Math.min(w*.303,h*.258),Math.min(w*.216,h*.203),finish),front?lift:0)
    if(peak&&front){
      canvas.dataset.center=String(cy)
      canvas.dataset.radius=String(r)
    }
    watch(c,x,cy,r,bend,peak?turn*2:spin,front?lift:0,i*1.7+(tall?.2:0),palette,front?peak:undefined)
  }
  c.globalAlpha=1
}
