
import { initializeApp } from
  "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";

import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

// FIREBASE
const firebaseConfig = {
  apiKey: "AIzaSyAG5m9YsaGB-BqVx21dULyY8OemUZvg4FA",
  authDomain: "rosp-1.firebaseapp.com",
  projectId: "rosp-1",
  storageBucket: "rosp-1.firebasestorage.app",
  messagingSenderId: "200865517816",
  appId: "1:200865517816:web:169b6f7be2b1cbabd06b0d",
  measurementId: "G-KCDJJPJCFV"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const scheduleRef = doc(db, "schedule", "main");

const PIN = "7337";
const TIMEZONE = "Asia/Almaty";

const DAYS = [
  "Воскресенье",
  "Понедельник",
  "Вторник",
  "Среда",
  "Четверг",
  "Пятница",
  "Суббота"
];

const TIMES = [
  ["08:00","08:45"],
  ["08:50","09:35"],
  ["09:40","10:25"],
  ["10:35","11:20"],
  ["11:25","12:10"],
  ["12:15","13:00"],
  ["13:05","13:50"]
];

const initialSchedule = {
  1: [
    ["Қ.тарих","25"],
    ["Биология","1"],
    ["Шетел тілі","42/21"],
    ["География","15"],
    ["Информ ЖИ","2/42"],
    ["Шетел тілі (т)","21"],
    ["Қазақ тілі (т)","10"]
  ],
  2: [
    ["БӨД","22"],
    ["Алгебра АБ","15"],
    ["Орыс тілі мен әдебиеті","13"],
    ["Қазақ тілі","10"],
    ["Химия","18"],
    ["Қ.тарих","8"],
    ["Шетел тілі","20"]
  ],
  3: [
    ["Биология","4"],
    ["Д/ш",""],
    ["Қазақ тілі","10"],
    ["Алгебра АБ","15"],
    ["Шетел тілі",""],
    ["Химия","22"]
  ],
  4: [
    ["Орыс тілі (т)","13"],
    ["Д.тарих","8"],
    ["Д/ш",""],
    ["Алгебра АБ","15"],
    ["Қазақ әдебиеті","10"],
    ["География","8"],
    ["ЗТ","10"]
  ],
  5: [
    ["Д/ш",""],
    ["Орыс тілі мен әдебиеті","13"],
    ["Геометрия","15"],
    ["Қазақ әдебиеті","11"],
    ["Д.тарих","8"],
    ["Шетел тілі","21"]
  ]
};

let schedule = structuredClone(initialSchedule);
let selectedDay = getLocalDate().day;
let filterMode = "all";
let currentWeather = "cloudy";
let canvasAnimation = null;
let unsubscribe = null;

// TIME
function getLocalDate() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
  }).formatToParts(new Date());

  const value = {};
  parts.forEach(p => value[p.type] = p.value);

  const weekdays = {
    Sun: 0, Mon: 1, Tue: 2, Wed: 3,
    Thu: 4, Fri: 5, Sat: 6
  };

  return {
    year: +value.year,
    month: +value.month,
    day: +value.day,
    weekday: weekdays[value.weekday],
    hour: +value.hour,
    minute: +value.minute,
    second: +value.second
  };
}

function minutesNow(t) {
  return t.hour * 60 + t.minute;
}

function timeToMinutes(str) {
  const [h,m] = str.split(":").map(Number);
  return h * 60 + m;
}

function formatDate(t) {
  const date = new Intl.DateTimeFormat("ru-RU", {
    timeZone: TIMEZONE,
    day: "numeric",
    month: "long",
    year: "numeric"
  }).format(new Date());

  return date;
}

// FIREBASE SYNC
async function initializeSchedule() {
  try {
    const snap = await getDoc(scheduleRef);

    if (snap.exists()) {
      schedule = normalizeSchedule(snap.data().days);
      saveLocal();
    } else {
      await setDoc(scheduleRef, {days: schedule});
    }

    unsubscribe = onSnapshot(scheduleRef, snap => {
      if (snap.exists()) {
        schedule = normalizeSchedule(snap.data().days);
        saveLocal();
        render();
      }
    }, error => {
      console.error("Firebase listener:", error);
      showConnection("Локальный режим");
    });

    showConnection("Синхронизация активна");

  } catch (error) {
    console.error("Firebase unavailable:", error);
    loadLocal();
    showConnection("Локальный режим");
  }

  render();
}

