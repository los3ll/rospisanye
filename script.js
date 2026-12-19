
const firebaseConfig = {
  apiKey: "AIzaSyAG5m9YsaGB-BqVx21dULyY8OemUZvg4FA",
  authDomain: "rosp-1.firebaseapp.com",
  projectId: "rosp-1",
  storageBucket: "rosp-1.firebasestorage.app",
  messagingSenderId: "200865517816",
  appId: "1:200865517816:web:169b6f7be2b1cbabd06b0d",
  measurementId: "G-KCDJJPJCFV"
};

const PIN = "7337";
const TIMEZONE = "Asia/Almaty";

const days = [
  "Понедельник",
  "Вторник",
  "Среда",
  "Четверг",
  "Пятница",
  "Суббота",
  "Воскресенье"
];

const times = [
  ["08:00", "08:45"],
  ["08:50", "09:35"],
  ["09:40", "10:25"],
  ["10:35", "11:20"],
  ["11:25", "12:10"],
  ["12:15", "13:00"],
  ["13:05", "13:50"]
];

const defaultSchedule = {
  0: [
    ["Қ.тарих", "25"],
    ["Биология", "1"],
    ["Шетел тілі", "42/21"],
    ["География", "15"],
    ["Информ ЖИ", "2/42"],
    ["Шетел тілі (т)", "21"],
    ["Қазақ тілі (т)", "10"]
  ],
  1: [
    ["БӨД", "22"],
    ["Алгебра АБ", "15"],
    ["Орыс тілі мен әдебиеті", "13"],
    ["Қазақ тілі", "10"],
    ["Химия", "18"],
    ["Қ.тарих", "8"],
    ["Шетел тілі", "20"]
  ],
  2: [
    ["Биология", "4"],
    ["Д/ш", "—"],
    ["Қазақ тілі", "10"],
    ["Алгебра АБ", "15"],
    ["Шетел тілі", "—"],
    ["Химия", "22"]
  ],
  3: [
    ["Орыс тілі (т)", "13"],
    ["Д.тарих", "8"],
    ["Д/ш", "—"],
    ["Алгебра АБ", "15"],
    ["Қазақ әдебиеті", "10"],
    ["География", "8"],
    ["ЗТ", "10"]
  ],
  4: [
    ["Д/ш", "—"],
    ["Орыс тілі мен әдебиеті", "13"],
    ["Геометрия", "15"],
    ["Қазақ әдебиеті", "11"],
    ["Д.тарих", "8"],
    ["Шетел тілі", "21"]
  ],
  5: [],
  6: []
};

const $ = id => document.getElementById(id);

let schedule = JSON.parse(JSON.stringify(defaultSchedule));
let selectedDay = getToday();
let filter = "all";
let editingDay = 0;
let db = null;
let firebaseReady = false;
let weatherAnimation = null;
let particles = [];
let animationType = "none";

function getTime() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
  }).formatToParts(new Date());

  return Object.fromEntries(parts.map(p => [p.type, p.value]));
}

function getToday() {
  const day = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: TIMEZONE,
      weekday: "short"
    }).format(new Date()).replace(/./, match => match)
      .match(/./)?.[0]
  );

  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone: TIMEZONE,
    weekday: "long"
  }).format(new Date());

  return ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].indexOf(weekday);
}

function getMinutes(value) {
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
}

function currentMinutes() {
  const t = getTime();
  return Number(t.hour) * 60 + Number(t.minute);
}

function formatRemaining(value) {
  if (value <= 0) return "0 мин";
  if (value >= 60) {
    return `${Math.floor(value / 60)} ч ${value % 60} мин`;
  }
  return `${value} мин`;
}

function getSubjectIcon(subject) {
  const s = subject.toLowerCase();

  if (s.includes("алгебра") || s.includes("геометр")) return "📐";
  if (s.includes("биолог")) return "🧬";
  if (s.includes("хими")) return "⚗️";
  if (s.includes("географ")) return "🌍";
  if (s.includes("тарих")) return "📜";
  if (s.includes("тілі") || s.includes("язык")) return "📖";
  if (s.includes("әдебиет")) return "📚";
  if (s.includes("д/ш")) return "⚽";
  if (s.includes("информ")) return "💻";
  if (s.includes("зт")) return "📝";

  return "📚";
}

