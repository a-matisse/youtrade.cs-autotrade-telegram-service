import {familyFor,podiumFor} from './outcomes'
import {lossFor} from './projection'

const base={name:'Desert Eagle | Code Red',render:'demo-code-red',units:6,positive:2,negative:4,flat:0,
  positiveUsd:'12.40',negativeUsd:'-55.00',netUsd:'-42.60',
  resultsUsd:['-12.00','7.40','-8.00','-20.00','5.00','-15.00']}
export function lossExample(variant:string){
  if(variant==='tiny')return familyFor({...base,units:1,positive:0,negative:1,positiveUsd:'0',negativeUsd:'-0.004',netUsd:'-0.004',resultsUsd:['-0.004']})!
  if(variant==='one'||variant==='heavy'){
    const net=variant==='one'?'-0.01':'-1530.25'
    return lossFor({...base,...(variant==='one'?{name:'AWP | Dragon Lore',render:'awp-dragon-lore'}:
      {name:'★ Talon Knife | Slaughter',render:'talon-knife-slaughter'}),
      units:1,positive:0,negative:1,positiveUsd:'0.00',negativeUsd:net,netUsd:net,resultsUsd:[net]})!
  }
  if(variant==='twelve'||variant==='thirteen'){
    const flat=Number(variant==='thirteen')
    return lossFor({...base,name:'AK-47 | Gold Arabesque',render:'ak-47-gold-arabesque',
      units:12+flat,positive:4,negative:8,flat,positiveUsd:'24.80',negativeUsd:'-110.00',netUsd:'-85.20',
      resultsUsd:flat?undefined:[...base.resultsUsd,...base.resultsUsd]})!
  }
  return lossFor(variant==='leader'?{...base,name:'AK-47 | Bloodsport',render:'demo-bloodsport'}:base)!
}

const talon={name:'★ Talon Knife | Blue Steel',render:'demo-talon'}
export function gainExample(variant:string){
  if(variant==='down'||variant==='equal'){
    const down=variant==='down'
    return familyFor({name:'AWP | Redline',render:'demo-redline',units:2,positive:1,negative:+down,flat:+!down,
      positiveUsd:'12.90',negativeUsd:down?'-3':'0',netUsd:down?'9.90':'12.90',includesL08e:true},true)!
  }
  if(variant==='solo')return familyFor({...talon,units:1,positive:1,negative:0,flat:0,positiveUsd:'0.004',negativeUsd:'0',netUsd:'0.004'},true)!
  return familyFor({...talon,units:8,positive:7,negative:1,flat:0,positiveUsd:'306.40',negativeUsd:'-20',netUsd:'286.40',
    resultsUsd:['31.00','45.00','48.00','-20.00','33.00','71.26','37.14','41.00']},true)!
}

const items=[['AWP | Asiimov','demo-asiimov'],[talon.name,talon.render],['AK-47 | Bloodsport','demo-bloodsport'],
  ['AWP | Redline','demo-redline'],['★ M9 Bayonet | Lore','demo-lore']]
export function bestExample(variant:string){
  const tied=variant==='tieRank'
  const profits=tied?['50','32','32','11','9']:['82.40','71.26','64.18','52.31','48.95']
  const n=variant==='twoRank'?2:variant==='solo'?1:5
  return podiumFor({totalUsd:n===1?'82.40':n===2?'153.66':tied?'134':'319.10',rows:items.slice(0,n).map(([name,render],slot)=>({
    name,render,slot,rank:tied&&slot===2?2:slot+1,profitUsd:profits[slot],fromL06:slot===1&&!tied,bestOfL06:slot===1&&!tied,
    acquiredDate:'2026-0'+(slot+1)+'-03',soldDate:'2026-0'+(slot+1)+'-24',fullDays:21,boughtOn:'CSFLOAT',soldOn:'MARKET_CSGO',
    ...(tied?{}:{purchaseUsd:["53.00","92.50","76.50","80.00","55.50"][slot],soldForUsd:["143.14","173.45","148.97","140.20","110.59"][slot]}),
  }))})!
}
