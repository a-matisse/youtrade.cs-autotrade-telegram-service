import {memo,useId,useRef,useEffect,useCallback} from 'react'
import mark from '../assets/brand/youtrade-mark-transparent.png'
import {useReduced} from './motion'
import './ornaments.css'

export function Nutcracker({active,reaction}:{active:boolean;reaction:number}){
  const reduced=useReduced()
  const jaw=useRef<SVGGElement>(null)
  const button=useRef<HTMLButtonElement>(null)
  const turn=useRef(0)
  const play=useCallback((mode:number)=>{
    const el=button.current!,hinge=jaw.current!
    el.querySelector('svg')!.getAnimations({subtree:true}).forEach(a=>a.cancel())
    if(reduced||document.hidden)return
    const animate=(name:string,keyframes:Keyframe[],duration:number)=>{
      el.querySelector(name)?.animate(keyframes,{duration,easing:'ease-in-out'})
    }
    const blink=[{transform:'scaleY(1)'},{transform:'scaleY(.06)'},{transform:'scaleY(1)'}]
    if(mode===-1){animate('.rw-wink',blink,245);return}
    if(mode===2)animate('.rw-brows',[{transform:'translateY(0)'},{transform:'translateY(2px)'},{transform:'translateY(0)'}],570)
    if(mode===3){animate('.rw-wink',blink,490);animate('.rw-eye',blink,490)}
    const rhythms=[[[0,180],[215,180]],[[0,720]],[[280,205]],[[415,255]],[[0,156],[182,156],[629,169]]]
    const jawFrames:Keyframe[]=[]
    const sequence=rhythms[mode]
    const duration=sequence.at(-1)!.reduce((a,b)=>a+b)
    for(const [start,length] of sequence){
      const pose=(p:number,y:number,angle:number,easing='ease-out')=>jawFrames.push({
        offset:(start+length*p)/duration,transform:'translateY('+y+'px) rotate('+angle+'deg)',easing})
      pose(0,0,0);pose(.24,10,-4);pose(mode===1?.83:.55,9,-3,'ease-in')
      pose(mode===1?.91:.77,-.7,0);pose(.95,1.2,-.5);pose(1,0,0)
    }
    hinge.animate(jawFrames,{duration})
  },[reduced])
  useEffect(()=>{
    const node=button.current!
    const delay=parseFloat(getComputedStyle(node).getPropertyValue('--site-season-duration'))
    const timer=reaction&&!reduced?setTimeout(()=>{if(node.offsetWidth)play(active?0:-1)},active?delay:0):undefined
    const sync=()=>node.getAnimations({subtree:true}).forEach(a=>document.hidden?a.pause():a.play())
    document.addEventListener('visibilitychange',sync)
    return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',sync)}
  },[active,reaction,play,reduced])
  return <button ref={button} type="button" aria-disabled={!active} tabIndex={active?0:-1} data-leaving={!active}
    className="rw rw-soldier site-control site-control--glyph" aria-label="Щелкунчик" onClick={()=>active&&play(turn.current++%5)}>
    <svg viewBox="0 0 48 60" aria-hidden="true">
      <path fill="var(--rw-wine)" d="M3 59v-8q0-8 21-8t21 8v8Z"/>
      <path fill="var(--rw-gold)" d="M3 54v-5l12-4 3 4ZM45 54v-5l-12-4-3 4Z"/>
      <path fill="var(--rw-ribbon)" d="M10 22q-10 7-4 12Q0 42 8 43Q7 50 17 46h14q10 4 9-3 8-1 2-9 6-5-4-12Z"/>
      <rect x="10" y="19" width="28" height="27" rx="5" fill="var(--rw-wood)"/>
      <path fill="var(--rw-ink)" d="M8 24V6Q24-1 40 6v18ZM15 36h18v14H15Z"/>
      <path fill="var(--rw-scarlet)" d="M10 18V7Q24 2 38 7v11Z"/>
      <path d="M9 18h30M11 7Q24 2 37 7" stroke="var(--rw-gold)" strokeWidth="2" fill="none"/>
      <path d="m24 6 4 6-4 5-4-5Z" fill="var(--rw-gold)"/>
      <path className="rw-brows" d="m13 26 7 1m8 0 7-1" fill="none" stroke="var(--rw-ink)" strokeWidth="2"/>
      <g fill="var(--rw-ink)"><circle className="rw-eye" cx="17" cy="30" r="2"/><circle className="rw-wink" cx="31" cy="30" r="2"/></g>
      <g fill="var(--rw-flare)"><circle cx="13" cy="34" r="2.5"/><circle cx="35" cy="34" r="2.5"/></g>
      <path d="M17 37h14v4H17z" fill="var(--rw-ice)"/>
      <path d="M21 37v4m6-4v4" stroke="var(--rw-ink)"/>
      <g ref={jaw} className="rw-jaw">
        <path fill="var(--rw-ink)" d="M15 41h18v7l-9 5-9-5Z"/>
        <path fill="var(--rw-ice)" d="M17 42h14v3H17Z"/>
        <path stroke="var(--rw-ink)" d="M21 42v3m6-3v3"/>
        <path fill="var(--rw-gold)" d="m16 46 8 2 8-2-8 6Z"/>
      </g>
      <path fill="var(--rw-ink)" d="M24 36Q22 31 15 36l-5-1q3 7 14 2 11 5 14-2l-5 1q-7-5-9 0"/>
      <path fill="var(--rw-flare)" d="m24 27 3 9h-6Z"/>
    </svg>
  </button>
}

