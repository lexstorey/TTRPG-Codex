/* web-v45.2: calendar presets (design/structure step 7, PLAN D16).

   A campaign keeps time on one of three calendars, chosen by the DM:
     golarion — Absalom Reckoning, as the app has always used (unchanged:
                same months, leap rule, weekdays, moon, festivals, epoch)
     harptos  — the Forgotten Realms calendar, Dale Reckoning: twelve months
                of thirty days, five festival days between months, Shieldmeet
                after Midsummer every fourth year, tendays, Selûne
     simple   — "Day N" and nothing else, for settings with no calendar
   state.campaign.calendar holds the id (absent → golarion, so the Shackles
   campaign never moves); state.campaign.calendarStart = { y, m, d } is the
   date of campaign day 1 (absent → the preset's own start).

   The internal day counter (campaign day 1, 2, 3 …) is the one truth; every
   preset only changes how a day is shown and entered. Festival days in
   Harptos are one-day "months" flagged `festival`, which keeps the existing
   month/day arithmetic (03, 08b) and the date pickers working; Shieldmeet is
   a month with 0 days outside leap years, which the arithmetic already
   skips. This file replaces Calendar's core functions with preset-aware
   ones; the Golarion preset reuses the original tables, so its output is
   the same string for string (tools/v4502-check.py compares). */
