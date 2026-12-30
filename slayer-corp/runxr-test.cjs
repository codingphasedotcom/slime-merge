const fs=require('node:fs'),vm=require('node:vm')
const ctx=new Proxy({},{get:()=>()=>{}})
const element={style:{},getContext:()=>ctx}
const pad={buttons:Array.from({length:17},()=>({pressed:false})),axes:[0,0]}
const sdk={onPause(fn){this.freeze=fn},onResume(fn){this.resume=fn},ready(){this.loaded=true},score(n){this.points=n}}
const html=fs.readFileSync(__dirname+'/index.html','utf8')
vm.runInNewContext(html.split('<script>')[1].split('</script>')[0]+`
photo.onload();connectRunXR()
function check(value){if(!value)throw Error('Controller test failed: '+mode)}
function pressButton(i){
 pad.buttons[i].pressed=true;pollPad(1);pad.buttons[i].pressed=false;pollPad(2)
}
check(window.RunXR.loaded)
pressButton(15);check(choice===1);pressButton(0);check(mode==='play')
pad.axes[0]=1;pollPad(10);update(.05);check(p.x>240);pad.axes[0]=0
pressButton(9);check(mode==='paused');pressButton(0)
window.RunXR.freeze();const before=time;loop(300);check(time===before)
window.RunXR.resume();loop(400);check(time>before)
wave=36;p.coins=150;pressButton(3);check(mode==='shop');pressButton(13);pressButton(0)
check(p.coins===0&&p.ranks[1]===1);pressButton(1)
enemies=[{x:p.x+20,y:p.y,hp:2,climb:0}];pad.buttons[0].pressed=true;pollPad(500);update(.01)
check(window.RunXR.points===1);pad.buttons[0].pressed=false
enemies=[{x:p.x+20,y:p.y,hp:2,climb:0}];pressButton(2);check(window.RunXR.points===2)
draw()
`,{window:{RunXR:sdk},navigator:{getGamepads:()=>[pad]},pad,document:{querySelector:()=>element,getElementById:()=>({...element}),createElement:()=>element},Image:class{},requestAnimationFrame(){}})
console.log('RunXR controller, pause, readiness and score tests passed.')
