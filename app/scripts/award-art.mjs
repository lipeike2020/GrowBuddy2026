import sharp from 'sharp';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const out=fileURLToPath(new URL('../public/assets/',import.meta.url));
const palettes={
 gold:['fffab2','ffce48','e37c13'],cream:['ffffff','fff7d6','e3b872'],
 green:['d3f369','78be47','1e7041'],blue:['78e6ff','268bcc','194884'],
 red:['ffba71','ff644c','bd2931'],pink:['ffcfed','fa72ac','ac3574'],
 black:['767b80','3a3542','201723'],wood:['ffe59e','edaf59','b56327'],
 orange:['ffda68','ff9133','cb4220'],mint:['9fefda','38c6aa','157970']
};
const defs=Object.entries(palettes).map(([id,[a,b,c]])=>
 '<linearGradient id="'+id+'" x2=".35" y2="1"><stop stop-color="#'+a+'"/><stop offset=".55" stop-color="#'+b+'"/><stop offset="1" stop-color="#'+c+'"/></linearGradient>').join('');
const paint=c=>c==='none'||c.startsWith('#')?c:'url(#'+c+')';
const p=(d,c='none',w=4)=>`<path d="${d}" fill="${paint(c)}" stroke-width="${w}"/>`;
const e=(x,y,r,h,c,w=4)=>`<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${h}" fill="${paint(c)}" stroke-width="${w}"/>`;
const box=(x,y,w,h,r,c)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${paint(c)}"/>`;
const g=(transform,s)=>`<g transform="${transform}">${s}</g>`;
const shine=(x,y)=>g('rotate(-38 '+x+' '+y+')',e(x,y,11,5,'#fff9dc',0));
const star=(x,y,r)=>g('translate('+x+' '+y+') scale('+r/10+')',p('M0-12 Q2-2 10 0 Q2 2 0 12 Q-2 2-10 0 Q-2-2 0-12','gold',2));
const art={
 ping:g('rotate(35)',box(-12,12,24,66,7,'wood')+box(-6,30,12,44,4,'gold')+p('M-29 29 C-80-15-42-77 0-73 C46-75 75-14 29 29Z','wood')+p('M-30 18 C-68-26-38-72 0-73 C46-75 64-20 30 18Z','red')+shine(-31,-43))+e(46,31,24,24,'cream')+shine(40,23),
 shuttle:g('rotate(32)',p('M-23 39 L-66-54 Q-52-78-31-61 Q-18-84 0-65 Q19-84 32-61 Q55-76 65-54 L23 39Z','cream')+p('M-31-61L-11 30M0-65V30M32-61L11 30','none',3)+p('M-41-1Q0-16 41-1L36 11Q0-1-36 11Z','gold',3)+e(0,40,27,31,'cream')+box(-29,23,58,16,6,'green')),
 ball:g('rotate(-23)',e(0,0,69,69,'orange')+p('M-69 0H69M0-69V69M-43-53Q11 0-43 53M43-53Q-11 0 43 53','none',6)+shine(-27,-41)+e(-39,-30,4,4,'cream',0)),
 dance:g('rotate(13)',p('M-20-73Q0-48 20-73L39-64Q26-33 25-5Q54 3 75 31Q69 54 43 43Q30 66 6 54Q-10 69-31 51Q-53 60-74 34Q-51 7-25-5Q-22-32-39-64Z','pink')+p('M-26-10H26L28 2H-28Z','gold')+p('M-30 49Q-24 23-11 11M43 43Q32 20 17 10M5 52L1 17','none',3)+p('M0-6Q-39-33-24 9L0-3Q39 26 24-17Z','cream',3)+e(0,-5,7,7,'gold',2))+star(59,-35,12)+star(-56,-12,8),
 go:box(-63,-63,126,132,12,'wood')+box(-63,-68,126,128,12,'gold')+[-48,-24,0,24,48].map(x=>p('M'+x+' -50V46 M-48 '+(x-2)+'H48','none',2)).join('')+[[0,-26,'black'],[-24,-2,'cream'],[24,-2,'black'],[0,22,'cream'],[46,44,'black'],[-44,44,'cream']].map(([x,y,c],i)=>e(x,y,i>3?21:13,i>3?18:12,c,2)+e(x-4,y-5,5,2,'#ffffff',0)).join(''),
 pull:p('M-63 26V-40H63V26','none',10)+box(-81,-49,162,14,7,'blue')+p('M-23 31Q-70 10-50-39L-36-37Q-45-3-15 4H15Q45-3 36-37L50-39Q70 10 23 31','wood')+p('M-23 2H23L38 12L31 35L22 31L20 63H-20L-22 31L-31 35L-38 12Z','mint')+e(0,-13,33,34,'cream')+p('M-32-14Q-40-62 5-51Q42-57 32-13Q17-16 8-33Q-3-14-32-14Z','wood')+[-1,1].map(i=>box(i*45-10,-57,20,26,8,'cream')+e(i*13,-8,3,5,'black',1)).join('')+p('M-7 1Q0 9 7 1','none',3)+star(0,40,9),
 brush:box(-64,-47,102,112,8,'cream')+box(-70,-54,114,15,7,'wood')+p('M-42-9Q-8-45 4-16Q13-3-21 17Q-43 40 15 33Q-55 64-41 18Q-34 8-14-11Z','black',2)+g('rotate(40) translate(12 -13)',box(-9,-87,18,102,8,'wood')+box(-12,-4,24,20,4,'black')+p('M-9 15Q-23 32-9 53L-20 70Q30 48 9 15Z','cream')+p('M-11 44Q-4 46 10 34Q7 57-20 70L-9 53Z','black',2)),
 code:box(-65,-58,130,102,12,'wood')+box(-57,-50,114,83,7,'blue')+p('M-64 41H64L79 56Q81 67 67 67H-67Q-81 67-79 56Z','cream')+box(-17,48,34,8,3,'gold')+'<g stroke="#fff6c6">'+p('M-25-26L-44-9L-25 8M25-26L44-9L25 8M9-32L-9 15','none',9)+'</g>'+star(58,-52,13),
 rope:'<g stroke="#633411">'+p('M-44 27C-126-93 126-93 44 27','none',16)+'</g><g stroke="#ffbc44">'+p('M-44 27C-126-93 126-93 44 27','none',9)+'</g>'+[-1,1].map(i=>g('scale('+i+' 1) rotate(-23 44 26)',box(31,10,26,70,10,'green')+box(29,12,30,14,6,'cream')+p('M38 37V62','none',2))).join('')+star(0,-6,21),
 read:p('M-70-25Q-40-37 0-11Q36-37 70-25V60Q32 48 0 70Q-32 48-70 60Z','blue')+p('M-62-35Q-29-36 0-14Q29-36 62-35V45Q28 43 0 60Q-26 43-62 45Z','cream')+p('M0-14V60M-49-12L-14 0M-49 7L-14 19M49-12L14 0M49 7L14 19','none',3)+p('M-56-57Q-35-43-15-42M56-57Q35-43 15-42M-30-75L-14-59M30-75L14-59','none',7)+star(0,-70,11)
};

