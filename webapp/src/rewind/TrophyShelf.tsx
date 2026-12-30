import {useLayoutEffect,useRef,useState} from 'react'
import icons from '../../../shared/site/icons.svg?no-inline'
import {useNotifications} from '../components/ui/notifications'
import {Button,Switch} from './Parts'
import {Medal} from './Ornaments'
import {collectionFor,percent} from './achievements'

export function Badge({id}:{id:string}){
  if(id==='snowflake')return <Medal/>
  return <svg className="rw-emblem" aria-hidden="true"><use href={icons+'#'+id}/></svg>
}

type Collection=ReturnType<typeof collectionFor>
type Filter='all'|'yes'|'no'
type Props={source:Collection;selected:string;pin:(s:string)=>void;loading:boolean;failed:boolean;retry:()=>void}
export function Shelf({source,selected,pin,loading,failed,retry}:Props){
  const notifications=useNotifications()
  const [filter,change]=useState<Filter>('all')
  const shelf=useRef<HTMLDivElement>(null)
  const positions=useRef({all:0,yes:0,no:0})
  const {receipts,catalog,shares}=source
  const list=catalog.filter(c=>filter==='all'||(filter==='yes')===receipts.has(c.id))
  function choose(next:Filter){
    positions.current[filter]=shelf.current!.scrollTop
    change(next)
  }
  useLayoutEffect(()=>{shelf.current!.scrollTop=positions.current[filter]},[filter])
  function save(id:string){
    try{source.choose(id);pin(id)}
    catch{notifications.error('Повторите попытку','Не удалось изменить значок')}
  }
  return <>
    <Switch label="Статус" options={[[ 'all','Все'],['yes','Полученные'],['no','Закрытые']]} value={filter} choose={choose}/>
    <div ref={shelf} className="rw-shelf" tabIndex={0} role="region" aria-label="Коллекция" aria-busy={loading}>
      {loading?<p role="status">Загружаем коллекцию…</p>:failed?<p role="status">Не удалось загрузить коллекцию <Button onClick={retry}>Повторить</Button></p>:
      !list.length?<p>{!catalog.length?'Коллекция пуста':filter==='yes'?'Полученных достижений пока нет':'Все достижения получены'}</p>:
      list.map(c=>{
        const date=receipts.get(c.id),ratio=percent(shares.get(c.id))
        const chosen=selected===c.id
        return <section key={c.id} data-earned={!!date} data-selected={chosen}>
          <Badge id={c.id}/>
          <div><strong>{c.title}</strong>
            <small>{date?'Получено · '+date:c.hint}</small>
            {!date&&c.closed&&<small>Событие завершено</small>}
          </div>
          <span>{ratio&&<span role="img" aria-label={'Есть у '+ratio+' пользователей'}>{ratio}</span>}</span>
          {date?<Button kind={chosen?'solid':'quiet'} icon="pin" pressed={chosen} label={(chosen?'Снять с профиля · ':'Закрепить · ')+c.title} onClick={()=>save(chosen?'':c.id)}/>:
            <svg className="rw-locked" aria-label="Закрыто" role="img"><use href={icons+'#lock'}/></svg>}
        </section>
      })}
    </div>
  </>
}
