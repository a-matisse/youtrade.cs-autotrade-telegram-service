import arabesque from '../assets/skins/hero/ak/ak-47-gold-arabesque.png'
import inheritance from '../assets/skins/hero/ak/ak-47-inheritance.png'
import akAsi from '../assets/skins/hero/ak/ak-47-asiimov.png'
import graphite from '../assets/skins/hero/awp/awp-graphite.png'
import dragon from '../assets/skins/hero/awp/awp-dragon-lore.png'
import slaughter from '../assets/skins/hero/knife/talon-knife-slaughter.png'
import kill from './images/kill.png'
import asi from './images/asi.png'
import blood from './images/blood.png'
import talon from './images/talon.png'
import red from './images/red.png'
import line from '../assets/skins/hero/awp/awp-redline.png'
import lore from '../assets/skins/hero/knife/m9-bayonet-lore.png'
import {storyPortrait,type PortraitRef} from './catalog'
import {winterArt} from './winterArt'
import type {Skin} from './model'

export const period = '1 января — 27 декабря 2026 · UTC'
export const year = '2026'
export const privateStory = ['L01','L02','L03','L08','L13','L04','L14','L12','L08b','L08d','L16','L08f','L08c','L18','L17','L08e','L05','L06','L07','L08g','L09','L10'] as const
export const publicStory = ['G01','G04','G13','G07','G05','G08a','G09','G12','G06','G19','G14'] as const
export type Scene = typeof privateStory[number] | typeof publicStory[number]

// Local RGBA masters shared by the reader and PNG export.
export const skins: Record<string,Skin> = {
  arabesque:{id:'arabesque',name:'AK-47 | Gold Arabesque',url:arabesque,box:[499,250],image:[512,384,4,66]},
  inheritance:{id:'inheritance',name:'AK-47 | Inheritance',url:inheritance,box:[492,248],image:[512,384,8,63]},
  akAsi:{id:'akAsi',name:'AK-47 | Asiimov',url:akAsi,box:[499,250],image:[512,384,4,66]},
  graphite:{id:'graphite',name:'AWP | Graphite',url:graphite,box:[492,184],image:[512,384,1,91]},
  dragon:{id:'dragon',name:'AWP | Dragon Lore',url:dragon,box:[492,184],image:[512,384,1,91]},
  slaughter:{id:'slaughter',name:'★ Talon Knife | Slaughter',url:slaughter,box:[465,325],image:[512,384,11,37]},
  kill: {id:'kill', name:'USP-S ∣ Kill Confirmed', url:kill, box:[482,241], image:[512,384,6,73], category:'Пистолет'},
  blood: {id:'blood', name:'AK-47 ∣ Bloodsport', url:blood, box:[648,178], image:[690,489,22,181], category:'Автомат'},
  asi: {id:'asi', name:'AWP ∣ Asiimov', url:asi, box:[492,183], image:[512,384,1,91], category:'Снайперская винтовка'},
  talon: {id:'talon', name:'★ Talon Knife ∣ Blue Steel', url:talon, box:[464,325], image:[512,384,12,37], category:'Нож'},
  red: {id:'red', name:'Desert Eagle ∣ Code Red', url:red, box:[353,275], image:[512,384,79,50], category:'Тяжёлый пистолет'},
  line: {id:'line', name:'AWP ∣ Redline', url:line, box:[492,184], image:[512,384,1,91]},
  lore: {id:'lore', name:'★ M9 Bayonet ∣ Lore', url:lore, box:[458,339], image:[512,384,30,23]},
}
export function featured(award:NonNullable<import('./access').Edition['award']>&{skin?:Skin},long:boolean){
  const skin=award.skin??skins[award.render]
  if(!long)return award.name?{...skin,name:award.name}:skin
  return {...skin,name:(skin.name.startsWith('★')?'★ StatTrak™ '+skin.name.slice(2):'StatTrak™ '+skin.name)+' · 传说'}
}
// Fixed visual illustration of simultaneous holding, independent of real trades.
export const illustrations=['blood','kill','dragon']
// Use only an exact local match. Otherwise the holiday ornament denotes the class.
export function localPortrait(skin:Skin):Skin{
  const key=storyPortrait('neutral',skin.name)?.local
  if(key&&skins[key].url!==skin.url)return {...skins[key],id:skin.id,name:skin.name}
  return winterArt(skin.name,skin.id)
}
export function candidateSkin({id,name,local,skin}:PortraitRef):Skin{
  return skin??{...skins[local??id],id,name}
}


