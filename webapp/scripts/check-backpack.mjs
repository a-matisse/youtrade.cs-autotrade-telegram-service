import assert from 'node:assert/strict'

// Rewind 04D.17, moves.json. Each step is slot, column, row (zero-based), r for a quarter turn.
// These paths are continuous: the layout after each figure starts the next one.
const paths={
  4:[
    ['2','313 225 041r 111'],
    ['0','312r 042 121'],
    ['2','313r 111 041'],
    ['7','212 324','2027'],
    ['bell','323r 212r 103r 020 142','Динь!'],
    ['+','211 141','+'],
    ['2','253 313r 125r 203 041 211r'],
    ['0','312r 042 221'],
    ['Y','301 214 115 031'],
    ['T','300r 222r 030r 132r','YT'],
  ],
  5:[
    ['2','434 112 340r 253r 013r 210r'],
    ['0','443 133r 011 114r'],
    ['2','133r 013 112r 434'],
    ['7','233 410 130r 024r','2027'],
    ['bell','403 102r 010 223r 332','Динь!'],
    ['+','404 203r 440 314r 432','+'],
    ['2','444 030r 200 303r 424'],
    ['0','433 153r 301 104r'],
    ['Y','115 444 313r 202 400'],
    ['T','020r 212','YT'],
  ],
}

export async function checkBackpack(page){
  await page.setViewportSize({width:1100,height:820})
  const grid=page.locator('.rw-bag .rw-grid')
  const slots=grid.locator('.rw-slot')
  const effect=grid.locator('.rw-shape')
  const button=name=>page.getByRole('button',{name,exact:true})
  for(const count of [4,5]){
    await page.emulateMedia({reducedMotion:count===4?'reduce':'no-preference'})
    await page.evaluate(n=>window.publicCase(n,true),count)
    await slots.nth(count-1).waitFor()
    assert.equal(await slots.count(),count)
    await page.waitForFunction(()=>document.querySelector('.rw-slot:last-of-type')?.style.opacity==='1')
    for(const [figure,moves,reward] of paths[count]){
      for(const step of moves.split(' ')){
        const [index,x,y]=Array.from(step.slice(0,3),Number)
        await slots.nth(index).focus()
        await button('Переместить').click()
        if(step.endsWith('r'))await page.keyboard.press('e')
        await grid.locator('.rw-target').waitFor({state:'attached'})
        const box=await grid.boundingBox()
        await page.mouse.click(box.x+(x+.5)*box.width/6,box.y+(y+.5)*box.height/6)
        assert.deepEqual(await slots.nth(index).evaluate(el=>
          [el.style.left,el.style.top].map(n=>Math.round(parseFloat(n)*6/100))),[x,y],count+' / '+figure+' / '+step)
      }
      if(reward){
        await effect.waitFor()
        assert.equal(await effect.textContent(),reward)
        await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector('.rw-shape')).opacity)>.9,null,{timeout:2000})
      }else assert.equal(await effect.count(),0)
    }
    await button('Разложить заново').click()
    assert.equal(await effect.count(),0)
  }
  await page.emulateMedia({reducedMotion:'reduce'})
}
