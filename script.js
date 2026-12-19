;(function(){
'use strict';
const $ = id => document.getElementById(id)
const days = ['Понедельник','Вторник','Среда','Четверг','Пятница','Суббота','Воскресенье']
const slots = ['08:00','08:50','09:40','10:35','11:25','12:15','13:05']
const starts = slots.map(t => Number(t.slice(0,2))*60 + Number(t.slice(3)))
const hhmm = n => [Math.floor(n/60),n%60].map(x=>String(x).padStart(2,'0')).join(':')
const interval = i => slots[i]+' – '+hhmm(starts[i]+45)
const base = [
  'Қ.тарих|25;Биология|1;Шетел тілі|42/21;География|15;Информ ЖИ|2/42;Шетел тілі (т)|21;Қазақ тілі (т)|10',
  'БӨД|22;Алгебра АБ|15;Орыс тілі мен әдебиеті|13;Қазақ тілі|10;Химия|18;Қ.тарих|8;Шетел тілі|20',
  'Биология|4;Д/ш|;Қазақ тілі|10;Алгебра АБ|15;Шетел тілі|;Химия|22',
  'Орыс тілі (т)|13;Д.тарих|8;Д/ш|;Алгебра АБ|15;Қазақ әдебиеті|10;География|8;ЗТ|10',
  'Д/ш|;Орыс тілі мен әдебиеті|13;Геометрия|15;Қазақ әдебиеті|11;Д.тарих|8;Шетел тілі|21'
].map(s=>s.split(';').map(x=>x.split('|')))
function decode(data) {
  return base.map((fallback,d)=>Array.isArray(data?.[d]) ? data[d].slice(0,7).map(x=>[
    String(x?.subject ?? x?.[0] ?? '').trim().slice(0,70),
    String(x?.room ?? x?.[1] ?? '').trim().slice(0,20)
  ]).filter(x=>x[0]) : fallback)
}
let week=base
try {week=decode(JSON.parse(localStorage.getItem('classSchedule')))} catch {}
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const dayMs=86400000
const now=()=>Date.now()+5*3600000
const dayNum=()=>Math.floor(now()/dayMs)
const weekday=n=>(n+3)%7
const dateLabel=new Intl.DateTimeFormat('ru',{day:'numeric',month:'long',timeZone:'UTC'})
let today=dayNum(), selected=today, future=false, lastList='', lastStatus='', lastMinute=-1
function show(id,value){
  if($(id).textContent!==value) $(id).textContent=value
}
function enter(el,x=0){
  if(!reduced.matches && el.animate) el.animate([{opacity:0,transform:'translate('+x+'px,6px)'},{opacity:1,transform:'none'}],{duration:290,easing:'ease-out'})
}
const room=x=>x?.[1] && x[1]!=='—'?'Кабинет '+x[1]:''
function render(direction=0){
  const stamp=now()
  const n=Math.floor(stamp/dayMs)
  if(today!==n){if(selected===today) selected=n; today=n}
  const m=Math.floor(stamp/60000)%1440
  lastMinute=Math.floor(stamp/60000)
  const d=weekday(selected), lessons=week[d]||[], live=selected===today
  show('clock',hhmm(m))
  for(const [k,b] of Array.from($('week').children).entries()){
    b.setAttribute('aria-pressed',k===d)
    b.className=selected-d+k===today?'today':''
  }
  $('date').replaceChildren(days[d],node('small',dateLabel.format(selected*dayMs)))
  const i=lessons.findIndex((_,i)=>m<starts[i]+45)
  let name='отдых;)', place='', range='', timer='', next=-1
  if(lessons.length && !live){
    name=lessons[0][0];place=room(lessons[0]);range=interval(0);next=1
  }else if(lessons.length && i>=0 && m>=480){
    if(m<starts[i]){
      name='Перемена';range=hhmm(starts[i-1]+45)+' – '+slots[i]
      timer='До урока '+(starts[i]-m)+' мин';next=i
    }else{
      name=lessons[i][0];place=room(lessons[i]);range=interval(i)
      timer='Осталось '+(starts[i]+45-m)+' мин';next=i+1
    }
  }
  show('subject',name);show('room',place);show('range',range);show('left',timer)
  const after=lessons[next]
  $('later').hidden=!after
  if(after){
    show('after',after[0])
    show('details',[interval(next),room(after)].filter(Boolean).join(' · '))
  }
  const status=JSON.stringify([selected,name,range,place,after])
  if(status!==lastStatus){enter($('hero'),direction*12);if(after) enter($('later'),direction*12);lastStatus=status}
  if(direction) enter($('date'),direction*12)
  const states=lessons.map((_,k)=>!live?'':m>=starts[k]+45?'past':m>=starts[k]?'current':'')
  const key=JSON.stringify([selected,lessons,future,states])
  if(lastList===key) return
  lastList=key
  const list=$('list')
  list.replaceChildren()
  list.dataset.empty=lessons.length?'На сегодня всё':d>4?'Выходной':'Уроков нет'
  lessons.forEach((lesson,k)=>{
    if(future && states[k]==='past') return
    const row=node('div',''), info=node('div',lesson[0])
    row.className='row '+states[k]
    info.append(node('p',room(lesson)))
    row.append(node('b',k+1),info,node('time',interval(k)))
    list.append(row)
  })
  enter(list,direction*16)
}
function node(tag,text){
  const el=document.createElement(tag)
  el.textContent=text
  return el
}
days.forEach((day,k)=>{
  const button=node('button',['Пн','Вт','Ср','Чт','Пт','Сб','Вс'][k])
  button.setAttribute('aria-label',day)
  button.onclick=()=>{
    const shift=k-weekday(selected)
    if(shift){selected+=shift;render(Math.sign(shift))}
  }
  $('week').append(button)
})
$('prev').onclick=()=>{selected--;render(-1)}
$('next').onclick=()=>{selected++;render(1)}
$('date').onclick=()=>{selected=dayNum();render()}
for(const id of ['all','future']) $(id).onclick=()=>{
  future=id==='future'
  $('all').setAttribute('aria-pressed',!future)
  $('future').setAttribute('aria-pressed',future)
  render()
}
function tick(){if(Math.floor(now()/60000)!==lastMinute) render()}
render()
setInterval(tick,1000)
document.addEventListener('visibilitychange',tick)

let db,ref,ready=false,syncError='',original
function loadSDK(part){
  return new Promise((resolve,reject)=>{
    const s=document.createElement('script')
    s.src='https://www.gstatic.com/firebasejs/10.12.2/firebase-'+part+'-compat.js'
    s.onload=resolve
    s.onerror=()=>reject(new Error('Не удалось загрузить Firebase'))
    document.head.append(s)
  })
}
function failed(e){
  ready=false
  syncError=e.code||e.message
  if($('modal').open) show('error',syncError)
}
async function sync(){
  await loadSDK('app')
  await loadSDK('firestore')
  firebase.initializeApp({
    apiKey:'AIzaSyAG5m9YsaGB-BqVx21dULyY8OemUZvg4FA',
    authDomain:'rosp-1.firebaseapp.com',
    projectId:'rosp-1',
    appId:'1:200865517816:web:169b6f7be2b1cbabd06b0d'
  })
  db=firebase.firestore()
  ref=db.collection('schedule').doc('main')
  ref.onSnapshot({includeMetadataChanges:true},snap=>{
    if(snap.metadata.hasPendingWrites || (snap.metadata.fromCache && !snap.exists)) return
    if(snap.exists && !snap.data().days) return failed(new Error('Не найдено поле days'))
    if(snap.exists) week=decode(snap.data().days)
    ready=true
    syncError=''
    try{localStorage.setItem('classSchedule',JSON.stringify(week))}catch{}
    render()
  },failed)
}
sync().catch(failed)
days.slice(0,5).forEach((s,i)=>$('weekday').add(new Option(s,i)))
$('edit').onclick=()=>{
  $('login').hidden=false
  $('editor').hidden=true
  $('pin').value=''
  show('error','')
  $('modal').showModal()
  $('pin').focus()
}
$('close').onclick=()=>$('modal').close()
$('login').onsubmit=e=>{
  e.preventDefault()
  if($('pin').value!=='7337') return show('error','Неверный PIN')
  $('pin').value=''
  $('editor').hidden=false
  $('login').hidden=true
  $('weekday').value=weekday(selected)<5?weekday(selected):0
  fields()
}
$('weekday').onchange=fields
function fields(){
  show('error',syncError)
  const data=week[$('weekday').value]
  original=JSON.stringify(data)
  $('rows').replaceChildren()
  slots.forEach((t,i)=>{
    const label=node('div',i+1)
    for(const k of [0,1]){
      const input=document.createElement('input')
      input.placeholder=k?'Каб.':'Предмет'
      input.setAttribute('aria-label',input.placeholder+' '+t)
      input.maxLength=k?20:70
      const val=data[i]?.[k]
      input.value=val && val!=='—'?val:''
      label.append(input)
    }
    $('rows').append(label)
  })
}
$('editor').onsubmit=async e=>{
  e.preventDefault()
  if(!ready||navigator.onLine===false){
    return show('error',syncError||'Нет связи с базой. Оставь редактор открытым и повтори сохранение после подключения.')
  }
  const d=Number($('weekday').value)
  const before=original
  const lessons=Array.from($('rows').children,row=>{
    const [subject,room]=Array.from(row.children,x=>x.value.trim())
    return {subject,room:room||'—'}
  })
  while(lessons.length&&!lessons.at(-1).subject) lessons.pop()
  if(!lessons.length||lessons.some(x=>!x.subject)) return show('error','Заполни предметы по порядку.')
  show('error','')
  const form=$('editor')
  form.inert=true
  $('close').disabled=true
  $('modal').oncancel=ev=>ev.preventDefault()
  show('save','Сохраняю…')
  try{
    await db.runTransaction(async tx=>{
      const snap=await tx.get(ref)
      const current=snap.exists?decode(snap.data().days):week
      if(JSON.stringify(current[d])!==before) throw new Error('Этот день уже изменили. Открой редактор заново.')
      const updatedAt=firebase.firestore.FieldValue.serverTimestamp()
      if(snap.exists) tx.set(ref,{days:{[d]:lessons},updatedAt},{merge:true})
      else{
        const days={5:[],6:[]}
        week.forEach((list,i)=>days[i]=list.map(([subject,room])=>({subject,room:room||'—'})))
        days[d]=lessons
        tx.set(ref,{days,updatedAt})
      }
    })
    $('modal').close()
  }catch(err){show('error',err.code||err.message)}
  finally{
    $('modal').oncancel=null
    $('close').disabled=false
    form.inert=false
    show('save','Сохранить')
  }
}

const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d')
let mode='',frame,particles=[],last=0
function resize(){
  if(!ctx)return
  const scale=Math.min(window.devicePixelRatio||1,2)
  canvas.width=innerWidth*scale
  canvas.height=innerHeight*scale
  ctx.setTransform(scale,0,0,scale,0,0)
}
resize()
addEventListener('resize',resize)
function draw(t){
  const dt=Math.min(.05,(t-last)/1000)
  last=t
  ctx.clearRect(0,0,innerWidth,innerHeight)
  const snow=mode==='snow'
  ctx.fillStyle='#ffffffbf'
  ctx.strokeStyle='#c8f5ff99'
  for(const p of particles){
    p.y+=dt*(snow?25:380)*p.r
    p.x+=dt*(snow?16*Math.sin(p.y/40):-65)
    if(p.y>innerHeight+10){p.y=-20;p.x=Math.random()*innerWidth}
    if(p.x<0)p.x+=innerWidth
    ctx.beginPath()
    if(snow){ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill()}
    else{ctx.moveTo(p.x,p.y);ctx.lineTo(p.x-2,p.y+12);ctx.stroke()}
  }
  frame=requestAnimationFrame(draw)
}
function motion(){
  if(!ctx)return
  cancelAnimationFrame(frame)
  ctx.clearRect(0,0,innerWidth,innerHeight)
  if(!mode||reduced.matches)return
  particles=Array.from({length:90},()=>({x:Math.random()*innerWidth,y:Math.random()*innerHeight,r:1+Math.random()*1.8}))
  frame=requestAnimationFrame(draw)
}
reduced.onchange=motion
async function weather(){
  try{
    const res=await fetch('https://api.open-meteo.com/v1/forecast?latitude=42.3417&longitude=69.5901&current=temperature_2m,weather_code,is_day&timezone=Asia%2FAlmaty')
    const {temperature_2m,weather_code:c,is_day}= (await res.json()).current
    const next=[71,73,75,77,85,86].includes(c)?'snow':c>=51?'rain':''
    const icon=next==='snow'?'❄️':next?'🌧️':c===0?(is_day?'☀️':'🌙'):'☁️'
    show('temp',icon+' '+Math.round(temperature_2m)+'°')
    document.body.classList.toggle('night',!is_day)
    document.body.classList.toggle('sunny',c===0)
    document.body.dataset.weather=next||'clouds'
    if(next!==mode){mode=next;motion()}
  }catch{}
}
document.body.classList.toggle('night',now()%dayMs<21600000||now()%dayMs>=72000000)
weather()
setInterval(weather,900000)

})();
