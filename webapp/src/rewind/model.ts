export type Side = 'buy'|'sell'
export type Skin = {id:string;name:string;url:string;print?:Skin;illustration?:boolean;backup?:string;category?:string;box?:[number,number];image?:[number,number,number,number]}
export type Profile = 'guest'|'both'|'buy'|'sell'|'empty'|'service'
export type GiftMode = 'none'|'ready'|'slow'|'error'|'issued'|'active'|'used'|'expired'
export type Scenario = {
  pace:string;holding:string;inventory:string; month:string; initialSide:Side; automatic:boolean;
  dataset:import('./daily').Dataset;steam:string;publicVariant:string;registration:string;
  profile:Profile;gift:GiftMode;sale:string;sales:string;purchase:string;night:keyof typeof import('./purchase').nights;bargain:keyof typeof import('./purchase').modes;broken:boolean;long:boolean;staticView:boolean;count:number; scope:string; variant:string; expired:boolean}
const decimal=new Intl.NumberFormat('ru-RU')
const cents=new Intl.NumberFormat('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})
export const number=decimal.format
export const money=(n:number,fixed=false)=>'$'+(!fixed&&Number.isInteger(n)?number(n):cents.format(n))


export function storedGift(scope:string,mode:GiftMode){
  try{
    const value=sessionStorage.getItem(scope+'.gift.'+mode)
    if(value==='issued'||value==='active')return value
  }catch{/* Storage can be disabled. */}
  return mode
}
