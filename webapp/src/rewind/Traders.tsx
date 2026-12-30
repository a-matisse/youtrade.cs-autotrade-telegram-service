import {useLayoutEffect,useRef} from 'react'
import {skins} from './fixtures'
import {type TradersResult,saving} from './common'
import {money,number} from './model'
import {unit} from './daily'
import {useTimeline} from './motion'
import {ramp,smooth} from './sequence'
import './traders.css'

const countAt=6950,peak=10150
const collection=Object.values(skins)
const ease=(ms:number,at:number,length:number)=>smooth(ramp(ms,at,length))

// One offscreen paint per layer. The tiles illustrate activity, never a sale or an owner.
function mosaic(canvas:HTMLCanvasElement){
  const ctx=canvas.getContext('2d')!
  const {width,height}=canvas
  const size=64
  const ready=collection.map(async skin=>{
    const img=new Image()
    img.src=skin.url
    await img.decode()
    return {img,skin}
  })
  let disposed=false
  const tint=getComputedStyle(canvas).getPropertyValue('--rw-wire')
  void Promise.allSettled(ready).then(all=>{
    const art=all.flatMap(r=>r.status==='fulfilled'?[r.value]:[])
    if(disposed||!art.length)return
    let seed=2027
    const random=()=>((seed=seed*16807%2147483647)/2147483647)
    ctx.strokeStyle=tint
    for(let y=0;y<height;y+=size)for(let x=0;x<width;x+=size){
      const {img,skin}=art[Math.floor(random()*art.length)]
      const [w,h]=skin.box!
      const [,,sx,sy]=skin.image!
      const scale=(.67+random()*.22)*size/w
      ctx.strokeRect(x+.5,y+.5,size,size)
      ctx.save()
      ctx.translate(x+size/2,y+size/2)
      ctx.rotate((random()-.5)*1.15)
      ctx.drawImage(img,sx,sy,w,h,-w*scale/2,-h*scale/2,w*scale,h*scale)
      ctx.restore()
    }
    canvas.dataset.ready="true"
  })
  return ()=>{disposed=true}
}