function normalizeSchedule(data) {
  const result = {};

  for (let day = 1; day <= 5; day++) {
    const source = data?.[day] || initialSchedule[day];

    result[day] = source.map(item => [
      String(item[0] || ""),
      String(item[1] || "")
    ]);
  }

  return result;
}

function saveLocal() {
  localStorage.setItem("schoolSchedule", JSON.stringify(schedule));
}

function loadLocal() {
  try {
    const data = JSON.parse(
      localStorage.getItem("schoolSchedule")
    );

    if (data) schedule = normalizeSchedule(data);
  } catch {
    schedule = structuredClone(initialSchedule);
  }
}

function showConnection(message) {
  document.title = "Расписание · " + message;
}

// SCHEDULE STATUS
function getStatus(t, day) {
  if (day === 0 || day === 6) {
    return {type:"rest"};
  }

  const lessons = schedule[day] || [];
  const now = minutesNow(t);

  if (lessons.length === 0) {
    return {type:"rest"};
  }

  let firstStart = Infinity;
  let lastEnd = -Infinity;

  for (let i = 0; i < lessons.length; i++) {
    const start = timeToMinutes(TIMES[i][0]);
    const end = timeToMinutes(TIMES[i][1]);

    firstStart = Math.min(firstStart, start);
    lastEnd = Math.max(lastEnd, end);

    if (now >= start && now < end) {
      return {
        type: "lesson",
        index: i,
        remaining: end - now,
        progress: ((now - start) / (end - start)) * 100
      };
    }
  }

  if (now < firstStart) {
    return {type:"before",index:0,remaining:firstStart-now};
  }

  if (now >= lastEnd) {
    return {type:"rest"};
  }

  for (let i = 0; i < lessons.length - 1; i++) {
    const end = timeToMinutes(TIMES[i][1]);
    const next = timeToMinutes(TIMES[i+1][0]);

    if (now >= end && now < next) {
      return {
        type:"break",
        index:i+1,
        remaining:next-now
      };
    }
  }

  return {type:"rest"};
}

// RENDER
function render() {
  const t = getLocalDate();

  document.getElementById("liveClock").textContent =
    [t.hour,t.minute,t.second]
      .map(n=>String(n).padStart(2,"0")).join(":");

  document.getElementById("dayName").textContent =
    DAYS[selectedDay];

  document.getElementById("dateText").textContent =
    selectedDay === t.weekday
      ? formatDate(t)
      : "Расписание на выбранный день";

  const lessons = schedule[selectedDay] || [];
  const isToday = selectedDay === t.weekday;
  const status = isToday
    ? getStatus(t, selectedDay)
    : {type:"view"};

  document.getElementById("currentDate").textContent =
    DAYS[t.weekday] + " · " +
    String(t.hour).padStart(2,"0") + ":" +
    String(t.minute).padStart(2,"0");

  updateHero(status, lessons, t);
  renderList(lessons, status, isToday, t);
  updateDayTheme(t);
}