function normalizeSchedule(data) {
  const result = {};

  for (let day = 0; day < 7; day++) {
    result[day] = Array.isArray(data?.[day])
      ? data[day].slice(0, 7).map(lesson => [
          String(lesson[0] || ""),
          String(lesson[1] || "—")
        ]).filter(lesson => lesson[0].trim())
      : JSON.parse(JSON.stringify(defaultSchedule[day]));
  }

  return result;
}

function saveLocal() {
  localStorage.setItem("classSchedule", JSON.stringify(schedule));
}

function loadLocal() {
  try {
    const saved = localStorage.getItem("classSchedule");
    if (saved) schedule = normalizeSchedule(JSON.parse(saved));
  } catch {
    schedule = JSON.parse(JSON.stringify(defaultSchedule));
  }
}

function setConnection(type, message) {
  const el = $("connectionStatus");
  el.className = `connection-status ${type}`;
  el.textContent = `● ${message}`;
}

function connectFirebase() {
  try {
    firebase.initializeApp(firebaseConfig);
    db = firebase.firestore();
    firebaseReady = true;

    db.collection("schedule").doc("main").onSnapshot(
      async snapshot => {
        if (snapshot.exists && snapshot.data().days) {
          schedule = normalizeSchedule(snapshot.data().days);
          saveLocal();
          render();
        } else {
          await db.collection("schedule").doc("main").set({
            days: defaultSchedule,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
          });
        }

        setConnection("online", "Синхронизировано");
      },
      error => {
        console.error(error);
        setConnection("offline", "Нет связи");
      }
    );
  } catch (error) {
    console.error(error);
    setConnection("offline", "Локальный режим");
  }
}

async function saveFirebase() {
  saveLocal();

  if (!firebaseReady || !db) {
    setConnection("offline", "Сохранено локально");
    return false;
  }

  try {
    await db.collection("schedule").doc("main").set({
      days: schedule,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });

    setConnection("online", "Синхронизировано");
    return true;
  } catch (error) {
    console.error(error);
    setConnection("offline", "Ошибка сохранения");
    return false;
  }
}

function changeDay(amount) {
  selectedDay = (selectedDay + amount + 7) % 7;
  render();
}

$("prevDay").addEventListener("click", () => changeDay(-1));
$("nextDay").addEventListener("click", () => changeDay(1));

document.querySelectorAll(".filter-button").forEach(button => {
  button.addEventListener("click", () => {
    filter = button.dataset.filter;

    document.querySelectorAll(".filter-button").forEach(item => {
      item.classList.toggle("active", item === button);
    });

    render();
  });
});

function getDateLabel(offset) {
  const now = new Date();
  const current = getToday();
  const date = new Date(now.getTime() + (offset - current) * 86400000);

  return date.toLocaleDateString("ru-RU", {
    timeZone: TIMEZONE,
    day: "numeric",
    month: "long"
  });
}

function showRest() {
  $("currentSubject").textContent = "отдых;)";
  $("currentRoom").textContent = "Можно расслабиться 😎";
  $("subjectIcon").textContent = "🌙";
  $("lessonStart").textContent = "—";
  $("lessonEnd").textContent = "—";
  $("timeLeft").textContent = "На сегодня всё";
  $("progressFill").style.width = "0%";
  $("progressPercent").textContent = "0%";
  $("liveIndicator").classList.remove("visible");
  $("breakMessage").classList.remove("visible");
  $("nextSubject").textContent = "Свободное время";
  $("nextDetails").textContent = "Уроков больше нет";
}

function showPreview(day) {
  const lessons = schedule[day];

  $("currentSubject").textContent = "Расписание";
  $("currentRoom").textContent = "Выбранный день";
  $("subjectIcon").textContent = "📚";
  $("lessonStart").textContent = "—";
  $("lessonEnd").textContent = "—";
  $("timeLeft").textContent = "Просмотр";
  $("progressFill").style.width = "0%";
  $("progressPercent").textContent = "0%";
  $("liveIndicator").classList.remove("visible");
  $("breakMessage").classList.remove("visible");

  $("nextSubject").textContent = lessons[0]?.[0] || "Отдых";
  $("nextDetails").textContent = lessons.length
    ? `08:00 — 08:45 · каб. ${lessons[0][1]}`
    : "Уроков нет";
}

