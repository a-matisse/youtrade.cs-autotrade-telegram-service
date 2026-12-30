import logo from '../assets/brand/youtrade-mark-transparent.png'

export {logo}

let mark:Promise<HTMLImageElement>|undefined
export function loadMark(){
  if(!mark){
    const image=new Image()
    image.src=logo
    mark=image.decode().then(()=>image).catch(error=>{
      mark=undefined
      throw error
    })
  }
  return mark
}

// The mark already contains the wordmark.
export function drawBrand(c:CanvasRenderingContext2D,image:HTMLImageElement,y:number){
  const width=192,height=width*image.height/image.width
  c.drawImage(image,(c.canvas.width-width)/2,y-height/2,width,height)
}