function updateHero(status, lessons, t) {
  const name = document.getElementById("lessonName");
  const room = document.getElementById("lessonRoom");
  const time = document.getElementById("lessonTime");
  const badge = document.getElementById("statusBadge");
  const remaining = document.getElementById("remainingTime");
  const label = document.getElementById("timerLabel");
  const progress = document.getElementById("progressFill");

  progress.style.width = "0%";

  if (status.type === "view") {
    name.textContent = "Просмотр расписания";
    room.textContent = "Выбран другой день";
    time.textContent = "Расписание дня";
    badge.textContent = "ПРОСМОТР";
    remaining.textContent = "—";
    label.textContent = "ДЕНЬ НЕДЕЛИ";
    document.getElementById("lessonIcon").textContent = "📚";
    updateNext(lessons, 0);
    return;
  }

  if (status.type === "rest") {
    name.textContent = "отдых;)";
    room.textContent = "Уроков больше нет";
    time.textContent = "Приятного отдыха!";
    badge.textContent = "ОТДЫХ";
    remaining.textContent = "Свободное время";
    label.textContent = "ШКОЛЬНЫЙ ДЕНЬ ЗАВЕРШЁН";
    document.getElementById("lessonIcon").textContent = "🌙";
    updateNext([], 0);
    return;
  }

  if (status.type === "before") {
    const lesson = lessons[status.index];
    name.textContent = lesson[0];
    room.textContent = lesson[1]
      ? "Кабинет " + lesson[1]
      : "Кабинет не указан";
    time.textContent = TIMES[status.index].join(" — ");
    badge.textContent = "СКОРО";
    remaining.textContent = status.remaining + " мин";
    label.textContent = "ДО НАЧАЛА УРОКА";
    document.getElementById("lessonIcon").textContent = "📚";
    updateNext(lessons, status.index + 1);
    return;
  }

  if (status.type === "break") {
    const next = lessons[status.index];
    name.textContent = "Перемена";
    room.textContent = "Отдых перед следующим уроком";
    time.textContent =
      TIMES[status.index-1][1] + " — " +
      TIMES[status.index][0];
    badge.textContent = "ПЕРЕМЕНА";
    remaining.textContent = status.remaining + " мин";
    label.textContent = "ДО СЛЕДУЮЩЕГО УРОКА";
    document.getElementById("lessonIcon").textContent = "☕";
    updateNext(lessons, status.index);
    return;
  }

  const index = status.index;
  const lesson = lessons[index];

  name.textContent = lesson[0];
  room.textContent = lesson[1]
    ? "Кабинет " + lesson[1]
    : "Кабинет не указан";

  time.textContent = TIMES[index].join(" — ");
  badge.textContent = "ИДЁТ УРОК";
  remaining.textContent = status.remaining + " мин";
  label.textContent = "ОСТАЛОСЬ ДО КОНЦА";
  progress.style.width = status.progress + "%";

  document.getElementById("lessonIcon").textContent = "📖";

  updateNext(lessons, index + 1);
}

function updateNext(lessons, index) {
  const name = document.getElementById("nextLessonName");
  const details = document.getElementById("nextLessonDetails");

  if (!lessons[index]) {
    name.textContent = "Нет следующих уроков";
    details.textContent = "Хорошего отдыха!";
    return;
  }

  name.textContent = lessons[index][0];
  details.textContent =
    TIMES[index].join(" — ") +
    (lessons[index][1] ? " · каб. " + lessons[index][1] : "");
}

function renderList(lessons, status, isToday, t) {
  const list = document.getElementById("lessonList");
  list.innerHTML = "";

  if (!lessons.length) {
    list.innerHTML = '<div class="empty">Сегодня выходной 🌙</div>';
    return;
  }

  const now = minutesNow(t);

  lessons.forEach((lesson,index) => {
    const start = timeToMinutes(TIMES[index][0]);
    const end = timeToMinutes(TIMES[index][1]);

    const isCurrent = isToday &&
      status.type === "lesson" &&
      status.index === index;

    const isPast = isToday && now >= end;
    const isNext = isToday && now < start;

    if (filterMode === "next" && isToday && !isCurrent && !isNext) {
      return;
    }

    const card = document.createElement("div");
    card.className = "lesson-card" +
      (isCurrent ? " current" : "") +
      (isPast ? " past" : "");

    const number = document.createElement("div");
    number.className = "lesson-number";
    number.textContent = index + 1;

    const subject = document.createElement("div");
    const title = document.createElement("div");
    title.className = "lesson-subject";
    title.textContent = lesson[0];

    const classroom = document.createElement("div");
    classroom.className = "lesson-room";
    classroom.textContent = lesson[1]
      ? "Кабинет " + lesson[1]
      : "Кабинет не указан";

    subject.append(title,classroom);

    const lessonTime = document.createElement("div");
    lessonTime.className = "lesson-card-time";
    lessonTime.textContent =
      TIMES[index][0] + " — " + TIMES[index][1];

    card.append(number,subject,lessonTime);
    list.appendChild(card);
  });
}

