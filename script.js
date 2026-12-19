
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

const weekdays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday"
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
let lastToday = selectedDay;
let filter = "all";

let db = null;
let scheduleRef = null;
let firebaseReady = false;
let isInitializing = false;
let isSaving = false;

let lastHeroKey = "";
let lastLessonsKey = "";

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

  return Object.fromEntries(
    parts.map(part => [part.type, part.value])
  );
}

function getDateParts() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    weekday: "long"
  }).formatToParts(new Date());

  return Object.fromEntries(
    parts.map(part => [part.type, part.value])
  );
}

function getToday() {
  return weekdays.indexOf(getDateParts().weekday);
}

function getMinutes(value) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function currentMinutes() {
  const time = getTime();
  return Number(time.hour) * 60 + Number(time.minute);
}

function formatRemaining(value) {
  if (value <= 0) return "0 мин";

  if (value >= 60) {
    return `${Math.floor(value / 60)} ч ${value % 60} мин`;
  }

  return `${value} мин`;
}

function getDateLabel(day) {
  const date = getDateParts();

  const selected = new Date(
    Date.UTC(
      Number(date.year),
      Number(date.month) - 1,
      Number(date.day) + day - getToday()
    )
  );

  return selected.toLocaleDateString("ru-RU", {
    timeZone: "UTC",
    day: "numeric",
    month: "long"
  });
}

function normalizeSchedule(data) {
  const result = {};

  for (let day = 0; day < 7; day++) {
    const lessons = data?.[day];

    if (Array.isArray(lessons)) {
      result[day] = lessons
        .slice(0, 7)
        .filter(lesson =>
          lesson &&
          String(
            Array.isArray(lesson)
              ? lesson[0] || ""
              : lesson.subject || ""
          ).trim()
        )
        .map(lesson => {
          if (Array.isArray(lesson)) {
            return [
              String(lesson[0] || "").trim(),
              String(lesson[1] || "—").trim()
            ];
          }

          return [
            String(lesson.subject || "").trim(),
            String(lesson.room || "—").trim()
          ];
        });
    } else {
      result[day] = JSON.parse(
        JSON.stringify(defaultSchedule[day])
      );
    }
  }

  return result;
}

function serializeSchedule(data) {
  const result = {};

  for (let day = 0; day < 7; day++) {
    result[String(day)] = (data[day] || [])
      .slice(0, 7)
      .map(lesson => ({
        subject: String(lesson[0] || ""),
        room: String(lesson[1] || "—")
      }));
  }

  return result;
}

function saveLocal() {
  try {
    localStorage.setItem(
      "classSchedule",
      JSON.stringify(schedule)
    );
  } catch (error) {
    console.error(error);
  }
}

function loadLocal() {
  try {
    const saved = localStorage.getItem("classSchedule");

    if (saved) {
      schedule = normalizeSchedule(JSON.parse(saved));
    }
  } catch {
    schedule = JSON.parse(JSON.stringify(defaultSchedule));
  }
}

function showFirebaseError(error) {
  console.error("Firebase error:", error);

  const code = error?.code || "unknown";
  const message = error?.message || "Неизвестная ошибка";

  alert(
    "Ошибка Firebase\n\n" +
    "Код: " + code +
    "\n\nПричина: " + message
  );
}

function connectFirebase() {
  try {
    if (typeof firebase === "undefined") {
      throw new Error("Firebase SDK не загружен");
    }

    if (!firebase.apps.length) {
      firebase.initializeApp(firebaseConfig);
    }

    db = firebase.firestore();

    scheduleRef = db
      .collection("schedule")
      .doc("main");

    scheduleRef.onSnapshot(
      async snapshot => {
        if (!snapshot.exists) {
          if (isInitializing) return;

          isInitializing = true;

          try {
            await scheduleRef.set({
              days: serializeSchedule(schedule),
              updatedAt: firebase.firestore.FieldValue.serverTimestamp()
            });

            firebaseReady = true;
          } catch (error) {
            firebaseReady = false;
            showFirebaseError(error);
          } finally {
            isInitializing = false;
          }

          return;
        }

        const data = snapshot.data();

        if (!data || !data.days) return;

        const remoteSchedule = normalizeSchedule(data.days);

        if (
          JSON.stringify(schedule) !==
          JSON.stringify(remoteSchedule)
        ) {
          schedule = remoteSchedule;
          saveLocal();

          lastHeroKey = "";
          lastLessonsKey = "";

          render();
        }

        firebaseReady = true;
      },
      error => {
        firebaseReady = false;
        showFirebaseError(error);
      }
    );

  } catch (error) {
    firebaseReady = false;
    showFirebaseError(error);
  }
}

