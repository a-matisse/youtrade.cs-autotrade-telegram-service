import {winterArt} from './winterArt'
import type {Skin} from './model'
import {amount,type PodiumData} from './outcomes'
import {drawBrand,loadMark} from './Brand'
import {drawAward,silhouette} from './outline'
import {stamp} from './publicLink'
import {localPortrait,period,featured,skins,volumes,year} from './fixtures'
import {number,money} from './model'
import {date,dayWord,unit,type Trading,type demoSteam} from './daily'

export const records={favourite:'Любимчик',lore:'Покупка года',talon:'Продажа года'}
export type RecordKey=keyof typeof records
export const titles={year:'Мой торговый год',skin:'Мой любимчик',days:'Мои дни в Y.CS',public:'Год в Y.CS',five:'Моя пятёрка'}
export type Style=keyof typeof titles
export type Artwork={qr?:boolean;five?:PodiumData;prices?:boolean;projection?:{year:number;period:string;days?:number;support?:boolean;grid?:number[];offset?:number;buy?:number;sell?:number};award?:import('./access').Edition['award'];champion?:string;wins?:number;long:boolean;style:Style;record?:RecordKey;trading?:Trading;service?:ReturnType<typeof demoSteam>;calendar:boolean}

// Only the visible canvas is downloadable. Do asynchronous work before painting.
export async function paint(target:HTMLCanvasElement,art:Artwork,valid:()=>boolean){
  const {projection,style,award,record,trading,service,calendar}=art
  const original=award?featured(award,art.long):record==='favourite'?skins[art.champion!]:undefined
  function printable(source:Skin){
    return source.print??(source.url.startsWith('https:')?localPortrait(source):source)
  }
  const skin=original&&printable(original)
  const [mark,shape]=await Promise.all([loadMark(),skin&&!skin.illustration?silhouette(skin).catch(()=>undefined):undefined,document.fonts.ready])
  const five=art.five?.rows
  // Ranking thumbnails only need the existing crop. Reserve contour tracing for awards.
  async function bitmap(skin:Skin):Promise<{source:HTMLImageElement;width:number;height:number;left:number;top:number}|undefined>{
    if(skin.url.startsWith('https:'))return
    const source=new Image()
    source.src=skin.url
    try{await source.decode()}catch{
      if(!skin.illustration)return bitmap(winterArt(skin.name,skin.id))
      return
    }
    const [width,height]=skin.box??[source.naturalWidth,source.naturalHeight]
    const [,,left,top]=skin.image??[width,height,0,0]
    return {source,width,height,left,top}
  }
  const images=five&&await Promise.all(five.map(row=>bitmap(printable(row.skin??skins[row.key]))))
  const plain=skin&&!shape?await bitmap(skin):undefined
  if(!valid())return
  const c=target.getContext('2d')!
  function drawItem(){
    if(shape)drawAward(c,shape)
    else if(plain){
      const {width,height,left,top,source}=plain
      const ratio=Math.min(970/width,670/height)
      c.drawImage(source,left,top,width,height,540-width*ratio/2,920-height*ratio/2,width*ratio,height*ratio)
    }
  }
  c.imageSmoothingQuality='high'
  const vars=getComputedStyle(target)
  const color=(name:string)=>vars.getPropertyValue('--rw-'+name).trim()
  function font(size:number,weight=700){
    c.font=weight+' '+size+'px '+vars.fontFamily
    c.letterSpacing=-size*.036+'px'
  }
  function text(value:string,y:number,size:number,tone='ice',weight=700,x=540,max=956){
    c.fillStyle=color(tone)
    font(size,weight)
    if(c.measureText(value).width>max)font(size*max/c.measureText(value).width,weight)
    c.textAlign='center'
    c.fillText(value,x,y)
  }
  function dot(x:number,y:number,r:number,tone:string){
    c.beginPath()
    c.arc(x,y,r,0,2*Math.PI)
    c.fillStyle=color(tone)
    c.fill()
  }
  function glow(x:number,y:number,r:number,tone:string,power:number){
    const g=c.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,color(tone))
    g.addColorStop(1,color(tone)+'00')
    c.save()
    c.globalAlpha=power
    c.fillStyle=g
    c.fillRect(x-r,y-r,r*2,r*2)
    c.restore()
  }
  function bulbs(){
    const top=(x:number)=>70+106*Math.sin(x*Math.PI/1080)
    c.beginPath()
    for(let x=0;x<=1080;x+=6)c.lineTo(x,top(x))
    c.lineWidth=5
    c.strokeStyle=color('wire')
    c.stroke()
    for(let i=0;i<13;i++){
      const x=36+i*84,y=top(x)
      const tone=record==='favourite'?'gold':['red','bulb','sale','success','buy'][i%5]
      c.save()
      c.translate(x,y)
      c.rotate(Math.cos(i*2)*.42)
      glow(0,41,106,tone,.46)
      c.fillStyle=color('brass')
      c.fillRect(-9,-3,18,24)
      c.scale(1,1.35)
      dot(0,29,15,tone)
      dot(-4,25,5,'ribbon')
      c.restore()
    }
  }
  const shared=style==='public'
  const item=style==='skin'
  const sale=award?.side==='sell'
  c.fillStyle=color(sale?'night':item?'pine':'night')
  c.fillRect(0,0,1080,1920)
  glow(60,160,980,item&&!sale?'emerald':'blue',.68)
  glow(1020,1580,950,sale?'blue':item?'brass':'emerald',.43)
  for(let i=1;i<=100;i++){
    const x=(i*821)%1080,y=i*i*129%1913
    if(art.qr&&x>=816&&y>=1664)continue
    if(x<100||x>980||y<260)dot(x,y,i%4+1,'wire')
  }
  if(!item||record==='favourite')bulbs()
  drawBrand(c,mark,item&&record!=='favourite'?160:320)
  if(style==='five'&&five&&images){
    text(five.length===5?titles.five:'Лучшие сделки',490,110,'pearl')
    text(art.five?.observedOnly?'Среди продаж с известным результатом':'По прибыли за '+(projection?.year??year)+' год',562,48,'gold')
    five.forEach((row,i)=>{
      const y=art.prices?700+196*i:742+212*i+106*(5-five.length)
      text(String(row.rank),y+26,62,['ice','gold','platinum','copper'][row.rank]??'mist',700,102)
      const image=images[i]
      if(image){
        const {source,width,height,left,top}=image
        const k=Math.min(290/width,162/height)
        c.save()
        c.translate(326,y)
        c.scale(k,k)
        c.translate(-left-width/2,-top-height/2)
        c.drawImage(source,0,0)
        c.restore()
      }
      text(row.name,y+(art.prices?-10:18),52,'ice',700,image?744:560,image?460:800)
      if(art.prices)text(amount(row.profit),y+55,51,'buy',700,744,460)
    })
    if(art.prices&&art.five)text('Вместе  '+amount(art.five.total),1665,67,'buy',700,540,890)
  }else if(award&&skin){
    const tone=sale?'ice':'pearl'
    text(award.title,392,114,tone)
    const label=award.dateLabel??date(award.day)+' 2026 года'
    const scope=projection&&award.range
    text(scope??(award.tied?'Совместный рекорд':label),498,58,sale?'ice':'ribbon')
    glow(540,920,530,sale?'sale':'buy',.48)
    if(shape||plain){
      drawItem()
      text(skin.name,1390,80)
    }else{
      // Preserve the caption if even the embedded vector cannot be decoded.
      const [model,...rest]=skin.name.split(/ [|∣] /)
      for(const r of [310,370,430]){
        c.strokeStyle=color('wire')
        c.lineWidth=3
        c.beginPath()
        c.arc(540,920,r,0,2*Math.PI)
        c.stroke()
      }
      text(String(projection?.year??year),790,66,'gold')
      text(model,rest.length?960:1000,104,tone)
      if(rest.length)text(rest.join(' | '),1080,78,'gold')
    }
    text(money(award.price),1600,158,tone)
    if(scope||award.tied)text((scope&&award.tied?'Совместный рекорд · ':'')+label,1710,54)
  }else if(item&&skin&&record){
    const tone=record==='talon'?'sale':'gold'
    text(records[record]==='Любимчик'?titles.skin:records[record],497,107,'gold')
    text(year,618,102,'ribbon')
    glow(540,968,521,'amber',.43)
    glow(540,968,344,'gold',.36)
    c.strokeStyle=color('wire')
    c.lineWidth=3
    for(const r of [360,419]){
      c.beginPath()
      c.arc(540,968,r,0,2*Math.PI)
      c.stroke()
    }
    drawItem()
    const [model,finish]=skin.name.split(/ [∣|] /)
    text(model,1480,72)
    if(finish)text(finish,1572,78)
    text(record==='favourite'?number(art.wins!)+' '+unit(art.wins!,'покупка','покупки','покупок'):'Самая крупная продажа',1690,57,tone)
  }else if(style==='days'){
    text(titles.days,512,111)
    let count=0
    const tones=['wire','buy','success','gold','mist']
    const days=projection?.grid??trading?.all.values??service!.days
    days.forEach((value,i)=>{
      const paid=service?.days[i]
      const traded=!!trading&&!!value
      const level=projection?.grid?projection.grid[i]:Number(traded)+2*Number(!!paid)
      if(level)count++
      const weekday=i+(projection?.offset??3),column=Math.floor(weekday/7)
      c.fillStyle=color(tones[level])
      c.beginPath()
      c.roundRect(84+column%27*34,650+weekday%7*34+Math.floor(column/27)*268,27,27,5)
      c.fill()
    })
    text(number(count)+' '+dayWord(count),1332,152,'ribbon')
    const hasTrades=projection?.grid?days.some(v=>v===1||v===3):!!trading
    const hasService=projection?.grid?projection.support:!!service
    text((hasTrades?'вместе':'с поддержкой сессий')+' · ячейка — день UTC',1420,48,'mist')
    const labels=['День',hasTrades?'Торги':'',hasService?'Поддержание':'',hasService&&hasTrades?'Оба события':'']
    let slot=0
    labels.forEach((label,i)=>{
      if(!label)return
      const x=slot%2?628:92,y=1530+Math.floor(slot++/2)*86
      dot(x,y-17,17,tones[i])
      c.fillStyle=color('ice')
      c.textAlign='left'
      font(48,600)
      c.fillText(label,x+36,y)
    })
  }else{
    text(projection?.support&&!projection.buy&&!projection.sell?titles.days:titles[style],524,112,'ribbon')
    text(String(projection?.year??year),856,333,'red')
    if(calendar){
      text(shared?'217 дней подряд':number(projection?.days??trading!.all.count)+' '+dayWord(projection?.days??trading!.all.count),1100,126,'gold')
      text(shared?'в Y.CS покупали скины':projection?.support?'вместе с Y.CS':'мы торговали вместе',1190,64,'ice',600)
    }
    const rows=([['buy','Купили','buy'],['sell','Продали','sale']] as const).filter(([s])=>shared||projection?.[s]||trading?.[s].total)
    rows.forEach(([s,label,tone],i)=>{
      const y=(calendar?1400:1170)+i*132
      text(label,y,68,'ice',600,258)
      text(number(shared?volumes.public[s][0]:projection?.[s]??trading![s].total)+' шт.',y,86,tone,700,728,500)
    })
    text('Спасибо за этот год!',1670,57,'ribbon')
  }
  const center=art.qr?427:540
  text(projection?.period??award?.range??period,1810,41,'mist',600,center,740)
  if(art.qr)stamp(c,color('ice'))
}
