global.window=global;const fs=require('fs'),vm=require('vm');const T=require('three');global.THREE=T;
for(const f of ['dog','data','life'])vm.runInThisContext(fs.readFileSync(__dirname+'/../classic/'+f+'.js','utf8'));
vm.runInThisContext(`
let now=new Date(2026,11,23,8).getTime();const real=Date.now;Date.now=()=>now;
const s=Life.create({name:'Uji',sex:'betina',coat:'abu',eyeR:'biru',eyeL:'cokelat',pace:1},now);
console.log('porsi 8mg',Life.portion(s),'g x3');
let slept=0,N=0;for(let i=0;i<24*6;i++){now+=6e5;Life.tick(s,now,true);if(s.tidur)slept++;N++;if(s.n.makan<20)s.n.makan=90;if(s.n.pipis>80)s.n.pipis=0;}
console.log('tidur puppy jam/hari',(slept/N*24).toFixed(1));
now+=3*Life.D;const ev=Life.tick(s,now,false);console.log('pergi 3 hari',ev.map(e=>e.k+(e.c||'')).join(),JSON.stringify(s.n),s.mess.length);
// latihan setiap hari selama 5 bulan
const o=s.skill;const seen=[];for(let d=0;d<420;d++){now+=Life.D;Life.tick(s,now,true);for(const k of ['duduk','panggil'])for(let r=0;r<6;r++)if(Math.random()<Life.obey(s,k,{lure:r<3}))Life.learn(s,k,1.6);if(d%60==0)seen.push([Life.months(s).toFixed(1),Life.weight(s).toFixed(1)+'kg',Life.portion(s)+'g','duduk '+s.skill.duduk.toFixed(0),'patuh '+Life.obey(s,'duduk').toFixed(2),'panggil '+s.skill.panggil.toFixed(0),'patuh '+Life.obey(s,'panggil').toFixed(2)].join(' '))}
console.log(seen.join('\\n'));console.log(s.log.length,s.log.filter(l=>l.k=='penting').length);
`);