export const quiz = {
  G01: {title:'Угадаете, какой скин покупали чаще всего?', ids:['asi','line','kill'], counts:[3134,3571,2691], buyersLeader:'asi'},
}
export const months = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь']
export const amounts = {sale:3184.21}
export const giftTerms = 'Получите и активируйте личный код по 10 января 2027 включительно, по Москве. Бонус +100% складывается с другими кодами и бонусом за оборот. После активации действует без срока до первого успешного денежного зачисления через HELEKET или TRYBIT, даже по ранее созданному счёту. Возвраты, внутренние компенсации и Telegram его не расходуют. Ставку определяем при зачислении.'
export const conditions = giftTerms+' В этой пробе код демонстрационный.'
export const notes:Partial<Record<Scene,string>> = {
  L01:'Сначала ищем первую подтверждённую покупку во всех профилях. Если были только продажи, показываем первую из них.',
  L17:'Мы сравнили время от покупки до продажи одного и того же предмета. Учитывали только завершённые сделки, по которым предмет уже передали покупателю к моменту расчёта итогов. Даты указаны по UTC.',
  L02:'Один столбец — неделя. В пределах суток UTC учитываем все профили вместе. День с покупками и продажами входит в общий итог один раз.',
  L13:'Сумма исполнений в долларах США за доступные даты каждого месяца UTC. У обеих сторон одна шкала.',
  L04:'Сравнили покупки, у которых известно семейство предмета. Длина каждой полосы пропорциональна числу покупок относительно лидера.',
  L12:'Максимальная цена покупки одного экземпляра за период.',
  L08d:'Реплики восстанавливают ход торга по ценовым событиям. Это не переписка. Для каждой подтверждённой покупки через Bargain вычитаем уплаченную сумму из исходной цены лота. Учитываем нулевые и отрицательные разницы. Торг уже учтён в цене покупки, к прибыли его не прибавляем.',
  L16:'Мы выбрали предмет с самой большой суммой продажи за период. Комиссия торговой площадки уже учтена, комиссия за вывод — ещё нет.',
  L08e:'По расчёту кабинета $120 × 0,95 − $100 × 1,011 = $12,90. Торг уже учтён в цене покупки. Срок считаем от покупки до завершения продажи.',
  L10:conditions,
  G01:'Полосы сравнивают число купленных экземпляров с максимумом. Для второго рейтинга каждый владелец даёт один голос каждому купленному семейству.',


  L03:'Учитываем подтверждённые покупки и продажи за период подведения итогов. Даты считаем по UTC. Покупки и продажи могут относиться к разным предметам, поэтому разница между суммами не отражает вашу прибыль.',
  L08:'Сравниваем подтверждённые сделки по дням UTC отдельно для покупок и продаж. Для среднего берём только дни со сделками выбранной стороны.',
  L14:'Разные предметы считаем по семействам всех категорий. Для модели объединяем все раскраски. Долю считаем от количества купленного оружия.',
  L08f:'Сравнили продажи, у которых известно семейство предмета.',
  L05:'Сложили результаты шести закрытых сделок одного семейства после комиссий.',
  L06:'Сложили результаты восьми закрытых сделок одного семейства после комиссий.',
  L07:'Пять отдельных продаж с наибольшей положительной прибылью по расчёту кабинета.',
  L08g:'Считаем полные дни UTC подряд, когда для одного аккаунта действовала подписка на поддержание сессии.',
  G04:'С 1 января по 27 декабря 2026 года (UTC) считаем каждую покупку и продажу один раз на дату исполнения. Проданные предметы могли быть куплены раньше. Показываем объём каждой стороны в целых долларах, если известны все цены.',
  G13:'Серия дней хотя бы с одной покупкой. Рекорд сравниваем по всем полным датам UTC, включая нулевые.',
  G05:'Сравнили число покупок по семействам за доступные даты каждого месяца UTC.',
  G14:'',
}

export const titles:Record<Scene,string>={
  "L01": "Ваш год на перемотке",
  "L02": "Календарь сделок",
  "L03": "Покупки и продажи",
  "L08": "День-рекорд",
  "L13": "Месяц в долларах",
  "L04": "Узнаете лидера?",
  "L14": "Разные скины и любимая модель",
  "L12": "Покупка года",
  "L08b": "Ночная смена",
  "L08d": "Покупки через Bargain",
  "L08f": "Лидер продаж",
  "L16": "Продажа года",
  "L08c": "Самая быстрая продажа",
  "L18": "Обычное время продажи",
  "L17": "Дольше всех",
  "L08e": "Путь одной сделки",
  "L05": "Семейство в минусе",
  "L06": "Семейство в плюсе",
  "L07": "Пять лучших сделок",
  "L08g": "За кулисами Steam",
  "L09": "Три открытки",
  "L10": "Подарок",
  "G01": "Скин года и выбор покупателей",
  "G04": "Сколько купили и продали",
  "G13": "Серия и рекорд",
  "G07": "После полуночи",
  "G05": "Лидеры по месяцам",
  "G08a": "Год Bargain",
  "G09": "Время в инвентарях",
  "G12": "Час пик",
  "G06": "Вот что вы собрали за этот год",
  "G19": "Один общий результат",
  "G14": "А дальше?"
}

// Synthetic observations. Calendar and monthly facts have independent sources.
export const volumes={
  public:{buy:[74219,3418620.50],sell:[69184,3580270.10]},
}
export const monthWinners=['asi','line','kill','asi','line','kill','line','line','line','asi','kill']


export function communityDays(){
  const days=Array<number>(361).fill(0)
  const peak=259
  days[peak]=1842
  const available=days.map((_,i)=>i).filter(i=>i!==99&&i!==317&&i!==peak)
  let rest=volumes.public.buy[0]-days[peak]
  for(const i of available){
    days[i]=1+i%183
    rest-=days[i]
  }
  for(let i=0;i<rest;i++)days[available[i%available.length]]++
  return days
}