function showNext(day, index) {
  if (index < 0 || !schedule[day][index]) {
    $("nextSubject").textContent = "На сегодня всё";
    $("nextDetails").textContent = "Можно отдыхать 😎";
    return;
  }

  const lesson = schedule[day][index];

  $("nextSubject").textContent = lesson[0];
  $("nextDetails").textContent =
    `${times[index][0]} — ${times[index][1]} · каб. ${lesson[1]}`;
}

function renderStatus(day, minute) {
  const lessons = schedule[day];
  const today = day === getToday();

  if (day >= 5 || !lessons.length) {
    showRest();
    return;
  }

  if (!today) {
    showPreview(day);
    return;
  }

  let current = -1;
  let next = -1;

  lessons.forEach((lesson, index) => {
    const start = getMinutes(times[index][0]);
    const end = getMinutes(times[index][1]);

    if (minute >= start && minute < end) current = index;
    if (minute < start && next === -1) next = index;
  });

  $("liveIndicator").classList.remove("visible");
  $("breakMessage").classList.remove("visible");

  if (current !== -1) {
    const lesson = lessons[current];
    const start = getMinutes(times[current][0]);
    const end = getMinutes(times[current][1]);
    const remaining = end - minute;
    const progress = ((minute - start) / (end - start)) * 100;

    $("currentSubject").textContent = lesson[0];
    $("currentRoom").textContent = lesson[1] === "—"
      ? "Кабинет не указан"
      : `Кабинет ${lesson[1]}`;

    $("subjectIcon").textContent = getSubjectIcon(lesson[0]);
    $("lessonStart").textContent = times[current][0];
    $("lessonEnd").textContent = times[current][1];
    $("timeLeft").textContent = `Осталось ${formatRemaining(remaining)}`;
    $("progressFill").style.width = `${progress}%`;
    $("progressPercent").textContent = `${Math.floor(progress)}%`;

    $("liveIndicator").classList.add("visible");
    showNext(day, next);
    return;
  }

  if (minute < getMinutes("08:00")) {
    const lesson = lessons[0];

    $("currentSubject").textContent = lesson[0];
    $("currentRoom").textContent = lesson[1] === "—"
      ? "Кабинет не указан"
      : `Кабинет ${lesson[1]}`;

    $("subjectIcon").textContent = getSubjectIcon(lesson[0]);
    $("lessonStart").textContent = times[0][0];
    $("lessonEnd").textContent = times[0][1];
    $("timeLeft").textContent =
      `До начала ${formatRemaining(getMinutes("08:00") - minute)}`;

    $("progressFill").style.width = "0%";
    $("progressPercent").textContent = "0%";

    showNext(day, 0);
    return;
  }

  if (next !== -1) {
    const lesson = lessons[next];
    const remaining = getMinutes(times[next][0]) - minute;

    $("currentSubject").textContent = "Перемена";
    $("currentRoom").textContent = "Немного отдыха ☕";
    $("subjectIcon").textContent = "☕";
    $("lessonStart").textContent = times[next - 1]?.[1] || "—";
    $("lessonEnd").textContent = times[next][0];
    $("timeLeft").textContent = `До урока ${formatRemaining(remaining)}`;
    $("progressFill").style.width = "0%";
    $("progressPercent").textContent = "0%";

    $("breakMessage").classList.add("visible");
    $("breakTime").textContent =
      `${lesson[0]} · ${times[next][0]} · каб. ${lesson[1]}`;

    showNext(day, next);
    return;
  }

  showRest();
}