export function Medal(){
  const id=useId()
  return <svg className="rw rw-medal" role="img" aria-label="Ёлочная игрушка Y.CS 2027" viewBox="0 0 2150 2020">
    <defs>
      <linearGradient id={id+'metal'}>
        {['brass','gold','ribbon','amber','gold','brass'].map((shade,i)=>
          <stop key={i} offset={i*.2} stopColor={'var(--rw-'+shade+')'}/>)}
      </linearGradient>
      <radialGradient id={id+'glass'} cx=".32" cy=".22" r=".81">
        <stop stopColor="var(--rw-ribbon)"/><stop offset=".46" stopColor="var(--rw-gold)"/>
        <stop offset=".84" stopColor="var(--rw-amber)"/><stop offset="1" stopColor="var(--rw-brass)"/>
      </radialGradient>
    </defs>
    <g transform="translate(51 0)">
      <g fill={'url(#'+id+'metal)'}>
        <circle cx="1024" cy="149" r="112" fill="none" stroke={'url(#'+id+'metal)'} strokeWidth="36"/>
        <path d="M862 379v-85q0-50 48-50h228q48 0 48 50v85Z"/>
        <circle cx="1024" cy="1024" r="727"/>
      </g>
      <circle cx="1024" cy="1024" r="690" fill={'url(#'+id+'glass)'}/>
      <path d="M891 280h270M870 301h308" stroke="var(--rw-brass)" strokeWidth="14"/>
      <image href={mark} width="2048" height="2048"/>
      <path d="M566 618Q720 412 949 403Q781 452 700 571Z" fill="var(--rw-ice)" opacity=".56"/>
      <path d="M1311 1597q178-110 266-283" fill="none" stroke="var(--rw-gold)" strokeWidth="26" strokeLinecap="round"/>
      <text x="1024" y="1980" textAnchor="middle" fill={'url(#'+id+'metal)'} fontSize="236" fontWeight="700" letterSpacing="24">2027</text>
    </g>
  </svg>
}

// Build each tuft as four paths. Static geometry keeps the winter layer out of the animation loop.
const needles=['fir','needle','tip','strip'].map((_,layer)=>{
  let d=''
  for(let i=0;i<24;i++){
    const x=i*2
    const length=12+Math.sin(i*.62+layer)*3-i*.19
    const lean=5+((i*5+layer*7)%11)
    const y=2*Math.sin(x/18)
    const sign=layer%2?1:-1
    d+='M'+x+' '+y+'q'+lean/2+' '+sign*length*.85+' '+lean+' '+sign*length
  }
  return d
})

export const Bough=memo(function Bough(){
  const id=useId()
  return <svg viewBox="0 0 420 96" className="rw-bough" aria-hidden="true">
    <defs>
      <g id={id+'twig'} fill="none" strokeLinecap="round">
        <path d="M0 0Q25 4 54 0" stroke="var(--rw-fir)" strokeWidth="3"/>
        {['fir','needle','tip','strip'].map((color,i)=><path key={color} d={needles[i]}
          stroke={'var(--rw-'+color+')'} strokeWidth={i>1?1.05:2.3}/>)}
        <path d="M9-7q3-4 7-2 9-7 15-2 7-1 9 3-5 3-13 2L9-4Z" fill="var(--rw-ice)" opacity=".85"/>
      </g>
      {['red','gold'].map((tone,i)=><radialGradient id={id+tone} key={tone} cx=".32" cy=".26" r=".76">
        <stop stopColor="var(--rw-ribbon)"/><stop offset=".2" stopColor={i?'var(--rw-gold)':'var(--rw-copper)'}/>
        <stop offset=".6" stopColor={i?'var(--rw-amber)':'var(--rw-scarlet)'}/><stop offset="1" stopColor={i?'var(--rw-brass)':'var(--rw-wine)'}/>
      </radialGradient>)}
    </defs>
    <path d="M392-5Q287 31 38 47" fill="none" stroke="var(--rw-fir)" strokeWidth="6"/>
    {Array.from({length:14},(_,i)=>{
      const x=70+i*24,y=48-i*3.7
      return <g key={i} transform={'translate('+x+' '+y+')'}>
        <use href={'#'+id+'twig'} transform={'rotate('+(192+i%4*7)+')'}/>
        <use href={'#'+id+'twig'} transform={'rotate('+(158-i%3*9)+')'}/>
      </g>
    })}
    <path d="M36 39Q189 69 365 9" stroke="var(--rw-gold)" strokeWidth=".9" fill="none"/>
    {[54,97,144,209,261,326,364].map((x,i)=><circle key={x} cx={x} cy={[42,47,48,46,38,21,9][i]} r="3" className="rw-spark"/>)}
    {[[117,66,12],[238,58,24],[290,49,14],[344,25,9]].map(([x,y,r],i)=><g key={x} transform={'translate('+x+' '+y+')'}>
      <path d="M0-60V0" stroke="var(--rw-gold)" strokeWidth="1.5"/>
      <rect x={-r*.27} y={-r*1.22} width={r*.54} height={r*.43} rx="1" fill="var(--rw-gold)"/>
      <circle r={r} fill={'url(#'+id+(i%2?'red':'gold')+')'}/>
      <path d={'M-'+r*.72+' 0q0 -'+r*.46+' '+r*.5+' -'+r*.68} fill="none" stroke="var(--rw-ribbon)" strokeWidth="2" strokeLinecap="round"/>
    </g>)}
  </svg>
})
