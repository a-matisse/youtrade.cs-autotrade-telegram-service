import type {Skin} from './model'

// Original enamel ornaments. No server text is interpolated into the SVG.
const motifs={
  sniper:'M-73 -12H-41L-34 -19H19V-14H47V-12H78V-5H44V1H20L18 10H1L-4 1H-18L-28 23H-42L-37 1L-71 13Z M-26 -33H-6V-30H11L26 -35V-21L11 -24H8V-19H2V-24H-9V-19H-15V-24H-26Z',
  rifle:'M-70 -17H-54L-38 -13H-34L-32 -20H18L26 -23H39V-16H46V-25H51V-16H72V-9H41V-3H18Q20 15 38 26L26 37Q3 20 1 -1H-15L-23 23H-37L-32 1H-43L-67 11Z',
  pistol:'M-48 -38H57V-13H28L24 8H3L-6 42H-42L-28 -12H-52V-20L-46 -24Z M6 -12L3 2H19L21 -12Z',
  knife:'M-66 0H-15V-12H-9V-2H34Q56 -1 75 -12Q57 20 28 21H-9V30H-15V17H-66Q-76 8 -66 0Z M-64 5V12H-56V5Z',
  gloves:'M-32 30L-41 10L-50 -7Q-54 -18 -45 -19Q-39 -20 -31 -9L-25 -3V-36Q-24 -48 -12 -42V-13H-8V-48Q-3 -58 6 -49V-14H10V-44Q17 -52 23 -42V-12H27V-32Q37 -39 40 -28V5L31 30Z M-32 35H31V52H-32Z',
  shotgun:'M-68 -6L-31 -16H55V-19H60V-16H73V-9H47V2H7V-3H-9V8H-27L-33 1L-65 22Z M-24 -3V3H-15V-3Z',
  smg:'M-56 -21H-36V-30H9V-22H36L43 -26V-17H62V-9H44V-3H20L22 32H7L4 -3H-13L-22 25H-35L-30 -6H-56Z',
  case:'M-51 -25H-20V-36H20V-25H51V-4H10V-9H-10V-4H-51Z M-14 -25H14V-30H-14Z M-51 1H-10V11H10V1H51V35H-51Z M-5 -5H5V6H-5Z',
  star:'M0 -58L15 -18L55 -18L23 8L35 50L0 26L-35 50L-23 8L-55 -18L-15 -18Z M0 -28L-6 -6H-26L-10 4L-15 23L0 13L15 23L10 4L26 -6H6Z',
}
type Motif=keyof typeof motifs

function motifFor(name:string):Motif{
  const model=name.split(/[|∣]/,1)[0].replace(/^(?:★\s*)?(?:StatTrak™ |Souvenir )?/,'').trim()
  if(/glove|wraps|перчат|бинты/i.test(model))return 'gloves'
  if(/knife|knives|bayonet|karambit|daggers|kukri|нож|штык|керамбит|кинжалы|наваха/i.test(model))return 'knife'
  if(/^(AWP|SSG 08|G3SG1|SCAR-20|Снайперская)/i.test(model))return 'sniper'
  if(/^(AK-47|M4A[14]|Galil AR|FAMAS|AUG|SG 553|M249|Negev|Штурмовая)/i.test(model))return 'rifle'
  if(/^(USP-S|Desert Eagle|Glock-18|Dual Berettas|P250|P2000|CZ75|Tec-9|Five-SeveN|R8 Revolver|Пистолет)/i.test(model))return 'pistol'
  if(/^(MP[579]|P90|UMP-45|PP-Bizon|MAC-10)/i.test(model))return 'smg'
  if(/^(Sawed-Off|MAG-7|Nova|XM1014)/i.test(model))return 'shotgun'
  if(/\b(case|capsule|package)\b|кейс|капсула|набор/i.test(model))return 'case'
  return 'star'
}

const urls=new Map<Motif,string>()
function ornament(motif:Motif){
  const previous=urls.get(motif)
  if(previous)return previous
  const angle=motif==='knife'?-37:motif==='star'?0:-13
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="720" height="720" viewBox="-120 -128 240 240">'+
    '<defs><linearGradient id="gold" x2="0.3" y2="1"><stop stop-color="#fff6cb"/><stop offset=".35" stop-color="#ffc564"/><stop offset=".6" stop-color="#fff0b0"/><stop offset="1" stop-color="#c77e39"/></linearGradient>'+
    '<radialGradient id="glass" cx=".32" cy=".25" r=".78"><stop stop-color="#339c8e"/><stop offset=".62" stop-color="#0c5358"/><stop offset=".88" stop-color="#0a243a"/><stop offset="1" stop-color="#357382"/></radialGradient>'+
    '<path id="spark" d="M0 -7L1.6 -1.6L6 0L1.6 1.6L0 7L-1.6 1.6L-6 0L-1.6 -1.6Z"/>'+
    '<path id="badge" fill-rule="evenodd" d="'+motifs[motif]+'"/></defs>'+
    '<circle cy="-115" r="10" fill="none" stroke="url(#gold)" stroke-width="4"/>'+
    '<rect x="-19" y="-110" width="38" height="20" rx="6" fill="url(#gold)"/>'+
    '<circle cy="6" r="103" stroke="url(#gold)" stroke-width="4" fill="url(#glass)"/>'+
    '<g transform="translate(0 6)"><circle r="93" fill="none" stroke="#f9df93" stroke-dasharray=".2 6.29" stroke-linecap="round" stroke-width="2.4"/>'+
    '<circle r="86" fill="none" stroke="#ffd899" stroke-opacity=".65"/>'+
    '<path d="M-73 -60Q-47 -92 -7 -94Q-41 -88 -73 -60" fill="#ffffff"/>'+
    '<g fill="#fff5c9"><use href="#spark" y="-67"/><use href="#spark" y="67"/><use href="#spark" x="-58" y="-42"/><use href="#spark" x="58" y="42"/></g>'+
    '<g transform="rotate('+angle+')"><use href="#badge" y="4" fill="#562911"/><use href="#badge" fill="url(#gold)" stroke="#fff2bd" stroke-width="1.2" stroke-linejoin="round"/></g></g></svg>'
  const url='data:image/svg+xml,'+encodeURIComponent(svg)
  urls.set(motif,url)
  return url
}

export function winterArt(name:string,id='neutral-'+name):Skin{
  return {id,name,url:ornament(motifFor(name)),illustration:true,box:[720,720],image:[720,720,0,0]}
}
