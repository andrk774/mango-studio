const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
function fixture(hidden=false){
  let next=0; const frames=new Map(),listeners=new Map();
  const document={hidden,addEventListener:(n,f)=>listeners.set(n,f),removeEventListener:n=>listeners.delete(n)};
  const ctx=vm.createContext({document,setTimeout,clearTimeout,requestAnimationFrame:f=>{frames.set(++next,f);return next},cancelAnimationFrame:id=>frames.delete(id)});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../studio/access.js'),'utf8')+';globalThis.sample=StudioAccess.frameSample',ctx);
  return {ctx,document,frames,listeners,advance(t){const [id,callback]=frames.entries().next().value;frames.delete(id);callback(t)}};
}
test('diagnostic measures visible RAF intervals without claiming GPU benchmark',async()=>{
  const f=fixture(),result=f.ctx.sample();for(let i=0;i<31;i++)f.advance(i*20);
  const r=await result;assert.equal(r.meanFrameMs,20);assert.equal(r.refreshFps,50);assert.match(r.note,/not GPU/);assert.equal(f.frames.size,0);assert.equal(f.listeners.size,0);
});
test('hidden screen is not measured; leaving screen cancels its pending sample',async()=>{
  assert.equal((await fixture(true).ctx.sample()).state,'not_measured');
  const f=fixture(),result=f.ctx.sample();f.advance(0);f.document.hidden=true;f.listeners.get('visibilitychange')();
  assert.equal((await result).state,'cancelled');assert.equal(f.frames.size,0);assert.equal(f.listeners.size,0);
});