(()=>{
 const GOLARION_MONTHS=Calendar.MONTHS,GOLARION_WEEKDAYS=Calendar.WEEKDAYS;
 const GOLARION_HOLIDAYS=App.builtInFestivals();
 const M=(name,days,extra={})=>({name,days,...extra});
 const F=name=>M(name,1,{festival:true});
 const HARPTOS_MONTHS=[M('Hammer',30),F('Midwinter'),M('Alturiak',30),M('Ches',30),M('Tarsakh',30),F('Greengrass'),
  M('Mirtul',30),M('Kythorn',30),M('Flamerule',30),F('Midsummer'),M('Shieldmeet',0,{festival:true,leapOnly:true}),M('Eleasis',30),M('Eleint',30),
  F('Highharvestide'),M('Marpenoth',30),M('Uktar',30),F('Feast of the Moon'),M('Nightal',30)];
 const ORD=['First','Second','Third','Fourth','Fifth','Sixth','Seventh','Eighth','Ninth','Tenth'];
 const TENDAY=ORD.map((n,i)=>({name:`${n} day`,abbr:String(i+1)}));
 const h=(id,m,d,name,desc)=>({id,m,d,name,desc,origin:'Faerûn',sea:false});
 const HARPTOS_HOLIDAYS=[
  h('midwinter',1,1,'Midwinter','The year’s turning festival between Hammer and Alturiak: feasts, alliances renewed, and nobles’ courts held.'),
  h('spring-equinox',3,19,'Spring Equinox','Planting rites and the first fairs of the year.'),
  h('greengrass',5,1,'Greengrass','The first flowers are gathered and given; the start of spring’s festivities.'),
  h('summer-solstice',7,20,'Summer Solstice','The longest day.'),
  h('midsummer',9,1,'Midsummer','Feasting, music and courtship on the warmest night of the year.'),
  h('shieldmeet',10,1,'Shieldmeet','Every fourth year: a day of open council, treaties and tournaments.'),
  h('autumn-equinox',12,21,'Autumn Equinox','Harvest rites as the days shorten.'),
  h('highharvestide',13,1,'Highharvestide','The harvest feast; many travel before the winter roads close.'),
  h('feast-of-the-moon',16,1,'Feast of the Moon','The dead and the ancestors are remembered as winter comes.'),
  h('winter-solstice',17,20,'Winter Solstice','The longest night.')];

 const PRESETS={
  golarion:{id:'golarion',label:'Golarion (Absalom Reckoning)',festivalsHint:'Golarion holy days',festivalsTitle:'Golarion Festivals',festivalsNote:'Fixed-date Inner Sea holidays, in order from today. Equinox and harvest festivals move year to year — your GM sets those (or adds them as custom festivals).',yearHint:'The Inner Sea year at a glance',note:"Dates use Golarion's Absalom Reckoning; the moon runs a 29.5-day cycle.",era:'AR',dateLabel:'Pathfinder date',months:GOLARION_MONTHS,weekdays:GOLARION_WEEKDAYS,
   leap:y=>y%8===0,leapDay:(i,y)=>i===1&&y%8===0?1:0,start:{y:CAMPAIGN_EPOCH_YEAR,m:CAMPAIGN_EPOCH_MONTH_INDEX,d:CAMPAIGN_EPOCH_MONTH_DAY},
   // 1 Abadius 4712 AR is a Moonday (03's anchor), wherever day 1 is.
   weekAnchor:()=>({y:CAMPAIGN_EPOCH_YEAR,m:0,d:1}),moon:{name:'Somal',synodic:29.5,full:{y:1,m:0,d:1}},holidays:GOLARION_HOLIDAYS},
  harptos:{id:'harptos',label:'Forgotten Realms (Harptos, Dale Reckoning)',festivalsHint:'Festival days of Faerûn',festivalsTitle:'Festivals of Faerûn',festivalsNote:'The five festival days of Harptos, Shieldmeet in leap years, and the solstices and equinoxes, in order from today. Your GM can add local festivals.',yearHint:'The Harptos year at a glance',note:'Dates use the Calendar of Harptos (Dale Reckoning): twelve months of three tendays, five festival days, Shieldmeet every fourth year; Selûne runs a 30.4-day cycle.',era:'DR',dateLabel:'Harptos date',months:HARPTOS_MONTHS,weekdays:TENDAY,
   leap:y=>y%4===0,leapDay:(i,y)=>HARPTOS_MONTHS[i].leapOnly&&y%4===0?1:0,start:{y:1492,m:0,d:1},tendays:true,
   moon:{name:'Selûne',synodic:30.4375,full:{y:1,m:1,d:1}},holidays:HARPTOS_HOLIDAYS},
  simple:{id:'simple',label:'Simple days (Day 1, Day 2…)',festivalsHint:'',festivalsTitle:'Festivals',festivalsNote:'',yearHint:'',note:'Dates count campaign days.',era:'',dateLabel:'Date',months:[],weekdays:[{name:'Day',abbr:''}],simple:true,
   leap:()=>false,leapDay:()=>0,start:{y:1,m:0,d:1},moon:null,holidays:[]}
 };
 // v45.2.1: more calendars, from Simple Calendar's presets (MIT; the slim
 // data is assets/vendor/simple-calendar/calendars.js, rebuilt and verified
 // by tools/simple-calendar-build.py). Their model maps onto this one:
 // intercalary months are festival months; one that is not "included" stands
 // outside the week; weekdays count days since year zero (Simple Calendar's
 // dateToDays) plus the calendar's first weekday; moons run from a known new
 // moon (its yearly resets are not modelled); yearly notes are holidays.
 const fromSC=c=>{
  const r=c.leap||{},leap=r.rule==='gregorian'?y=>y%4===0&&(y%100!==0||y%400===0):r.rule==='custom'&&r.mod>0?y=>((y%r.mod)+r.mod)%r.mod===0:()=>false;
  const months=c.months.map(m=>({name:m.name,days:m.days,leapExtra:(m.leapDays??m.days)-m.days,festival:!!m.intercalary,inWeek:!m.intercalary||!!m.include,startingWeekday:m.startingWeekday??null}));
  const name=c.label.replace(/ \(.*\)$/,'');
  return {id:c.id,label:c.label,source:'Simple Calendar',era:(c.postfix||'').trim(),prefix:c.prefix||'',postfix:c.postfix||'',dateLabel:`${name} date`,
   months,weekdays:c.weekdays,leap,leapDay:(i,y)=>months[i]&&leap(y)?months[i].leapExtra:0,start:c.start,counted:true,yearZero:c.yearZero||0,firstWeekday:c.firstWeekday||0,
   moon:c.moon?{name:c.moon.name,synodic:c.moon.cycle,new:c.moon.new}:null,
   holidays:(c.holidays||[]).map(x=>({...x,origin:name,sea:false})),
   festivalsHint:`${name} holidays`,festivalsTitle:`${name} holidays`,festivalsNote:`The ${name} holidays from Simple Calendar's preset, in order from today. Your GM can add more.`,
   yearHint:`The ${name} year at a glance`,note:`Dates use the ${c.label} calendar (a preset from Simple Calendar).`};
 };
 (window.SimpleCalendarPresets||[]).forEach(c=>{try{PRESETS[c.id]=fromSC(c);}catch(e){console.warn('Calendar preset skipped',c&&c.id,e);}});
 const ORDER=['golarion','harptos','simple',...Object.keys(PRESETS).filter(k=>k.startsWith('sc-'))];
 const preset=()=>PRESETS[state?.campaign?.calendar]||PRESETS.golarion;
 const start=()=>{const p=preset(),s=state?.campaign?.calendarStart;
  if(!p.simple&&s&&Number.isFinite(+s.y)&&Number.isFinite(+s.m)&&Number.isFinite(+s.d))return {y:Utils.int(s.y),m:Utils.int(s.m),d:Utils.int(s.d)};
  return p.start;};

 Calendar.PRESETS=PRESETS;
 Calendar.presetIds=()=>ORDER.slice();
 Calendar.preset=preset;
 Calendar.start=start;
 Calendar.isSimple=()=>!!preset().simple;
 Calendar.hasMoon=()=>!!preset().moon;
 Calendar.era=()=>preset().era;
 Calendar.dateLabel=()=>preset().dateLabel;
 Calendar.weekLength=()=>preset().simple?7:preset().weekdays.length;
 Object.defineProperty(Calendar,'MONTHS',{configurable:true,get:()=>preset().months});
 Object.defineProperty(Calendar,'WEEKDAYS',{configurable:true,get:()=>preset().weekdays});

 Calendar.isLeapYear=y=>preset().leap(y);
 Calendar.monthDays=(i,y)=>{const m=preset().months[i];return m?m.days+preset().leapDay(i,y):0;};
 Calendar.daysInYear=y=>{const p=preset();if(p.simple)return 365;let t=0;for(let i=0;i<p.months.length;i++)t+=Calendar.monthDays(i,y);return t;};
 // v49.6: the days before each year, counted once for each calendar and kept. Every date used to
 // count them again from year zero, which was most of a phone's wait when the app opened.
 // `inWeek`: only the days that belong to the week. A mistyped year in the millions isn't kept.
 const KEPT_YEARS=20000,yearStarts=new WeakMap();
 const daysBefore=(year,inWeek=false)=>{
  const p=preset();let t=yearStarts.get(p);if(!t)yearStarts.set(p,t={all:[0],week:[0]});
  const list=inWeek?t.week:t.all,want=Math.max(0,Math.ceil(year)||0);
  const inOne=y=>{let n=0;for(let i=0;i<p.months.length;i++)if(!inWeek||p.months[i].inWeek)n+=p.months[i].days+p.leapDay(i,y);return n;};
  for(let y=list.length-1;y<Math.min(want,KEPT_YEARS);y++)list.push(list[y]+inOne(y));
  if(want<list.length)return list[want];
  let n=list[list.length-1];for(let y=list.length-1;y<want;y++)n+=inOne(y);
  return n;
 };
 Calendar.arToAbsolute=function(day,monthIndex,year){
  if(preset().simple)return Utils.int(day);
  let total=daysBefore(year);
  for(let i=0;i<monthIndex;i++)total+=Calendar.monthDays(i,year);
  return total+day;
 };
 Calendar.absoluteToAR=function(absolute){
  const p=preset();
  if(p.simple)return {day:absolute,monthIndex:0,monthName:'',year:0,festival:false};
  // A guess from the length of a year, then on (or back) to the right one.
  let year=Math.max(0,Math.min(KEPT_YEARS,Math.floor(absolute/(Calendar.daysInYear(0)+1)))||0);
  while(year<KEPT_YEARS&&daysBefore(year+1)<absolute)year++;
  while(year>0&&daysBefore(year)>=absolute)year--;
  let remaining=absolute-daysBefore(year);
  while(remaining>Calendar.daysInYear(year)){remaining-=Calendar.daysInYear(year);year++;}
  let monthIndex=0;
  while(remaining>Calendar.monthDays(monthIndex,year)){remaining-=Calendar.monthDays(monthIndex,year);monthIndex++;}
  const m=p.months[monthIndex];
  return {day:remaining,monthIndex,monthName:m.name,year,festival:!!m.festival};
 };
 Calendar.epochAbsolute=()=>{const s=start();return preset().simple?1:Calendar.arToAbsolute(s.d,s.m,s.y);};
 Calendar.campaignDayToAR=d=>Calendar.absoluteToAR(Calendar.epochAbsolute()+(Utils.int(d)-1));
 Calendar.arToCampaignDay=(day,monthIndex,year)=>Calendar.arToAbsolute(Utils.int(day),Utils.int(monthIndex),Utils.int(year))-Calendar.epochAbsolute()+1;

 // Golarion: a 7-day week from a Moonday. Harptos: the tenday restarts each
 // month, and a festival day stands outside it. Simple: plain 7-day rows.
 Calendar.weekdayAnchor=()=>{const p=preset();const a=p.weekAnchor?p.weekAnchor(start()):start();return Calendar.arToAbsolute(a.d,a.m,a.y);};
 Calendar.weekdayIndex=function(campaignDay){
  const p=preset();
  if(p.simple)return ((Utils.int(campaignDay)-1)%7+7)%7;
  if(p.tendays){const d=Calendar.campaignDayToAR(campaignDay);return d.festival?0:(d.day-1)%10;}
  if(p.counted){
   const W=p.weekdays.length||1,d=Calendar.campaignDayToAR(campaignDay),m=p.months[d.monthIndex];
   if(!m||!m.inWeek)return 0;
   if(m.startingWeekday!=null)return ((d.day-1+m.startingWeekday-1)%W+W)%W;
   return ((inWeekDays(d.day,d.monthIndex,d.year)-inWeekDays(1,0,p.yearZero)+p.firstWeekday)%W+W)%W;
  }
  const abs=Calendar.epochAbsolute()+(Utils.int(campaignDay)-1);
  return ((abs-Calendar.weekdayAnchor())%7+7)%7;
 };
 // Days that belong to the week, from year 0 up to and including this day.
 const inWeekDays=(day,monthIndex,year)=>{const p=preset();let t=daysBefore(year,true);
  for(let i=0;i<monthIndex;i++)if(p.months[i].inWeek)t+=Calendar.monthDays(i,year);
  return t+day;};
 Calendar.weekday=function(campaignDay){
  const p=preset();
  if(p.simple)return {name:`Day ${Utils.int(campaignDay)}`,abbr:''};
  if(p.tendays){const d=Calendar.campaignDayToAR(campaignDay);if(d.festival)return {name:d.monthName,abbr:'✦'};}
  if(p.counted){const d=Calendar.campaignDayToAR(campaignDay),m=p.months[d.monthIndex];if(m&&!m.inWeek)return {name:d.monthName,abbr:'✦'};}
  return p.weekdays[Calendar.weekdayIndex(campaignDay)];
 };

 // "14 Sarenith, 4712 AR" · "Midwinter, 1492 DR" · "Day 23"
 // A one-day festival is just its name; a festival week (Greyhawk) keeps the day.
 Calendar.formatMonthDay=function(day,monthIndex){const m=preset().months[monthIndex];return !m?'':m.festival&&Math.max(m.days,m.days+(m.leapExtra||0))<=1?m.name:`${day} ${m.name}`;};
 const yearText=y=>{const p=preset();return p.postfix!==undefined?`${p.prefix||''}${y}${p.postfix}`.trim():`${y} ${p.era}`;};
 Calendar.formatYear=yearText;
 Calendar.formatAR=function(campaignDay){
  if(preset().simple)return `Day ${Utils.int(campaignDay)}`;
  const d=Calendar.campaignDayToAR(campaignDay);
  return `${Calendar.formatMonthDay(d.day,d.monthIndex)}, ${yearText(d.year)}`;
 };
 Calendar.formatARShort=function(campaignDay){
  if(preset().simple)return `Day ${Utils.int(campaignDay)}`;
  const d=Calendar.campaignDayToAR(campaignDay);return Calendar.formatMonthDay(d.day,d.monthIndex);
 };
 // Largest day a month can have (date pickers and festival validation).
 Calendar.maxMonthDays=i=>{const m=preset().months[i];return m?Math.max(m.days,m.days+(m.leapExtra||0),m.days+preset().leapDay(i,8)):31;};

 // Moon: Somal (Golarion) or Selûne (Harptos); none on simple days.
 Object.defineProperty(Calendar,'SYNODIC',{configurable:true,get:()=>preset().moon?.synodic||29.5,set:()=>{}});
 Calendar.moonAge=function(campaignDay){
  const moon=preset().moon;if(!moon)return 0;
  const abs=Calendar.epochAbsolute()+(Utils.int(campaignDay)-1),syn=moon.synodic;
  if(moon.new){const fromNew=((abs-Calendar.arToAbsolute(moon.new.d,moon.new.m,moon.new.y))%syn+syn)%syn;return ((fromNew-syn/2)%syn+syn)%syn;}
  const anchor=Calendar.arToAbsolute(moon.full.d,moon.full.m,moon.full.y);
  return ((abs-anchor)%syn+syn)%syn;
 };
 const phase=Calendar.moonPhase,toFull=Calendar.daysToFullMoon;
 Calendar.moonPhase=d=>preset().moon?phase(d):null;
 Calendar.daysToFullMoon=d=>preset().moon?toFull(d):null;

 // Festivals come from the preset; the DM's hidden and custom ones are kept
 // per campaign as before. A festival on a day that doesn't exist this year
 // (Shieldmeet) moves to the next year that has it.
 App.builtInFestivals=()=>preset().holidays;
 App.allFestivals=function(){
  const hidden=new Set(state.hiddenFestivals||[]);
  const customs=preset().simple?[]:(state.customFestivals||[]).filter(c=>(c.calendar||'golarion')===preset().id).map(c=>({...c,custom:true,m:Utils.int(c.m),d:Utils.int(c.d,1)}));
  return preset().holidays.filter(x=>!hidden.has(x.id)).concat(customs).sort((a,b)=>(a.m-b.m)||(a.d-b.d));
 };
 App.festivalById=id=>App.allFestivals().find(x=>x.id===id)||preset().holidays.find(x=>x.id===id)||(state.customFestivals||[]).find(x=>x.id===id)||null;
 App.holidayOccurrence=function(x,fromDay){
  if(preset().simple)return Infinity;
  let y=Calendar.campaignDayToAR(fromDay).year;
  for(let k=0;k<12;k++,y++){
   if(Calendar.monthDays(x.m,y)<x.d)continue;
   const day=Calendar.arToCampaignDay(x.d,x.m,y);
   if(day>=fromDay)return day;
  }
  return Infinity;
 };
 const upcoming=App.upcomingHolidays;
 App.upcomingHolidays=function(fromDay,count){return preset().simple?[]:upcoming.call(this,fromDay,count).filter(e=>Number.isFinite(e.day));};

 // Settings: the DM picks the calendar and the date of campaign day 1.
 App.setCampaignCalendar=async function(){
  if(!App.isDM())return App.toast('Only the DM (or dev mode) can change the calendar.');
  const id=document.getElementById('calPreset')?.value;
  if(!PRESETS[id])return;
  const c=state.campaign,next={calendar:id};
  if(!PRESETS[id].simple){
   const y=Utils.int(document.getElementById('calStartYear')?.value,PRESETS[id].start.y),m=Utils.int(document.getElementById('calStartMonth')?.value),d=Utils.int(document.getElementById('calStartDay')?.value,1);
   const max=PRESETS[id].months[m]?PRESETS[id].months[m].days+PRESETS[id].leapDay(m,y):0;
   if(d<1||d>max)return App.toast(`That month has ${max} day${max===1?'':'s'} in ${y}.`);
   const def=PRESETS[id].start;next.calendarStart=(y===def.y&&m===def.m&&d===def.d)?null:{y,m,d};
  } else next.calendarStart=null;
  c.calendar=next.calendar;if(next.calendarStart)c.calendarStart=next.calendarStart;else delete c.calendarStart;
  Modal.close();
  await Actions.commit('Changed the calendar',{calendar:PRESETS[id].label});
  App.toast(`The campaign now keeps time on ${PRESETS[id].label}.`);
 };
 // The "Campaign day 1 is" fields for a preset (redrawn when the select changes).
 Forms.campaignCalendarStart=function(id){
  const p=PRESETS[id];if(!p)return '';
  if(p.simple)return '<div class="rule-note compact-rule">Dates show as Day 1, Day 2 and so on. No months, moon or festivals.</div>';
  const ss=id===preset().id?start():p.start;
  return `<div><label>Campaign day 1 is</label><div class="cal-start-row"><input id="calStartDay" type="number" min="1" inputmode="numeric" value="${ss.d}" aria-label="Day">
   <select id="calStartMonth" aria-label="Month">${p.months.map((m,i)=>`<option value="${i}"${i===ss.m?' selected':''}>${Utils.esc(m.name)}</option>`).join('')}</select>
   <input id="calStartYear" type="number" inputmode="numeric" value="${ss.y}" aria-label="Year"></div></div>`;
 };
 Forms.campaignCalendar=function(){
  if(!App.isDM())return App.toast('Only the DM (or dev mode) can change the calendar.');
  const cur=preset();
  const opt=id=>`<option value="${id}"${id===cur.id?' selected':''}>${Utils.esc(PRESETS[id].label)}</option>`;
  const more=ORDER.filter(id=>PRESETS[id].source);
  const opts=ORDER.filter(id=>!PRESETS[id].source).map(opt).join('')+(more.length?`<optgroup label="More settings (from Simple Calendar)">${more.map(opt).join('')}</optgroup>`:'');
  Modal.open('Calendar',`<div class="form-grid">
   <div><label>Calendar</label><select id="calPreset" onchange="document.getElementById('calStartFields').innerHTML=Forms.campaignCalendarStart(this.value)">${opts}</select></div>
   <div id="calStartFields">${Forms.campaignCalendarStart(cur.id)}</div>
   <div class="rule-note compact-rule">The campaign's day count (today is day ${Utils.int(state.campaign.currentDay)}) never changes; only how dates are shown and entered. Custom festivals belong to the calendar they were made in.</div>
  </div><div class="form-actions"><button class="button primary" onclick="App.setCampaignCalendar()">Save</button><button class="button secondary" onclick="Modal.close()">Cancel</button></div>`);
 };

 const upgrade=Store.upgradeState.bind(Store);
 Store.upgradeState=function(target){
  upgrade(target);
  const c=target.campaign||(target.campaign={});
  // An id this build doesn't know (a preset whose data didn't load) is kept,
  // so the campaign's choice is never overwritten; it displays as Golarion.
  if(typeof c.calendar!=='string'||!c.calendar)c.calendar='golarion';
  const s=c.calendarStart;
  if(s&&!(s&&typeof s==='object'&&['y','m','d'].every(k=>Number.isFinite(+s[k]))))delete c.calendarStart;
 };
})();