async function saveFirebase(updatedSchedule) {
  if (!firebaseReady || !scheduleRef) {
    return {
      success: false,
      error: {
        code: "firebase/not-ready",
        message: "Firebase ещё не подключился. Попробуй снова."
      }
    };
  }

  try {
    await scheduleRef.set({
      days: serializeSchedule(updatedSchedule),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });

    schedule = normalizeSchedule(updatedSchedule);
    saveLocal();

    lastHeroKey = "";
    lastLessonsKey = "";

    return { success: true };

  } catch (error) {
    return {
      success: false,
      error
    };
  }
}

function getDayState(day, minute) {
  const lessons = schedule[day] || [];

  if (day >= 5 || !lessons.length) {
    return { type: "rest", day };
  }

  if (day !== getToday()) {
    return { type: "preview", day, index: 0 };
  }

  if (minute < getMinutes("08:00")) {
    return { type: "upcoming", day, index: 0 };
  }

  for (let i = 0; i < lessons.length; i++) {
    const start = getMinutes(times[i][0]);
    const end = getMinutes(times[i][1]);

    if (minute >= start && minute < end) {
      return { type: "lesson", day, index: i };
    }
  }

  for (let i = 0; i < lessons.length; i++) {
    const start = getMinutes(times[i][0]);

    if (minute < start) {
      const previousEnd = i > 0
        ? getMinutes(times[i - 1][1])
        : 0;

      if (i > 0 && minute >= previousEnd) {
        return { type: "break", day, index: i };
      }

      return { type: "upcoming", day, index: i };
    }
  }

  return { type: "rest", day };
}

function animateHero() {
  const resting = $("heroCard").classList.contains("resting");
  const target = resting ? $("restMessage") : $("heroContent");

  target.animate(
    [
      { opacity: 0, transform: "translateY(9px)" },
      { opacity: 1, transform: "translateY(0)" }
    ],
    {
      duration: 350,
      easing: "ease-out"
    }
  );
}

function showRest() {
  $("heroCard").classList.add("resting");
  $("restMessage").textContent = "отдых;)";
  $("nextCard").style.display = "none";
}

function showLesson(lesson, index, label, minute, live) {
  $("heroCard").classList.remove("resting");
  $("nextCard").style.display = "block";

  $("heroLabel").textContent = label;
  $("currentSubject").textContent = lesson[0];

  $("currentRoom").textContent = lesson[1] === "—"
    ? "Кабинет не указан"
    : `Кабинет ${lesson[1]}`;

  $("lessonStart").textContent = times[index][0];
  $("lessonEnd").textContent = times[index][1];

  if (live) {
    const remaining = getMinutes(times[index][1]) - minute;
    $("timeLeft").textContent =
      `Осталось ${formatRemaining(remaining)}`;
  } else if (label === "СКОРО") {
    const remaining = getMinutes(times[index][0]) - minute;
    $("timeLeft").textContent =
      `Начало через ${formatRemaining(remaining)}`;
  } else {
    $("timeLeft").textContent = "";
  }
}

function showNext(day, index) {
  const lesson = schedule[day][index];

  if (!lesson) {
    $("nextCard").style.display = "none";
    return;
  }

  $("nextCard").style.display = "block";
  $("nextSubject").textContent = lesson[0];

  $("nextDetails").textContent =
    `${times[index][0]} — ${times[index][1]} · каб. ${lesson[1]}`;
}

