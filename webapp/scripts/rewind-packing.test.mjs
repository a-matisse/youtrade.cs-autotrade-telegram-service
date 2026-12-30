import test from 'node:test'
import assert from 'node:assert/strict'
import {accept,pack,turn,nearest,footprint,fits} from '../src/rewind/packing.ts'

function check(board,n){
  assert.deepEqual(board.map(p=>p.id), Array.from({length:n},(_,i)=>String(i)))
  const cells=new Set()
  for(const p of board){
    assert(p.x>=0 && p.y>=0 && p.x+p.w<=6 && p.y+p.h<=6)
    for(let x=p.x;x<p.x+p.w;x++)for(let y=p.y;y<p.y+p.h;y++){
      assert(!cells.has(x+6*y))
      cells.add(x+6*y)
    }
  }
}
test('visible bounds, missing metadata and four turns',()=>{
  assert.deepEqual(footprint([480,100]),[3,1])
  assert.deepEqual(footprint([100,480]),[1,3])
  assert.deepEqual(footprint([230,240]),[2,2])
  assert.deepEqual(footprint(),[3,2])
  const [p]=pack([{id:'0',box:[150,300]}])
  let q=p
  for(let i=0;i<4;i++){q=turn(q,1);check([q],1)}
  assert.deepEqual(q,p)
})
test('mixed rotations, edges, rejected collisions, maximum size and reset',()=>{
  let seed=36
  const rand=n=>{seed=(seed*16807)%2147483647;return seed%n}
  const boxes=[[200,100],[100,200],[100,100],[300,90],[90,300]]
  for(let n=1;n<=5;n++)for(let j=0;j<50;j++){
    const items=Array.from({length:n},(_,i)=>({id:String(i),box:boxes[j?rand(5):0]}))
    let board=pack(items)
    check(board,n)
    if(n>1)assert.equal(accept(board,{...board[0],x:3}),board)
    for(let i=0;i<100;i++){
      const p=board[rand(n)]
      assert(fits(board,p))
      const q=rand(2)?nearest(board,turn(p,rand(2)?1:-1)):{...p,x:rand(9)-1,y:rand(9)-1}
      if(q)board=accept(board,q)
      check(board,n)
    }
    check(pack(items),n)
  }
})