// DAY NAVIGATION
function changeDay(amount) {
  selectedDay = (selectedDay + amount + 7) % 7;
  render();
}

document.getElementById("prevDay").onclick =
  () => changeDay(-1);

document.getElementById("nextDay").onclick =
  () => changeDay(1);

document.querySelectorAll(".filter").forEach(button => {
  button.onclick = () => {
    filterMode = button.dataset.filter;

    document.querySelectorAll(".filter").forEach(b =>
      b.classList.remove("active")
    );

    button.classList.add("active");
    render();
  };
});

// EDITOR
const modal = document.getElementById("editModal");

document.getElementById("editButton").onclick = () => {
  modal.classList.add("open");
};

document.getElementById("closeModal").onclick = closeModal;

modal.onclick = e => {
  if (e.target === modal) closeModal();
};

function closeModal() {
  modal.classList.remove("open");
  document.getElementById("pinInput").value = "";
  document.getElementById("pinError").textContent = "";
}

document.getElementById("pinSubmit").onclick = () => {
  const pin = document.getElementById("pinInput").value;

  if (pin !== PIN) {
    document.getElementById("pinError").textContent =
      "Неверный PIN-код";
    return;
  }

  document.getElementById("pinScreen").hidden = true;
  document.getElementById("editorScreen").hidden = false;
  loadEditor();
};

document.getElementById("editDay").onchange = loadEditor;

function loadEditor() {
  const day = +document.getElementById("editDay").value;
  const lessons = schedule[day] || [];
  const editor = document.getElementById("editorLessons");

  editor.innerHTML = "";

  lessons.forEach(item => addEditorRow(item[0],item[1]));
}

function addEditorRow(subject="", room="") {
  const editor = document.getElementById("editorLessons");

  const row = document.createElement("div");
  row.className = "editor-row";

  const name = document.createElement("input");
  name.placeholder = "Название урока";
  name.value = subject;

  const cabinet = document.createElement("input");
  cabinet.placeholder = "Каб.";
  cabinet.value = room;

  const remove = document.createElement("button");
  remove.className = "remove";
  remove.textContent = "Удалить";

  remove.onclick = () => row.remove();

  row.append(name,cabinet,remove);
  editor.appendChild(row);
}

document.getElementById("addLesson").onclick = () => {
  const count = document.querySelectorAll(".editor-row").length;

  if (count >= 7) {
    alert("Максимум 7 уроков в день");
    return;
  }

  addEditorRow();
};

document.getElementById("saveSchedule").onclick = async () => {
  const day = +document.getElementById("editDay").value;
  const rows = document.querySelectorAll(".editor-row");

  const updated = [];

  rows.forEach(row => {
    const inputs = row.querySelectorAll("input");
    const name = inputs[0].value.trim();
    const room = inputs[1].value.trim();

    if (name) updated.push([name,room]);
  });

  if (updated.length > 7) {
    alert("Максимум 7 уроков");
    return;
  }

  schedule[day] = updated;
  saveLocal();
  render();

  const message = document.getElementById("saveMessage");
  message.textContent = "Сохранение...";

  try {
    await setDoc(scheduleRef,{days:schedule});
    message.textContent = "✓ Сохранено для всех пользователей!";
  } catch(error) {
    console.error(error);
    message.textContent =
      "Сохранено локально. Firebase недоступен.";
  }
};