function renderStatus(day, minute) {
  const state = getDayState(day, minute);
  const lessons = schedule[day] || [];
  const lesson = lessons[state.index];

  const heroKey = JSON.stringify([
    day,
    state.type,
    state.index,
    lesson || null
  ]);

  const changed = heroKey !== lastHeroKey;
  lastHeroKey = heroKey;

  if (state.type === "rest") {
    showRest();
  }

  if (state.type === "preview") {
    showLesson(lessons[0], 0, "", minute, false);
    showNext(day, 1);
  }

  if (state.type === "upcoming") {
    showLesson(lesson, state.index, "СКОРО", minute, false);
    showNext(day, state.index + 1);
  }

  if (state.type === "lesson") {
    showLesson(lesson, state.index, "СЕЙЧАС", minute, true);
    showNext(day, state.index + 1);
  }

  if (state.type === "break") {
    $("heroCard").classList.remove("resting");
    $("nextCard").style.display = "block";

    $("heroLabel").textContent = "ПЕРЕМЕНА";
    $("currentSubject").textContent = "Перемена ☕";
    $("currentRoom").textContent = "Немного отдыха";

    $("lessonStart").textContent = times[state.index - 1][1];
    $("lessonEnd").textContent = times[state.index][0];

    $("timeLeft").textContent =
      `До урока ${formatRemaining(
        getMinutes(times[state.index][0]) - minute
      )}`;

    showNext(day, state.index);
  }

  if (changed) {
    animateHero();
  }

  if (state.type === "lesson") {
    $("timeLeft").textContent =
      `Осталось ${formatRemaining(
        getMinutes(times[state.index][1]) - minute
      )}`;
  }

  if (state.type === "upcoming" && day === getToday()) {
    $("timeLeft").textContent =
      `Начало через ${formatRemaining(
        getMinutes(times[state.index][0]) - minute
      )}`;
  }

  if (state.type === "break") {
    $("timeLeft").textContent =
      `До урока ${formatRemaining(
        getMinutes(times[state.index][0]) - minute
      )}`;
  }
}

function renderLessons(day, minute) {
  const list = $("lessonList");
  const empty = $("emptyMessage");
  const lessons = schedule[day] || [];
  const today = day === getToday();

  const states = lessons.map((lesson, index) => ({
    current: today &&
      minute >= getMinutes(times[index][0]) &&
      minute < getMinutes(times[index][1]),

    passed: today &&
      minute >= getMinutes(times[index][1])
  }));

  const key = JSON.stringify([
    day,
    filter,
    lessons,
    states
  ]);

  if (key === lastLessonsKey) return;

  lastLessonsKey = key;
  list.innerHTML = "";
  empty.classList.remove("visible");

  if (day >= 5 || !lessons.length) {
    empty.textContent = "отдых;)";
    empty.classList.add("visible");
    return;
  }

  lessons.forEach((lesson, index) => {
    const state = states[index];

    if (filter === "next" && today && state.passed) {
      return;
    }

    const item = document.createElement("div");
    item.className = "lesson-item";

    if (state.current) item.classList.add("current");
    if (state.passed) item.classList.add("passed");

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
    hours.textContent =
      `${times[index][0]} — ${times[index][1]}`;

    item.append(number, details, hours);
    list.appendChild(item);

    item.animate(
      [
        { opacity: 0, transform: "translateY(9px)" },
        { opacity: 1, transform: "translateY(0)" }
      ],
      {
        duration: 260,
        delay: index * 25,
        easing: "ease-out"
      }
    );
  });

  if (!list.children.length) {
    empty.textContent = "На сегодня всё 😎";
    empty.classList.add("visible");
  }
}

function render() {
  const minute = currentMinutes();

  $("dayName").textContent = days[selectedDay];
  $("dayDate").textContent = getDateLabel(selectedDay);

  renderStatus(selectedDay, minute);
  renderLessons(selectedDay, minute);
}

function changeDay(amount) {
  selectedDay = (selectedDay + amount + 7) % 7;

  lastHeroKey = "";
  lastLessonsKey = "";

  render();

  $(".day-info").animate(
    [
      { opacity: 0.3, transform: "translateY(5px)" },
      { opacity: 1, transform: "translateY(0)" }
    ],
    {
      duration: 280,
      easing: "ease-out"
    }
  );
}

$("prevDay").addEventListener("click", () => changeDay(-1));
$("nextDay").addEventListener("click", () => changeDay(1));

document.querySelectorAll(".filter-button").forEach(button => {
  button.addEventListener("click", () => {
    if (filter === button.dataset.filter) return;

    filter = button.dataset.filter;

    document.querySelectorAll(".filter-button").forEach(item => {
      item.classList.toggle("active", item === button);
    });

    lastLessonsKey = "";
    renderLessons(selectedDay, currentMinutes());
  });
});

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

  const current = getToday();
  const editingDay = current >= 5 ? 0 : current;

  $("editDay").value = editingDay;

  renderEditor();
  $("editModal").classList.add("open");
});

$("pinInput").addEventListener("keydown", event => {
  if (event.key === "Enter") {
    $("confirmPin").click();
  }
});

