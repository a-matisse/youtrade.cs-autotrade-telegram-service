// Static mock-up on the site's canonical origin. No account or answer in the URL.
export const publicLink='https://youtradecs.xyz/rewind?src=share'
// Fixed QR version 3, level M, generated offline from the URL above.
const matrix=[
  0x1fc56f7f,0x1051a641,0x1749135d,0x174e455d,0x175f225d,0x104d3341,
  0x1fd5557f,0x98a00,0x154f8a12,0x141a9949,0x9560157,0xf12fec2,
  0x446aeb,0x13040dc9,0x1fd9897b,0x1a960d0a,0xaeb1beb,0x20e90cd,
  0x15fc54e3,0xf08cc9a,0x15fc49f0,0x1b5117,0x1fcf8b5b,0x10440919,
  0x175809f3,0x17471937,0x17598139,0x104f5b02,0x1fdaafcb,
]
export function stamp(c:CanvasRenderingContext2D,ink:string){
  // Draw only the modules. The unprinted area remains the original postcard.
  c.save()
  c.translate(844,1692)
  c.fillStyle=ink
  for(const [x,y] of [[0,0],[132,0],[0,132]]){
    c.beginPath()
    c.roundRect(x,y,42,42,11)
    c.roundRect(x+6,y+6,30,30,6)
    c.roundRect(x+12,y+12,18,18,5)
    c.fill('evenodd')
  }
  c.beginPath()
  const on=(i:number,j:number)=>j>=0&&j<29&&!!(matrix[i]&(1<<(28-j)))
  matrix.forEach((_,i)=>{
    for(let j=0;j<29;j++){
      if((i<7&&(j<7||j>=22))||(i>=22&&j<7))continue
      if(!on(i,j))continue
      const up=on(i-1,j),down=on(i+1,j),left=on(i,j-1),right=on(i,j+1)
      c.roundRect(j*6,i*6,6,6,[up||left?0:2.7,up||right?0:2.7,down||right?0:2.7,down||left?0:2.7])
    }
  })
  c.fill()
  c.restore()
}