// WEATHER
async function loadWeather() {
  try {
    const url =
      "https://api.open-meteo.com/v1/forecast" +
      "?latitude=42.3154&longitude=69.5869" +
      "&current=temperature_2m,weather_code,is_day" +
      "&timezone=Asia%2FAlmaty";

    const response = await fetch(url);
    if (!response.ok) throw new Error("Weather unavailable");

    const data = await response.json();
    const weather = data.current;

    document.getElementById("temperature").textContent =
      Math.round(weather.temperature_2m) + "°";

    const code = weather.weather_code;
    let type = "cloudy";
    let icon = "☁️";
    let description = "Облачно";

    if (code === 0) {
      type = "sunny";
      icon = weather.is_day ? "☀️" : "🌙";
      description = "Ясно";
    } else if ([1,2].includes(code)) {
      type = "cloudy";
      icon = "🌤️";
      description = "Переменная облачность";
    } else if (code === 3 || [45,48].includes(code)) {
      type = "cloudy";
      icon = "☁️";
      description = "Облачно";
    } else if (
      [51,53,55,56,57,61,63,65,66,67,80,81,82,95,96,99].includes(code)
    ) {
      type = "rainy";
      icon = "🌧️";
      description = "Дождь";
    } else if ([71,73,75,77,85,86].includes(code)) {
      type = "snowy";
      icon = "❄️";
      description = "Снег";
    }

    document.getElementById("weatherIcon").textContent = icon;
    document.getElementById("weatherDescription").textContent =
      description + " · Шымкент";

    setWeather(type,weather.is_day);

  } catch(error) {
    console.error("Weather:",error);
    document.getElementById("weatherDescription").textContent =
      "Погода недоступна";
  }
}

function updateDayTheme(t) {
  const hour = t.hour;
  const night = hour < 6 || hour >= 20;

  document.body.classList.toggle("night",night);

  if (currentWeather === "sunny" && !night) {
    document.body.classList.add("sunny");
  } else {
    document.body.classList.remove("sunny");
  }
}

function setWeather(type,isDay=true) {
  const old = currentWeather;
  currentWeather = type;

  document.body.classList.remove(
    "sunny","rainy","snowy"
  );

  if (type === "sunny" && isDay) {
    document.body.classList.add("sunny");
  } else if (type === "rainy") {
    document.body.classList.add("rainy");
  } else if (type === "snowy") {
    document.body.classList.add("snowy");
  }

  if (old !== type) startWeatherAnimation(type);
}

// WEATHER ANIMATION
function startWeatherAnimation(type) {
  if (canvasAnimation) {
    cancelAnimationFrame(canvasAnimation);
    canvasAnimation = null;
  }

  const canvas = document.getElementById("weatherCanvas");
  const ctx = canvas.getContext("2d");

  canvas.width = window.innerWidth * devicePixelRatio;
  canvas.height = window.innerHeight * devicePixelRatio;
  ctx.scale(devicePixelRatio,devicePixelRatio);

  const width = window.innerWidth;
  const height = window.innerHeight;

  if (!["rainy","snowy"].includes(type)) {
    ctx.clearRect(0,0,width,height);
    return;
  }

  const particles = Array.from(
    {length: type === "rainy" ? 110 : 90},
    () => ({
      x: Math.random()*width,
      y: Math.random()*height,
      speed: type === "rainy"
        ? 9 + Math.random()*9
        : 1 + Math.random()*2,
      size: type === "rainy"
        ? 12 + Math.random()*13
        : 2 + Math.random()*4,
      drift: Math.random()*1.2-0.6
    })
  );

  function animate() {
    ctx.clearRect(0,0,width,height);

    particles.forEach(p => {
      p.y += p.speed;
      p.x += p.drift;

      if (p.y > height) {
        p.y = -20;
        p.x = Math.random()*width;
      }

      if (p.x > width) p.x = 0;
      if (p.x < 0) p.x = width;

      if (type === "rainy") {
        ctx.strokeStyle = "rgba(185,215,255,0.38)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(p.x,p.y);
        ctx.lineTo(p.x-3,p.y+p.size);
        ctx.stroke();
      } else {
        ctx.fillStyle = "rgba(255,255,255,0.75)";
        ctx.beginPath();
        ctx.arc(p.x,p.y,p.size/2,0,Math.PI*2);
        ctx.fill();
      }
    });

    canvasAnimation = requestAnimationFrame(animate);
  }

  animate();
}

window.addEventListener("resize",() => {
  startWeatherAnimation(currentWeather);
});

// START
loadLocal();
render();
initializeSchedule();

loadWeather();
startWeatherAnimation("cloudy");

setInterval(render,1000);
setInterval(loadWeather,10*60*1000);