$("closeModal").addEventListener("click", () => {
  $("editModal").classList.remove("open");
});

$("editDay").addEventListener("change", renderEditor);

function renderEditor() {
  const container = $("editLessons");
  const day = Number($("editDay").value);

  container.innerHTML = "";

  if (day >= 5) {
    const message = document.createElement("p");
    message.textContent = "Выходной день";
    message.style.color = "#a5b3cb";
    container.appendChild(message);
    return;
  }

  for (let i = 0; i < 7; i++) {
    const lesson = schedule[day][i] || ["", "—"];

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
    room.placeholder = "Кабинет";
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
  if (isSaving) return;

  const day = Number($("editDay").value);

  if (day >= 5) return;

  const result = collectEditor();

  if (!result.length) {
    alert("Добавь хотя бы один урок.");
    return;
  }

  if (!firebaseReady || !scheduleRef) {
    alert("Firebase ещё подключается. Попробуй снова.");
    return;
  }

  const button = $("saveSchedule");

  isSaving = true;
  button.disabled = true;
  button.textContent = "Сохраняем...";

  const updatedSchedule = {
    ...schedule,
    [day]: result
  };

  const response = await saveFirebase(updatedSchedule);

  isSaving = false;
  button.disabled = false;
  button.textContent = "Сохранить изменения";

  if (response.success) {
    $("editModal").classList.remove("open");
    render();
  } else {
    showFirebaseError(response.error);
  }
});

const canvas = $("weatherCanvas");
const ctx = canvas.getContext("2d");

function resizeCanvas() {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);

  canvas.width = window.innerWidth * ratio;
  canvas.height = window.innerHeight * ratio;

  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

  if (animationType !== "none") {
    createParticles();
  }
}

window.addEventListener("resize", resizeCanvas);
resizeCanvas();

function weatherInfo(code) {
  if (code === 0) return ["☀️", "sunny"];

  if ([1, 2, 3, 45, 48].includes(code)) {
    return ["☁️", "cloudy"];
  }

  if ([71, 73, 75, 77, 85, 86].includes(code)) {
    return ["❄️", "snowy"];
  }

  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99].includes(code)) {
    return ["🌧️", "rainy"];
  }

  return ["🌤️", "cloudy"];
}

async function loadWeather() {
  try {
    const response = await fetch(
      "https://api.open-meteo.com/v1/forecast?latitude=42.3417&longitude=69.5901&current=temperature_2m,weather_code,is_day&timezone=Asia%2FAlmaty"
    );

    if (!response.ok) {
      throw new Error("Weather request failed");
    }

    const data = await response.json();
    const current = data.current;
    const info = weatherInfo(current.weather_code);

    $("tempValue").textContent =
      `${Math.round(current.temperature_2m)}°`;

    $("weatherEmoji").textContent = info[0];

    const background = $("weatherBackground");

    const theme = [
      "weather-background",
      info[1],
      current.is_day ? "day" : "night"
    ].join(" ");

    if (background.className !== theme) {
      background.className = theme;
    }

    startWeatherAnimation(info[1]);

  } catch (error) {
    console.error("Weather:", error);
  }
}

function createParticles() {
  particles = [];

  const count = animationType === "rainy" ? 120 : 85;

  for (let i = 0; i < count; i++) {
    particles.push({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      speed: animationType === "rainy"
        ? 7 + Math.random() * 8
        : 0.7 + Math.random() * 2.2,
      size: animationType === "rainy"
        ? 9 + Math.random() * 12
        : 1.5 + Math.random() * 2.5,
      drift: Math.random() * 1.5 - 0.75
    });
  }
}

function drawWeather() {
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

  if (animationType === "rainy") {
    ctx.strokeStyle = "rgba(190,215,255,0.25)";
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
  const nextType = ["rainy", "snowy"].includes(type)
    ? type
    : "none";

  if (animationType === nextType) return;

  animationType = nextType;

  if (weatherAnimation) {
    cancelAnimationFrame(weatherAnimation);
    weatherAnimation = null;
  }

  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

  if (animationType !== "none") {
    createParticles();
    drawWeather();
  }
}

function updateClock() {
  const today = getToday();

  if (today !== lastToday) {
    if (selectedDay === lastToday) {
      selectedDay = today;
    }

    lastToday = today;
    lastHeroKey = "";
    lastLessonsKey = "";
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
