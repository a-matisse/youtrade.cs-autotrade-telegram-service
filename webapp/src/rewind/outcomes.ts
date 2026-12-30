import {pictureFor,type Pictures} from './catalog.ts'
import {utcDate} from './saleTime.ts'

type Raw=Record<string,unknown>
const count=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0
// Integer units of 10^-15 USD. The server chooses the winners, even below one cent.
export const cent=10n**13n
export function exact(v:unknown){
  if(typeof v!=='string'||! /^-?\d{1,21}(?:\.\d{1,15})?$/.test(v))return
  const [d,f='']=v.split('.')
  return BigInt(d+f.padEnd(15,'0'))
}
export function amount(value:bigint,sign=true){
  const magnitude=value<0n?-value:value
  const cents=(magnitude+cent/2n)/cent
  if(!cents&&value)return value<0n?'Убыток меньше $0,01':'Прибыль меньше $0,01'
  return (value<0n?'−':sign&&value?'+':'')+'$'+(cents/100n).toLocaleString('ru-RU')+','+String(cents%100n).padStart(2,'0')
}
export function familyFor(s:Raw,gain=false,pictures?:Pictures){
  const image=pictureFor(s,pictures),key=image?.key,total=exact(s.netUsd),plus=exact(s.positiveUsd),minus=exact(s.negativeUsd)
  const {units,positive,negative,flat}=s
  if(!key||typeof s.name!=='string'||!count(units)||!units||!count(positive)||!count(negative)||!count(flat)||
     positive+negative+flat!==units||!total||gain!==(total>0n)||plus===undefined||minus===undefined||plus<0n||minus>0n||
     !!positive!==!!plus||!!negative!==!!minus||plus+minus!==total)return
  let results:bigint[]|undefined
  if(s.resultsUsd!=null){
    if(!Array.isArray(s.resultsUsd)||units>12||s.resultsUsd.length!==units)return
    const rows=s.resultsUsd.map(exact)
    if(!rows.every((v):v is bigint=>v!==undefined))return
    const profits=rows.filter(v=>v>0n),losses=rows.filter(v=>v<0n)
    if(profits.length!==positive||losses.length!==negative||
      profits.reduce((a,b)=>a+b,0n)!==plus||losses.reduce((a,b)=>a+b,0n)!==minus)return
    results=rows
  }
  return {...image,key,name:s.name,units,total,observedOnly:s.observedOnly===true,plus,minus,positive,negative,flat,results,
    journey:s.includesL08e===true,buy:s.includesL12===true,sale:s.includesL16===true}
}
export type FamilyData=NonNullable<ReturnType<typeof familyFor>>
const venues:Record<string,string>={CSFLOAT:'CSFloat',MARKET_CSGO:'Market.CS',LIS_SKINS:'LIS-SKINS'}
const market=(v:unknown)=>typeof v==='string'&&Object.hasOwn(venues,v)?venues[v]:undefined
const date=(v:unknown)=>typeof v==='string'&&v.length===10&&Number.isFinite(utcDate(v))?v:undefined
export function podiumFor(s:Raw,pictures?:Pictures){
  const total=exact(s.totalUsd)
  if(!total||total<0n||!Array.isArray(s.rows)||!s.rows.length||s.rows.length>5)return
  const rows=[]
  let sum=0n,prior=0n,rank=0
  for(const [slot,raw] of s.rows.entries()){
    if(!raw||typeof raw!=='object')return
    const r:Raw=raw
    const image=pictureFor(r,pictures),key=image?.key,profit=exact(r.profitUsd)
    if(!key||typeof r.name!=='string'||r.slot!==slot||!profit||profit<0n||slot&&profit>prior)return
    if(prior!==profit)rank=slot+1
    if(r.rank!==rank)return
    const acquired=date(r.acquiredDate),sold=date(r.soldDate),purchase=exact(r.purchaseUsd),sale=exact(r.soldForUsd)
    if(acquired&&sold&&acquired>sold||purchase!==undefined&&purchase<=0n||sale!==undefined&&sale<=0n)return
    rows.push({slot,rank,...image,key,name:r.name,profit,fromFamily:r.fromL06===true,best:r.fromL06===true&&r.bestOfL06===true,
      acquired,sold,purchase,sale,buy:market(r.boughtOn),sell:market(r.soldOn),days:count(r.fullDays)?r.fullDays:undefined})
    prior=profit
    sum+=profit
  }
  if(total===sum)return {rows,total,observedOnly:s.observedOnly===true}
}
export type PodiumData=NonNullable<ReturnType<typeof podiumFor>>