function renderLessons(day, minute) {
  const list = $("lessonList");
  const empty = $("emptyMessage");
  const lessons = schedule[day];
  const today = day === getToday();

  list.innerHTML = "";
  empty.classList.remove("visible");

  if (day >= 5 || !lessons.length) {
    empty.textContent = day >= 5 ? "Выходные. Отдых ;)" : "Уроков нет 😎";
    empty.classList.add("visible");
    return;
  }

  lessons.forEach((lesson, index) => {
    const start = getMinutes(times[index][0]);
    const end = getMinutes(times[index][1]);
    const current = today && minute >= start && minute < end;
    const passed = today && minute >= end;

    if (filter === "next" && today && passed) return;

    const item = document.createElement("div");
    item.className = "lesson-item";

    if (current) item.classList.add("current");
    if (passed) item.classList.add("passed");

    const number = document.createElement("div");
    number.className = "lesson-number";
    number.textContent = index + 1;

    const details = document.createElement("div");
    details.className = "lesson-details";

    const title = document.createElement("h3");
    title.textContent = lesson[0];

    const room = document.createElement("p");
    room.textContent = lesson[1] === "—"
      ? "Кабинет не указан"
      : `Кабинет ${lesson[1]}`;

    details.append(title, room);

    const hours = document.createElement("div");
    hours.className = "lesson-hours";
    hours.textContent = `${times[index][0]} — ${times[index][1]}`;

    item.append(number, details, hours);
    list.appendChild(item);
  });

  if (!list.children.length) {
    empty.textContent = "На сегодня всё 😎";
    empty.classList.add("visible");
  }
}

function render() {
  const minute = currentMinutes();
  const today = getToday();

  $("dayName").textContent = days[selectedDay];
  $("dayDate").textContent =
    `${selectedDay === today ? "Сегодня · " : ""}${getDateLabel(selectedDay)}`;

  $("currentTime").textContent = selectedDay === today
    ? `${getTime().hour}:${getTime().minute}`
    : "Просмотр";

  renderStatus(selectedDay, minute);
  renderLessons(selectedDay, minute);
}

$("editButton").addEventListener("click", () => {
  $("pinInput").value = "";
  $("pinError").textContent = "";
  $("pinModal").classList.add("open");
  setTimeout(() => $("pinInput").focus(), 100);
});

$("closePin").addEventListener("click", () => {
  $("pinModal").classList.remove("open");
});

$("confirmPin").addEventListener("click", () => {
  if ($("pinInput").value !== PIN) {
    $("pinError").textContent = "Неверный PIN-код";
    return;
  }

  $("pinModal").classList.remove("open");
  editingDay = getToday();
  $("editDay").value = editingDay;
  renderEditor();
  $("editModal").classList.add("open");
});

$("pinInput").addEventListener("keydown", event => {
  if (event.key === "Enter") $("confirmPin").click();
});

$("closeModal").addEventListener("click", () => {
  $("editModal").classList.remove("open");
});

$("editDay").addEventListener("change", event => {
  editingDay = Number(event.target.value);
  renderEditor();
});

function renderEditor() {
  const container = $("editLessons");
  container.innerHTML = "";

  if (editingDay >= 5) {
    const message = document.createElement("p");
    message.textContent = "Выходной день";
    message.style.color = "#a7b4ce";
    container.appendChild(message);
    return;
  }

  for (let i = 0; i < 7; i++) {
    const lesson = schedule[editingDay][i] || ["", "—"];

    const row = document.createElement("div");
    row.className = "edit-lesson";

    const number = document.createElement("span");
    number.textContent = i + 1;

    const subject = document.createElement("input");
    subject.type = "text";
    subject.maxLength = 70;
    subject.placeholder = "Предмет";
    subject.value = lesson[0];
    subject.dataset.field = "subject";
    subject.dataset.index = i;

    const room = document.createElement("input");
    room.type = "text";
    room.maxLength = 20;
    room.placeholder = "Каб.";
    room.value = lesson[1];
    room.dataset.field = "room";
    room.dataset.index = i;

    row.append(number, subject, room);
    container.appendChild(row);
  }
}

function collectEditor() {
  const result = [];

  for (let i = 0; i < 7; i++) {
    const subject = document.querySelector(
      `.edit-lesson [data-field="subject"][data-index="${i}"]`
    );

    const room = document.querySelector(
      `.edit-lesson [data-field="room"][data-index="${i}"]`
    );

    if (!subject || !room) continue;

    if (subject.value.trim()) {
      result.push([
        subject.value.trim(),
        room.value.trim() || "—"
      ]);
    }
  }

  return result;
}

