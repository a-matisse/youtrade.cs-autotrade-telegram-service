// Stand-only adapter. A receipt is never derived from visiting the site.
const examples=[
  ['Новый год 2027','Участник новогодней встречи Y.CS','snowflake'],
  ['Первый маршрут','Познакомиться с кабинетом','arrow-right'],
  ['Искра','Завершить первое занятие','bolt'],
  ['Ночная смена','Настроить ночное расписание','moon'],
  ['На связи','Настроить уведомления','telegram'],
  ['Ясный день','Изучить дневной отчёт','sun'],
  ['В фокусе','Открыть подборку недели','eye'],
  ['Киномеханик','Посмотреть все уроки','play'],
  ['Свой стиль','Оформить профиль','profile'],
  ['На паузе','Сохранить урок на потом','pause'],
  ['В огне','Завершить серию заданий','flame'],
  ['Полный экран','Изучить все графики','fullscreen'],
]
export type Share={owners:number;population:number;cut:string}
export function percent(stats?:Share){
  if(!stats||stats.population<=0||stats.owners<0||stats.owners>stats.population)return
  return (stats.owners/stats.population*100).toLocaleString('ru-RU',{maximumFractionDigits:1})+' %'
}
export function collectionFor(owner:string,mode:string){
  const catalog=(mode==='empty'?[]:examples).map(([title,hint,icon],index)=>({id:icon,title,hint,closed:index===0}))
  const receipts=new Map(mode==='none'||!catalog.length?[]:owner==='second'||mode==='noBall'?
    [['bolt','16 мая 2026'],['arrow-right','2 марта 2026']]:
    [['snowflake','1 января 2027'],['bolt','16 мая 2026']])
  const shares=new Map<string,Share>()
  const totals=[64,632,204,133,85,73,59,48,38,27,12,0]
  catalog.forEach(({id},i)=>{
    if(mode!=='hidden'&&i!==8)shares.set(id,{owners:totals[i],population:1000,cut:'21 января 2027'})
  })
  const key='ycs.demo.trophy.'+owner
  let selected:string|null=null
  try{selected=localStorage.getItem(key)}catch{/* Isolated in memory if unavailable. */}
  const current=selected===null?receipts.keys().next().value:selected
  let error=mode==='saveError'
  return {catalog,receipts,shares,failed:mode==='loadError',selected:current&&receipts.has(current)?current:'',
    choose:(id:string)=>{
      if(id&&!receipts.has(id))throw Error('Locked')
      if(error){error=false;throw Error('Offline')}
      localStorage.setItem(key,id)
    }}
}
