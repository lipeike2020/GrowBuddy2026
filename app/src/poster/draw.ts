import {calendar,metrics,type Options,type Summary} from './model'
type Paint=string|CanvasGradient
export function draw(c:CanvasRenderingContext2D,images:Record<string,HTMLImageElement>,d:Summary,o:Options,nickname:string){
let ink='#174c3a',orange='#ae511e',gold='#ffca54',dim='#546754'
const stats=metrics(d,o),badges=o.honors?d.badges:[],quote=o.quote||(o.honors?d.quote:(!d.done&&d.partial?'敢试一试，就是进步！':'每一小步，都算数！'))
const tags=o.activities?d.tags.join(' · '):''
const signature=[o.nickname?Array.from(nickname.replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,'')).slice(0,10).join(''):'',tags].filter(Boolean).join('  |  ')
let seed=134,rand=()=>((seed=seed*16807%2147483647)/2147483647)
function rect(x:number,y:number,w:number,h:number,r:number,col?:Paint|null,line?:string,lw=2){c.beginPath();if(c.roundRect)c.roundRect(x,y,w,h,r);else c.rect(x,y,w,h);if(col){c.fillStyle=col;c.fill()}if(line){c.strokeStyle=line;c.lineWidth=lw;c.stroke()}}
function oval(x:number,y:number,w:number,h:number,col:Paint,rot=0){c.beginPath();c.ellipse(x,y,w,h,rot,0,Math.PI*2);c.fillStyle=col;c.fill()}
function line(x:number,y:number,a:number,b:number,col:Paint,w=2){c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.strokeStyle=col;c.lineWidth=w;c.stroke()}
function t(s:string|number,x:number,y:number,z:number,col=ink,font='Microsoft YaHei',weight=700,align:CanvasTextAlign='center',space=0,max=1000){
c.font=weight+' '+z+'px "'+font+'",sans-serif';c.fillStyle=col;c.textAlign=align;c.textBaseline='middle';c.letterSpacing=space+'px';c.fillText(String(s),x,y,max);c.letterSpacing='0px'}
function num(s:number,x:number,y:number,z:number,col=ink){t(s,x,y+5,z,col,'Cambria')}
function blend(y:number,h:number,color:string){let g=c.createLinearGradient(0,y,0,y+h);g.addColorStop(0,color);g.addColorStop(1,color+'00');rect(0,y,1080,h,0,g)}
function pic(k:string,x:number,y:number,w:number,h=w){if(images[k])c.drawImage(images[k],x,y,w,h);else if(w<350)star(x+w/2,y+h/2,w*.36,gold,5)}
function star(x:number,y:number,r:number,col=gold,n=4){c.beginPath();for(let i=0;i<n*2;i++){let a=i*Math.PI/n-Math.PI/2,d=i%2?r*.4:r;c.lineTo(x+Math.cos(a)*d,y+Math.sin(a)*d)}c.closePath();c.fillStyle=col;c.fill()}
function sprout(x:number,y:number,s=1){c.save();c.translate(x,y);c.scale(s,s);line(0,16,0,-7,'#42734b',5);oval(-12,-7,16,8,'#83ae47',.54);oval(12,-13,18,10,'#367858',-.68);oval(0,16,16,4,'#946438');c.restore()}
function bg(a:string,b:string){let g=c.createLinearGradient(0,0,0,1440);g.addColorStop(0,a);g.addColorStop(1,b);rect(0,0,1080,1440,0,g)}
function brand(y:number,col=ink){c.save();rect(425,y-23,46,46,13);c.clip();pic('app-icon',425,y-23,46);c.restore();t('成长森林',560,y,34,col,undefined,700,'center',4)}
function hero(x:number,y:number,w:number){oval(x+w*.5,y+w*.95,w*.39,w*.05,'#59452926');if(o.buddy&&images.buddy)pic('buddy',x,y,w);else sprout(x+w/2,y+w*.56,w/70)}
function strip(y:number){
 if(!stats.length){sprout(540,y+25,2);return}
 stats.forEach(([v,l],i)=>{
  const w=922/stats.length,x=79+(i+.5)*w
  t(v,x,y,68,ink,'Cambria',700,'center',0,w-32);t(l,x,y+65,30,dim)
  if(i)line(79+i*w,y-20,79+i*w,y+74,'#dddbc3',2)
 })
}
function award(k:string,x:number,y:number,s:number,label:string,col=ink){pic(k,x-s/2,y-s/2,s);t(label,x,y+s/2+32,30,col)}
function motto(s:string,y:number,col=ink){t(s,540,y,42,col,'STKaiti',700,'center',0,627);star(196,y,14,'#df9d37');star(884,y,14,'#df9d37')}
function ribbon(y:number,color=ink){
 if(signature)t(signature,540,y,29,color,undefined,600,'center',0,760)
}
function highlight(y:number,lead:string,value:number,unit:string){
 if(!value){t('每一步都值得记住',540,y,55);return}
 t(lead,351,y,49);t(value,661,y-10,108,orange,'Cambria',700,'center',0,210);t(unit,839,y,48)
}
if(d.range==='天'){
// Morning field
bg('#fffae5','#fff5dd');pic('forest-day',0,0,1080,720)
let haze=c.createLinearGradient(0,0,0,435);haze.addColorStop(0,'#fff9e6ef');haze.addColorStop(1,'#fff9e600');rect(0,0,1080,435,0,haze)
brand(65);t(d.start===d.today?'今日成长卡':'成长日记卡',540,172,99,ink,'STXinwei',700,'center',5)
t(d.label+'   ·   星期'+'日一二三四五六'[new Date(d.start).getUTCDay()],540,263,32)
hero(340,306,415);star(318,442,31,'white');star(781,519,25,'white');star(807,477,12)
c.beginPath();c.moveTo(0,663);c.quadraticCurveTo(540,759,1080,663);c.lineTo(1080,780);c.lineTo(0,780);c.fillStyle='#fff9e5';c.fill()
rect(0,725,1080,715,0,'#fff9e5')
pic('headers/growth-watercolor',0,1080,1080,360)
blend(1080,104,'#fff9e5')
highlight(800,d.done?'我完成了':'我尝试了',o.completed?d.done||d.partial:0,d.done?'件事':'次')
if(stats.length){rect(66,884,948,161,58,'#f6e9c6');strip(935)}
if(badges.length){
 const shown=badges.slice(0,3)
 shown.forEach((a,i)=>award(a.id,540+(i-(shown.length-1)/2)*255,1128,120,a.title))
}else{
 sprout(540,1115,2)
 t('小小的努力，慢慢长大',540,1200,35)
}
ribbon(1270);motto(quote,1334)
}else if(d.range==='周'){
// Weekly trail
ink='#204d54';bg('#c8e3ed','#fffcec')
pic('headers/plans-watercolor',-400,159,1930,644)
let fade=c.createLinearGradient(0,24,0,440);fade.addColorStop(0,'#d2edf6');fade.addColorStop(.4,'#e1f1f4');fade.addColorStop(1,'#f7f5ea00');rect(0,0,1080,440,0,fade)
t('一周成长小报',68,110,85,ink,'STXinwei',700,'left',2)
t(d.label,73,205,35,ink,'Cambria',700,'left',0,808)
star(887,103,47);star(955,167,22,'white');star(823,182,14,'#719c88')
hero(500,224,508)
t(d.days?'这一周，我努力了':'这周的新收获',259,369,42);if(d.days){num(d.days,202,504,206,'#bd572a');t('天',324,550,56)}else sprout(252,528,4)
rect(42,739,996,585,55,'#fffef6','#d8dec9')
c.setLineDash([6,10]);line(131,886,949,886,'#bfd1b8',5);c.setLineDash([])
calendar(d).forEach(({state:d},i)=>{let x=132+136*i;t('一二三四五六日'[i],x,802,31);oval(x,886,45,45,d?'#e6f1d9':'#f3f1e7');if(d>=2)sprout(x,886,d===3?1.3:.78);else if(d===1)oval(x,886,20,10,'#77b4c2',-.6);else if(!d)oval(x,886,8,8,'#bebda9');else rect(x-20,866,40,40,20,null,'#c9d4ba')})
strip(1000);line(110,1121,970,1121,'#dbe2d6')
if(badges.length){const a=badges[0];pic(a.id,112,1145,105);t(a.title+(a.id[0]==='A'?'成就':'勋章'),375,1200,35);t(quote,747,1200,36,ink,'STKaiti',700,'center',0,425)}
else motto(quote,1200)
ribbon(1274);brand(1382)
}else if(d.range==='月'){
// Orchard
ink='#344e2b';bg('#ffedbc','#fffaf0')
pic('headers/growth-watercolor',-48,257,1610,537)
blend(257,220,'#ffefc5')
brand(60);t(Number(d.start.slice(5,7))+'月成长画卷',540,168,88,ink,'STXinwei',700,'center',4)
t(d.label,540,252,32)
function tree(x:number,y:number,k:number){c.save();c.translate(x,y);c.scale(k,k)
for(let i=0;i<22;i++){let a=i*2.4,r=170*Math.sqrt(i/22);oval(Math.cos(a)*r,Math.sin(a)*r*.65,84,81,['#90aa49','#b4c957','#75953f','#97b84d'][i%4])}
for(let i=0;i<150;i++){let a=rand()*6.28,r=215*Math.sqrt(rand());oval(Math.cos(a)*r,Math.sin(a)*r*.65,13,6,'#f9ed9059',rand()*3)}
c.fillStyle='#88603b';c.fill(new Path2D('M-65 280 Q-7 264 -26 86 L-124 6 Q-99 10 -24 51 L-5 -62 L15 39 L113 -31 Q96 7 21 76 Q9 260 65 280Z'))
for(let [i,j] of [[-150,54],[45,-98],[-85,-48],[159,-21],[109,83],[-30,119],[-34,-138]].slice(0,d.days>=26?7:d.days>=21?4:d.days>=16?2:0)){oval(i,j,22,23,d.days>=21?'#e86d32':'#ffb3b0');oval(i-6,j-8,6,5,'#ffe3a2');oval(i+8,j-24,13,6,'#346235',-.6)}
c.restore()}
const scale=.53+Math.min(5,Math.floor(Math.max(0,d.days-1)/5))*.08;tree(740,726-280*scale,scale);hero(728,488,290)
t(d.days?'这个月，我努力了':'这月的新收获',263,412,41);if(d.days){num(d.days,228,534,162,orange);t('天',383,568,48)}else sprout(251,550,4)
rect(54,759,972,511,41,'#fffdf6','#e6d6ad')
strip(835)
line(103,952,977,952,'#e9dfca')
for(let i=0;i<7;i++)t('一二三四五六日'[i],126+i*86,994,25,dim)
for(const {day,col,row,state} of calendar(d)){
 const x=126+col*86,y=1038+row*39
 if(state>0)oval(x,y,26,18,['','#d6edf6','#fae6a8','#d8e9b6'][state])
 t(day,x,y,24,state>0?ink:state===0?'#938d79':'#c9c7bc',undefined,state>0?700:400)
}
line(717,996,717,1224,'#e7dbc0')
if(badges.length)award(badges[0].id,866,1084,149,badges[0].title)
else {sprout(859,1078,2.6);t('成长日历',864,1177,35)}
ribbon(1312);motto(quote,1374)
}else{
// Forest keepsake
ink='#184938';bg('#103e35','#29644a')
rect(35,35,1010,1370,45,null,'#e7be71',3);rect(49,49,982,1342,35,null,'#e7be7180',2)
for(let s of [1,-1]){c.save();if(s<0){c.translate(1080,0);c.scale(-1,1)}
for(let i=0;i<7;i++){let x=75+i*21,y=90+Math.pow(i,1.62)*3;oval(x,y,27,10,i%2?'#9db26a':'#639469',i%2?1.45:.1)}
for(let i=0;i<35;i++){let x=91+rand()*192,y=241+rand()*330;star(x,y,4+rand()*11,'#f1d58b99')}
star(291,350,42);star(232,403,19,'#fff9cf');star(346,449,15);c.restore()}
brand(103,'#ffebba');t('我的成长纪念册',540,223,90,'#ffedbc','STXinwei',700,'center',2)
t(d.label,540,306,32,'#ffebbd','Cambria',700,'center',2)
oval(540,541,198,198,'#edc56d');oval(540,541,188,188,'#fff1c7');hero(354,361,372)
rect(77,688,926,603,48,'#fff8e5');rect(93,704,894,571,38,null,'#e0c186')
highlight(789,'我已经努力了',d.days,'天')
strip(913);line(139,1042,941,1042,'#dcc699')
badges.forEach((a,i)=>pic(a.id,482+(i-(badges.length-1)/2)*137,1065,115))
if(!badges.length)sprout(540,1120,2.2)
const counts=o.honors?[d.goals&&d.goals+' 个目标',d.plans&&d.plans+' 枚勋章',d.journeys&&d.journeys+' 段伙伴旅程'].filter(Boolean).join(' · '):''
t(counts||'我还会继续长大！',540,1224,33,ink,undefined,700,'center',0,827)
if(signature){rect(129,624,822,55,26,ink);ribbon(652,'#fff')}
motto(quote,1343,'#ffe8a9')
}
}