$("saveSchedule").addEventListener("click", async () => {
  if (editingDay >= 5) return;

  const button = $("saveSchedule");
  const result = collectEditor();

  if (!result.length) {
    alert("Добавь хотя бы один урок.");
    return;
  }

  button.disabled = true;
  button.textContent = "Сохраняем...";

  schedule[editingDay] = result;
  render();

  const saved = await saveFirebase();

  button.disabled = false;
  button.textContent = "Сохранить изменения";

  if (saved) $("editModal").classList.remove("open");
});

const canvas = $("weatherCanvas");
const ctx = canvas.getContext("2d");

function resizeCanvas() {
  const ratio = window.devicePixelRatio || 1;

  canvas.width = window.innerWidth * ratio;
  canvas.height = window.innerHeight * ratio;

  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}

window.addEventListener("resize", resizeCanvas);
resizeCanvas();

function weatherInfo(code) {
  if (code === 0) return ["☀️", "Ясно", "sunny"];
  if ([1, 2].includes(code)) return ["🌤️", "Переменная облачность", "cloudy"];
  if (code === 3 || [45, 48].includes(code)) return ["☁️", "Облачно", "cloudy"];
  if ([71, 73, 75, 77, 85, 86].includes(code)) return ["❄️", "Снег", "snowy"];
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99].includes(code)) {
    return ["🌧️", "Дождь", "rainy"];
  }
  return ["🌤️", "Погода", "cloudy"];
}

async function loadWeather() {
  try {
    const response = await fetch(
      "https://api.open-meteo.com/v1/forecast?latitude=42.3417&longitude=69.5901&current=temperature_2m,weather_code,is_day&timezone=Asia%2FAlmaty"
    );

    if (!response.ok) throw new Error("Weather error");

    const data = await response.json();
    const current = data.current;
    const info = weatherInfo(current.weather_code);

    $("tempValue").textContent = `${Math.round(current.temperature_2m)}°`;
    $("weatherEmoji").textContent = info[0];
    $("weatherText").textContent = info[1];

    const background = $("weatherBackground");
    background.className = `weather-background ${info[2]} ${current.is_day ? "day" : "night"}`;

    startWeatherAnimation(info[2]);
  } catch (error) {
    console.error(error);
    $("tempValue").textContent = "--°";
    $("weatherText").textContent = "Шымкент";
  }
}

function createParticles() {
  particles = [];

  const count = animationType === "rainy" ? 150 : 100;

  for (let i = 0; i < count; i++) {
    particles.push({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      speed: animationType === "rainy"
        ? 8 + Math.random() * 8
        : 0.8 + Math.random() * 2.5,
      size: animationType === "rainy"
        ? 10 + Math.random() * 13
        : 1.5 + Math.random() * 3,
      drift: Math.random() * 1.5 - 0.75
    });
  }
}

function drawWeather() {
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

  if (animationType === "rainy") {
    ctx.strokeStyle = "rgba(190,215,255,0.24)";
    ctx.lineWidth = 1.2;

    particles.forEach(p => {
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - 4, p.y + p.size);
      ctx.stroke();

      p.y += p.speed;
      p.x += p.drift - 1;

      if (p.y > window.innerHeight) {
        p.y = -20;
        p.x = Math.random() * window.innerWidth;
      }
    });
  }

  if (animationType === "snowy") {
    particles.forEach(p => {
      ctx.beginPath();
      ctx.fillStyle = "rgba(240,247,255,0.65)";
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();

      p.y += p.speed;
      p.x += Math.sin(p.y * 0.01) + p.drift;

      if (p.y > window.innerHeight) {
        p.y = -10;
        p.x = Math.random() * window.innerWidth;
      }
    });
  }

  if (animationType !== "none") {
    weatherAnimation = requestAnimationFrame(drawWeather);
  }
}

function startWeatherAnimation(type) {
  animationType = ["rainy", "snowy"].includes(type) ? type : "none";

  if (weatherAnimation) {
    cancelAnimationFrame(weatherAnimation);
  }

  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

  if (animationType !== "none") {
    createParticles();
    drawWeather();
  }
}

function updateClock() {
  const today = getToday();

  if (selectedDay !== today && selectedDay === (today + 6) % 7) {
    selectedDay = today;
  }

  render();
}

function init() {
  loadLocal();
  render();
  connectFirebase();
  loadWeather();

  setInterval(updateClock, 1000);
  setInterval(loadWeather, 15 * 60 * 1000);
}

init();
