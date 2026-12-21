const assert=require('node:assert/strict');
const A=require('../app/src/main/assets/astronomy.js');
const P=require('../app/src/main/assets/planner.js');
const start=new Date('2026-03-20T12:00:00Z');
const p=P.build(A,0,0,start);
assert(p.dark.length>0);assert(p.moonFraction>=0&&p.moonFraction<=1);
for(const x of [...p.dark,...p.targets.flatMap(t=>t.windows)])assert(x.start>=+start&&x.end<=+start+86400000&&x.end>x.start);
function altitude(id,time){const t=new Date(time),o=new A.Observer(0,0,0),eq=A.Equator(id,t,o,true,true);return A.Horizon(t,o,eq.ra,eq.dec,'normal').altitude;}
for(const target of p.targets){if(!target.best){assert.equal(target.windows.length,0);continue;}assert(altitude('Sun',target.best.time)<=-6);assert(altitude(target.id,target.best.time)>=20);assert(target.windows.some(x=>target.best.time>=x.start&&target.best.time<=x.end));}
assert.equal(P.build(A,89,0,new Date('2026-06-21T00:00:00Z')).dark.length,0);
const polar=P.build(A,89,0,new Date('2026-12-21T00:00:00Z'));assert.equal(polar.dark.length,1);assert.equal(polar.dark[0].end-polar.dark[0].start,86400000);
assert.throws(()=>P.build(A,91,0,start));
console.log('PASS: planner time bounds, physical visibility thresholds, polar day/night and invalid coordinates.');

const night=Date.parse('2026-03-20T00:00:00Z'),day=Date.parse('2026-03-20T12:00:00Z');
const hints=P.weatherHints(A,0,0,[[night,20,10,10000],[night+3600000,85,70,1000],[night+7200000,-1,10,10000],[day,10,10,10000],[night-3600000,0,0,10000]],night);
assert.equal(hints.length,4);assert.equal(hints[0].clear,true);assert(hints[0].sun<-12);
assert.equal(hints[1].label,'天气模型不理想');assert.equal(hints[2].label,'天气数据不足');
assert.equal(hints[3].label,'天光较亮');assert.equal(hints[3].clear,false);
assert.throws(()=>P.weatherHints(A,91,0,[],night));
console.log('PASS: weather hints use actual Sun altitude, known forecast fields and future samples only.');

for(const date of ['2026-09-22T00:00:00Z','2026-12-30T12:00:00Z','2024-02-29T23:59:00Z']){
 const start=new Date(date),calendar=P.moonCalendar(A,start);
 assert.equal(calendar.events.length,8);assert(calendar.fraction>=0&&calendar.fraction<=1);
 let previous=+start,quarter=null;
 for(const event of calendar.events){assert(event.time>previous);if(quarter!==null){assert.equal(event.quarter,(quarter+1)%4);assert(event.time-previous>5*86400000&&event.time-previous<9*86400000);}const error=((A.MoonPhase(new Date(event.time))-event.quarter*90+540)%360)-180;assert(Math.abs(error)<0.001);previous=event.time;quarter=event.quarter;}
}
assert.throws(()=>P.moonCalendar(A,new Date('invalid')));assert.throws(()=>P.moonCalendar(A,new Date(),100));
console.log('PASS: lunar event sequence, phase angles, year rollover, leap day and input bounds.');

const moonTrack=P.altitudeTrack(A,0,0,start,{en:'Moon'});
assert.equal(moonTrack.length,49);assert.equal(moonTrack.at(-1).time,+start+86400000);
for(const sample of moonTrack)assert.equal(sample.alt,altitude('Moon',sample.time));
const equatorTrack=P.altitudeTrack(A,0,0,start,{eq:[1,0,0]});
assert(Math.min(...equatorTrack.map(s=>s.alt))<-85&&Math.max(...equatorTrack.map(s=>s.alt))>85);

const daytime={alt:80,sun:10},low={alt:19.9,sun:-20},edge={alt:20,sun:-6},bright={alt:60,sun:-5.9};
assert.equal(P.nightPeak([daytime,low,bright]),null);
assert.equal(P.nightPeak([daytime,low,edge,bright]),edge);
assert.equal(P.nightPeak([edge,{alt:35,sun:-10}]).alt,35);
for(const sample of moonTrack)assert.equal(sample.sun,altitude('Sun',sample.time));

assert(p.moonBelowDark.length);
for(let i=0;i<144;i++){
 const time=+start+(i+.5)*600000;
 assert.equal(p.moonBelowDark.some(w=>w.start<=time&&time<w.end),altitude('Sun',time)<=-18&&altitude('Moon',time)<0);
}
assert.deepEqual(P.build(A,89,0,new Date('2026-06-21T00:00:00Z')).moonBelowDark,[]);

const saved=P.savedTargetPlan(A,0,0,new Date('2026-09-22T12:00:00Z'),{eq:[1,0,0]});
assert(saved.best.alt>80);assert(saved.best.sun<=-18);
assert(saved.windows.some(w=>w.start<=saved.best.time&&saved.best.time<w.end));
assert.deepEqual(P.savedTargetPlan(A,89,0,new Date('2026-06-21T12:00:00Z'),{eq:[0,0,1]}),{windows:[],best:null});

const batchStart=new Date('2026-09-22T12:00:00Z'),batch=P.savedTargetPlans(A,0,0,batchStart,[{eq:[0,0,1]},{eq:[1,0,0]}]);
assert.deepEqual(batch[0],{windows:[],best:null});assert.deepEqual(batch[1],saved);

let filteredCount=0,originalCount=0;
for(let day=1;day<=14;day+=2){
 const t=Date.UTC(2026,11,day,12),obj={eq:[1,0,0]},base=P.savedTargetPlan(A,0,0,t,obj);
 const filtered=P.savedTargetPlan(A,0,0,t,obj,true);
 for(let i=0;i<144;i++){
  const instant=t+(i+.5)*600000,has=plan=>plan.windows.some(w=>w.start<=instant&&instant<w.end);
  originalCount+=Number(has(base));filteredCount+=Number(has(filtered));
  assert.equal(has(filtered),has(base)&&altitude('Moon',instant)<0);
 }
}
assert(filteredCount>0&&filteredCount<originalCount);

assert.deepEqual(P.overlapWindows([{start:0,end:20},{start:30,end:50}],
 [{start:5,end:10},{start:20,end:30},{start:40,end:60}]),[{start:5,end:10},{start:40,end:50}]);
assert.deepEqual(P.overlapWindows([],[{start:0,end:10}]),[]);