export function Traders({data}:{data:TradersResult}){
  const host=useRef<HTMLDivElement>(null)
  const timeline=useTimeline()
  const amount=saving(data.resultUsd).rounded
  const narrow=matchMedia('(max-width: 640px)').matches
  const {matched}=data
  const caption=data.scope==='MATCHED'?'Результат по '+number(matched)+' '+unit(matched,'закрытой сделке','закрытым сделкам','закрытым сделкам'):
    'Один год. '+(matched>=2000?'Тысячи сделок.':'Разные сделки.')+' Один общий результат.'
  const label=amount===10000?'Больше $10 000':'+'+money(amount)
  useLayoutEffect(()=>{
    const el=host.current!
    const [tiles,foil]=Array.from(el.querySelectorAll('canvas'))
    const release=mosaic(tiles)
    const words=el.querySelectorAll<HTMLElement>('[data-word]')
    const final=el.querySelector<HTMLElement>('strong')!
    const caption=el.querySelector<HTMLElement>('p')!
    const glow=el.querySelector<HTMLElement>('i')!
    const counter=final.querySelector<HTMLElement>('.rw-rolling')!
    const places=Array.from(counter.children) as HTMLElement[]
    const digits=Array.from(counter.querySelectorAll<HTMLElement>('b'))
    const answer=final.querySelector<HTMLElement>('.rw-payout')!
    let last=-1,slow=0,particles=0,precision=0,painted=-Infinity
    const ctx=foil.getContext('2d')!
    const colors=['--rw-gold','--rw-buy','--rw-bulb','--rw-pearl','--rw-sale'].map(key=>getComputedStyle(el).getPropertyValue(key))
    const {width:w,height:h}=foil
    const cancel=timeline.subscribe(ms=>{
      if(last>=0&&ms-last>32)slow++
      const zoom=ease(ms,0,2850)
      if(last<2850){
        tiles.style.transform='scale('+(2.3-zoom*1.3)+')'
        tiles.style.opacity=String((.57-.23*zoom)*ease(ms,0,760))
      }
      if(last<6770)words.forEach((word,i)=>{
        const at=[950,2070,3230,4720][i]
        const enter=ease(ms,at,380),exit=ease(ms,at+(i===3?1690:740),360)
        word.style.opacity=String(enter*(1-exit))
        word.style.transform='translateY('+(1-enter-exit)*.4+'em)'
      })
      if(ms<countAt&&last>=0){last=ms;return}
      const show=ease(ms,countAt,540)
      const pulse=Math.sin(Math.PI*ramp(ms,peak-120,760))
      glow.style.opacity=String(.22*show+.75*pulse)
      final.style.transform='scale('+(1+.045*pulse)+')'
      final.style.opacity=String(show)
      caption.style.opacity=String(ease(ms,peak+130,700))
      if(ms<peak&&ms>=countAt){
        const numberText=String(Math.floor(amount*ease(ms,countAt,peak-countAt)))
        if(precision!==numberText.length){
          precision=numberText.length
          // Only change the visible group at a power of ten. The digit strips never reflow.
          const start=places.length-precision-Math.floor((precision-1)/3)
          places.forEach((place,i)=>{place.hidden=i<start})
        }
        const text=numberText.padStart(digits.length,' ')
        digits.forEach((digit,i)=>{
          const next='translateY(-'+(text[i]===' '?10:text[i])+'em)'
          if(digit.style.transform!==next)digit.style.transform=next
        })
      }
      if(last<peak&&ms>=peak)particles=slow>14?36:narrow?60:94
      if(last<peak){
        counter.style.display=ms>=peak?'none':'flex'
        answer.style.opacity=ms>=peak?'1':'0'
      }
      last=ms
      if(ms<peak)return
      const t=ramp(ms,peak,3550)
      if(ms<peak+780||!answer.style.backgroundPosition)answer.style.backgroundPosition=(100-100*ease(ms,peak,760))+'% center'
      // Once frames slip, budget the decorative layer independently of the counter.
      if(t<1&&slow>14&&ms-painted<39)return
      painted=ms
      ctx.clearRect(0,0,w,h)
      if(t>0&&t<1){
        ctx.globalAlpha=1-smooth(ramp(t,.35,.65))
        for(let i=0;i<particles;i++){
          const side=i%2?1:-1
          const x=w*(.5+side*(.49-((i*31%97)/165+.03)*(1-(1-t)**4)))
          const y=h*(.75-(.45+i*17%73/105)*(1-(1-t)**6)+1.02*t*t)
          ctx.save()
          ctx.translate(x,y)
          ctx.rotate(i+t*7)
          ctx.fillStyle=colors[i%5]
          ctx.fillRect(-4,-2,8,5*Math.sin(t*22+i))
          ctx.restore()
        }
      }
    },peak+3550)
    return ()=>{release();cancel()}
  },[timeline,narrow,amount,label])
  return <div ref={host} className="rw-traders">
    <canvas aria-hidden width={narrow?768:1280} height={narrow?1344:832}/>
    <i aria-hidden/>
    <canvas aria-hidden width={narrow?432:720} height={narrow?756:450}/>
    {['Покупали.','Торговались.','Продавали.','И всё это — ради одного.'].map((word,i)=>
      <b key={word} aria-hidden data-word={i}>{word}</b>)}
    <div>
      <strong aria-label={label} style={{fontSize:'min('+Math.min(16,122/label.length)+'cqw,20cqh)'}}>
        <span className="rw-rolling" aria-hidden>+${Array.from(number(amount)).map((ch,i)=>/\d/.test(ch)?
          <span key={i}><b/></span>:<span key={i}>{ch}</span>)}</span>
        <span className="rw-payout" aria-hidden>{label}</span>
      </strong>
      <p>{caption}</p>
    </div>
  </div>
}