const leaf=p('M0 0Q-40-12-13-61Q17-34 0 0Z','green',2.8)+p('M0 0Q-11-26-12-46','#fff595',1);
function wreath(color){
 const branch=[[-20,117,-52],[-46,111,-44],[-73,96,-28],[-94,73,-14],[-104,43,7]].map(([x,y,r])=>g('translate('+x+' '+y+') rotate('+r+')',leaf.replace('green',color))).join('');
 return branch+g('scale(-1 1)',branch)+star(0,101,16);
}
function medal(color){
 const tail=p('M-28 50L-95 111L-55 107L-39 124L-2 67Z',color)+p('M-44 64L-80 108L-70 107L-35 66Z','gold',1);
 return tail+g('scale(-1 1)',tail)+e(0,-16,104,104,'gold')+e(0,-16,94,94,'cream',2)+e(0,-16,88,88,'gold',3)+e(0,-16,82,82,'cream',0);
}
const report=[];
for(const [i,[key,artwork]] of Object.entries(art).entries()){
 for(const type of i<8?['A','M']:['A']){
  const color=['green','green','green','orange','blue','green','blue','mint','green','blue'][i];
  const design=type==='A'?wreath(color)+g('translate(0 -28) scale(1.09)',artwork)+star(82,-76,10)+star(-80,-53,7):medal(color)+g('translate(0 -16) scale(.86)',artwork);
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="-133 -133 266 266"><defs>${defs}</defs><g stroke="#683614" stroke-linecap="round" stroke-linejoin="round">${design}</g></svg>`;
  const file=type+(21+i)+'.webp';
  const info=await sharp(Buffer.from(svg)).resize(256).webp({quality:92}).toFile(path.join(out,file));
  report.push({source:'scripts/award-art.mjs#'+key,file,bytes:info.size});
 }
}
export default report;
