import {journeyFor} from './projection.ts'
const from='2026-01-01',until='2026-12-29'
export const period={from:from+'T00:00:00Z',until:until+'T00:00:00Z',zone:'UTC'}
export const item={name:'AWP | Redline',render:'demo-redline'}
export const sale={type:'L08e',...item,sameAsBargain:true,acquiredDate:'2026-03-14',soldDate:'2026-03-29',
  fullDays:15,purchaseUsd:'100.00',soldForUsd:'120.00',profitUsd:'12.90',boughtOn:'CSFLOAT',soldOn:'MARKET_CSGO',
  events:[{type:'LISTED',date:'2026-03-24',market:'MARKET_CSGO',priceUsd:'123.00',byService:true},
    {type:'REPRICED',date:'2026-03-26',market:'MARKET_CSGO',priceUsd:'121.00',byService:true}]}
export const other={...sale,name:'USP-S | Kill Confirmed',render:'demo-kill-confirmed',sameAsBargain:false,acquiredDate:'2026-04-03',
  soldDate:'2026-04-15',fullDays:12,purchaseUsd:'40.00',soldForUsd:'52.00',profitUsd:'8.96',events:[]}
export const fullPath=journeyFor(sale,Date.parse(from),Date.parse(until))!
export const independentPath=journeyFor(other,Date.parse(from),Date.parse(until))!
