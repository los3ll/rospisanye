// ==========================================
// FIREBASE
// ==========================================

const firebaseConfig = {
  apiKey: "AIzaSyAG5m9YsaGB-BqVx21dULyY8OemUZvg4FA",
  authDomain: "rosp-1.firebaseapp.com",
  projectId: "rosp-1",
  storageBucket: "rosp-1.firebasestorage.app",
  messagingSenderId: "200865517816",
  appId: "1:200865517816:web:169b6f7be2b1cbabd06b0d",
  measurementId: "G-KCDJJPJCFV"
};

let db = null;
let firebaseReady = false;
let unsubscribeSchedule = null;

try {
  if (typeof firebase !== "undefined") {
    if (!firebase.apps.length) {
      firebase.initializeApp(firebaseConfig);
    }

    db = firebase.firestore();
    firebaseReady = true;
  }
} catch (error) {
  console.error("Firebase error:", error);
}

// ==========================================
// SETTINGS
// ==========================================

const TIMEZONE = "Asia/Almaty";
const PIN_CODE = "7337";

const dayNames = [
  "Понедельник",
  "Вторник",
  "Среда",
  "Четверг",
  "Пятница",
  "Суббота",
  "Воскресенье"
];

const lessonTimes = [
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

let schedule = JSON.parse(
  JSON.stringify(defaultSchedule)
);

let selectedDay = 0;
let currentFilter = "all";
let editingDay = 0;
let currentLessonIndex = -1;
let nextLessonIndex = -1;

let weatherCode = null;
let weatherTemperature = null;
let weatherIsDay = true;

// ==========================================
// ELEMENTS
// ==========================================

const $ = id => document.getElementById(id);

const elements = {
  dayName: $("dayName"),
  dayDate: $("dayDate"),
  currentTime: $("currentTime"),
  currentSubject: $("currentSubject"),
  currentRoom: $("currentRoom"),
  lessonStart: $("lessonStart"),
  lessonEnd: $("lessonEnd"),
  timeLeft: $("timeLeft"),
  progressFill: $("progressFill"),
  progressPercent: $("progressPercent"),
  liveIndicator: $("liveIndicator"),
  nextSubject: $("nextSubject"),
  nextDetails: $("nextDetails"),
  lessonList: $("lessonList"),
  emptyMessage: $("emptyMessage"),
  breakMessage: $("breakMessage"),
  breakTime: $("breakTime"),
  subjectIcon: $("subjectIcon"),
  tempValue: $("tempValue"),
  weatherEmoji: $("weatherEmoji"),
  weatherText: $("weatherText"),
  connectionStatus: $("connectionStatus")
};

// ==========================================
// TIME FUNCTIONS
// ==========================================

function getNow() {
  return new Date(
    new Date().toLocaleString("en-US", {
      timeZone: TIMEZONE
    })
  );
}

function getCurrentDay() {
  const day = getNow().getDay();
  return day === 0 ? 6 : day - 1;
}

function formatTime(date) {
  return date.toLocaleTimeString("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  });
}

function getMinutes(time) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function getCurrentMinutes() {
  const now = getNow();
  return now.getHours() * 60 + now.getMinutes();
}

function formatRemaining(minutes) {
  if (minutes <= 0) return "0 мин";

  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;

  if (hours > 0) {
    return `${hours} ч ${mins} мин`;
  }

  return `${mins} мин`;
}

function getSelectedDate() {
  const date = getNow();
  const currentDay = getCurrentDay();

  date.setDate(date.getDate() + selectedDay - currentDay);

  return date;
}

function getSelectedDateLabel() {
  const date = getSelectedDate();

  return date.toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long"
  });
}

// ==========================================
// SCHEDULE DATA
// ==========================================

function normalizeSchedule(data) {
  const result = {};

  for (let day = 0; day < 7; day++) {
    const source = data?.[day];
    const fallback = defaultSchedule[day];

    result[day] = Array.isArray(source)
      ? source.slice(0, 7).map((lesson, index) => {
          if (!Array.isArray(lesson)) {
            return fallback[index] || ["", "—"];
          }

          return [
            String(lesson[0] || ""),
            String(lesson[1] || "—")
          ];
        }).filter(lesson => lesson[0].trim())
      : JSON.parse(JSON.stringify(fallback));
  }

  return result;
}

function setConnection(status, message) {
  elements.connectionStatus.textContent = "● " + message;

  elements.connectionStatus.className =
    "connection-status " + status;
}

function saveLocal() {
  try {
    localStorage.setItem(
      "classSchedule",
      JSON.stringify(schedule)
    );
  } catch (error) {
    console.error("Local storage error:", error);
  }
}

function loadLocal() {
  try {
    const saved = localStorage.getItem("classSchedule");

    if (saved) {
      schedule = normalizeSchedule(JSON.parse(saved));
    }
  } catch (error) {
    console.error("Local schedule error:", error);
  }
}

// ==========================================
// FIRESTORE SYNC
// ==========================================

function connectFirebase() {
  if (!firebaseReady || !db) {
    setConnection("offline", "Локальный режим");
    return;
  }

  const documentRef = db
    .collection("schedule")
    .doc("main");

  unsubscribeSchedule = documentRef.onSnapshot(
    async snapshot => {
      if (snapshot.exists) {
        const data = snapshot.data();

        if (data && data.days) {
          schedule = normalizeSchedule(data.days);
          saveLocal();
          render();
        }
      } else {
        // Создаём расписание, если база пока пустая.
        try {
          await documentRef.set({
            days: defaultSchedule,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
          });

          schedule = normalizeSchedule(defaultSchedule);
          saveLocal();
          render();
        } catch (error) {
          console.error("Initial Firestore write failed:", error);
        }
      }

      setConnection("online", "Все синхронизировано");
    },
    error => {
      console.error("Firestore listener error:", error);
      setConnection("offline", "Нет связи с базой");
    }
  );
}

async function saveToFirebase() {
  if (!firebaseReady || !db) {
    saveLocal();
    setConnection("offline", "Сохранено только здесь");

    alert(
      "Firebase недоступен. Изменения сохранены только на этом устройстве."
    );

    return false;
  }

  try {
    await db.collection("schedule").doc("main").set({
      days: schedule,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });

    saveLocal();
    setConnection("online", "Все синхронизировано");

    return true;

  } catch (error) {
    console.error("Save error:", error);

    saveLocal();
    setConnection("offline", "Ошибка синхронизации");

    alert(
      "Не удалось отправить изменения в Firebase. Проверь Rules и интернет."
    );

    return false;
  }
}

// ==========================================
// DAY NAVIGATION
// ==========================================

function changeDay(amount) {
  selectedDay = (selectedDay + amount + 7) % 7;
  render();
}

$("prevDay").addEventListener("click", () => {
  changeDay(-1);
});

$("nextDay").addEventListener("click", () => {
  changeDay(1);
});

// ==========================================
// SUBJECT ICONS
// ==========================================

function getSubjectIcon(subject) {
  const name = subject.toLowerCase();

  if (name.includes("алгебра") || name.includes("геометр")) return "📐";
  if (name.includes("биолог")) return "🧬";
  if (name.includes("хими")) return "⚗️";
  if (name.includes("географ")) return "🌍";
  if (name.includes("тарих") || name.includes("истор")) return "📜";
  if (name.includes("тілі") || name.includes("язык")) return "📖";
  if (name.includes("әдебиет")) return "📚";
  if (name.includes("д/ш")) return "⚽";
  if (name.includes("информ")) return "💻";
  if (name.includes("зт")) return "📝";

  return "📚";
}

// ==========================================
// RENDER SCHEDULE LIST
// ==========================================

function renderLessonList(day, nowMinutes) {
  const lessons = schedule[day] || [];
  const today = day === getCurrentDay();
  const isWeekend = day >= 5;

  elements.lessonList.innerHTML = "";

  if (isWeekend || lessons.length === 0) {
    elements.emptyMessage.classList.add("visible");
    elements.emptyMessage.textContent =
      isWeekend ? "Выходные. Отдых ;) " : "Уроков нет 😎";
    return;
  }

  elements.emptyMessage.classList.remove("visible");

  lessons.forEach((lesson, index) => {
    const times = lessonTimes[index];

    if (!times) return;

    const start = getMinutes(times[0]);
    const end = getMinutes(times[1]);

    const isCurrent = today &&
      nowMinutes >= start &&
      nowMinutes < end;

    const isPassed = today && nowMinutes >= end;

    const isNext = today &&
      !isCurrent &&
      !isPassed &&
      nextLessonIndex === index;

    if (currentFilter === "next" && today) {
      if (isPassed) return;
    }

    const item = document.createElement("div");

    item.className = "lesson-item";

    if (isCurrent) item.classList.add("current");
    if (isPassed) item.classList.add("passed");
    if (isNext) item.classList.add("next-lesson");

    const number = document.createElement("div");
    number.className = "lesson-number";
    number.textContent = index + 1;

    const details = document.createElement("div");
    details.className = "lesson-details";

    const title = document.createElement("h3");
    title.textContent = lesson[0];

    const room = document.createElement("p");

    room.textContent =
      lesson[1] === "—"
        ? "Кабинет не указан"
        : `Кабинет ${lesson[1]}`;

    details.append(title, room);

    const hours = document.createElement("div");
    hours.className = "lesson-hours";
    hours.textContent = `${times[0]} — ${times[1]}`;

    item.append(number, details, hours);

    elements.lessonList.appendChild(item);
  });

  if (elements.lessonList.children.length === 0) {
    elements.emptyMessage.classList.add("visible");
    elements.emptyMessage.textContent = "На сегодня всё 😎";
  }
}

// ==========================================
// MAIN STATUS
// ==========================================

function renderCurrentLesson(day, nowMinutes) {
  const lessons = schedule[day] || [];
  const isToday = day === getCurrentDay();
  const isWeekend = day >= 5;

  elements.breakMessage.classList.remove("visible");
  elements.liveIndicator.classList.remove("visible");

  elements.progressFill.style.width = "0%";
  elements.progressPercent.textContent = "0%";

  if (isWeekend || lessons.length === 0) {
    showRest();
    return;
  }

  if (!isToday) {
    showPreview(day);
    return;
  }

  currentLessonIndex = -1;
  nextLessonIndex = -1;

  for (let i = 0; i < lessons.length; i++) {
    const start = getMinutes(lessonTimes[i][0]);
    const end = getMinutes(lessonTimes[i][1]);

    if (nowMinutes >= start && nowMinutes < end) {
      currentLessonIndex = i;
    }

    if (nowMinutes < start && nextLessonIndex === -1) {
      nextLessonIndex = i;
    }
  }

  // Сейчас идёт урок

  if (currentLessonIndex !== -1) {
    const index = currentLessonIndex;
    const lesson = lessons[index];
    const times = lessonTimes[index];

    const start = getMinutes(times[0]);
    const end = getMinutes(times[1]);

    const passed = nowMinutes - start;
    const remaining = end - nowMinutes;
    const percent = Math.min(100, (passed / (end - start)) * 100);

    elements.currentSubject.textContent = lesson[0];

    elements.currentRoom.textContent =
      lesson[1] === "—"
        ? "Кабинет не указан"
        : `Кабинет ${lesson[1]}`;

    elements.subjectIcon.textContent = getSubjectIcon(lesson[0]);

    elements.lessonStart.textContent = times[0];
    elements.lessonEnd.textContent = times[1];

    elements.timeLeft.textContent =
      `Осталось ${formatRemaining(remaining)}`;

    elements.progressFill.style.width = percent + "%";
    elements.progressPercent.textContent =
      Math.floor(percent) + "%";

    elements.liveIndicator.classList.add("visible");

    showNextLesson(nextLessonIndex, day);

    return;
  }

  // До первого урока

  if (nowMinutes < getMinutes("08:00")) {
    showUpcoming(day, 0);
    return;
  }

  // Перемена

  if (nextLessonIndex !== -1) {
    showBreak(day, nextLessonIndex);
    return;
  }

  // Все уроки закончились

  showRest();
}

// ==========================================
// STATUS SCREENS
// ==========================================

function showRest() {
  elements.currentSubject.textContent = "отдых;)";
  elements.currentRoom.textContent = "Можно расслабиться 😎";
  elements.subjectIcon.textContent = "🌙";

  elements.lessonStart.textContent = "—";
  elements.lessonEnd.textContent = "—";

  elements.timeLeft.textContent = "На сегодня всё";
  elements.progressFill.style.width = "0%";

  elements.nextSubject.textContent = "Свободное время";
  elements.nextDetails.textContent = "Уроков больше нет";

  elements.breakMessage.classList.remove("visible");
}

function showPreview(day) {
  const lessons = schedule[day] || [];

  elements.currentSubject.textContent = "Расписание";
  elements.currentRoom.textContent = "Другой день";
  elements.subjectIcon.textContent = "📚";

  elements.lessonStart.textContent = "—";
  elements.lessonEnd.textContent = "—";
  elements.timeLeft.textContent = "Выбранный день";

  elements.nextSubject.textContent =
    lessons[0]?.[0] || "Отдых";

  elements.nextDetails.textContent = lessons.length
    ? `08:00 — 08:45 · каб. ${lessons[0][1]}`
    : "Уроков нет";

  elements.breakMessage.classList.remove("visible");
}

function showUpcoming(day, index) {
  const lesson = schedule[day][index];
  const times = lessonTimes[index];

  elements.currentSubject.textContent = lesson[0];
  elements.currentRoom.textContent =
    lesson[1] === "—" ? "Кабинет не указан" : `Кабинет ${lesson[1]}`;

  elements.subjectIcon.textContent = getSubjectIcon(lesson[0]);

  elements.lessonStart.textContent = times[0];
  elements.lessonEnd.textContent = times[1];

  const remaining = getMinutes(times[0]) - getCurrentMinutes();

  elements.timeLeft.textContent =
    `До начала ${formatRemaining(remaining)}`;

  elements.nextSubject.textContent = lesson[0];
  elements.nextDetails.textContent =
    `${times[0]} — ${times[1]} · каб. ${lesson[1]}`;

  elements.progressFill.style.width = "0%";
}

function showBreak(day, nextIndex) {
  const next = schedule[day][nextIndex];
  const times = lessonTimes[nextIndex];

  const previousIndex = nextIndex - 1;
  const previousEnd = previousIndex >= 0
    ? getMinutes(lessonTimes[previousIndex][1])
    : getCurrentMinutes();

  const breakEnd = getMinutes(times[0]);
  const remaining = Math.max(0, breakEnd - getCurrentMinutes());

  elements.currentSubject.textContent = "Перемена";
  elements.currentRoom.textContent = "Немного отдыха ☕";
  elements.subjectIcon.textContent = "☕";

  elements.lessonStart.textContent =
    formatTime(new Date(2000, 0, 1, 0, previousEnd));

  elements.lessonEnd.textContent = times[0];

  elements.timeLeft.textContent =
    `До урока ${formatRemaining(remaining)}`;

  elements.breakMessage.classList.add("visible");

  elements.breakTime.textContent =
    `${next[0]} · ${times[0]} · каб. ${next[1]}`;

  elements.nextSubject.textContent = next[0];
  elements.nextDetails.textContent =
    `${times[0]} — ${times[1]} · каб. ${next[1]}`;
}

function showNextLesson(index, day) {
  if (index === -1) {
    elements.nextSubject.textContent = "На сегодня всё";
    elements.nextDetails.textContent = "Можно отдыхать 😎";
    return;
  }

  const lesson = schedule[day][index];
  const times = lessonTimes[index];

  elements.nextSubject.textContent = lesson[0];

  elements.nextDetails.textContent =
    `${times[0]} — ${times[1]} · каб. ${lesson[1]}`;
}

// ==========================================
// MAIN RENDER
// ==========================================

function render() {
  const day = selectedDay;
  const now = getNow();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  elements.dayName.textContent = dayNames[day];

  elements.dayDate.textContent =
    day === getCurrentDay()
      ? `Сегодня · ${getSelectedDateLabel()}`
      : getSelectedDateLabel();

  elements.currentTime.textContent =
    day === getCurrentDay()
      ? formatTime(now)
      : "Просмотр";

  renderCurrentLesson(day, nowMinutes);
  renderLessonList(day, nowMinutes);
}

// ==========================================
// FILTERS
// ==========================================

document.querySelectorAll(".filter-button").forEach(button => {
  button.addEventListener("click", () => {
    currentFilter = button.dataset.filter;

    document.querySelectorAll(".filter-button").forEach(btn => {
      btn.classList.toggle("active", btn === button);
    });

    render();
  });
});

// ==========================================
// EDITING
// ==========================================

function openPinModal() {
  $("pinInput").value = "";
  $("pinError").textContent = "";

  $("pinModal").classList.add("open");

  setTimeout(() => $("pinInput").focus(), 100);
}

$("editButton").addEventListener("click", openPinModal);

$("closePin").addEventListener("click", () => {
  $("pinModal").classList.remove("open");
});

$("confirmPin").addEventListener("click", () => {
  const pin = $("pinInput").value;

  if (pin !== PIN_CODE) {
    $("pinError").textContent = "Неверный PIN-код";
    return;
  }

  $("pinModal").classList.remove("open");
  openEditor();
});

$("pinInput").addEventListener("keydown", event => {
  if (event.key === "Enter") {
    $("confirmPin").click();
  }
});

function openEditor() {
  editingDay = getCurrentDay();

  $("editDay").value = editingDay;

  renderEditor();

  $("editModal").classList.add("open");
}

$("closeModal").addEventListener("click", () => {
  $("editModal").classList.remove("open");
});

$("editDay").addEventListener("change", event => {
  editingDay = Number(event.target.value);
  renderEditor();
});

function renderEditor() {
  const container = $("editLessons");
  const lessons = schedule[editingDay] || [];

  container.innerHTML = "";

  if (editingDay >= 5) {
    const text = document.createElement("p");
    text.textContent = "В этот день выходной.";
    text.style.color = "#a1aec7";
    text.style.marginBottom = "15px";
    container.appendChild(text);
    return;
  }

  for (let i = 0; i < 7; i++) {
    const lesson = lessons[i] || ["", "—"];

    const row = document.createElement("div");
    row.className = "edit-lesson";

    const number = document.createElement("span");
    number.textContent = i + 1;

    const subject = document.createElement("input");
    subject.type = "text";
    subject.placeholder = "Предмет";
    subject.maxLength = 70;
    subject.value = lesson[0];

    subject.dataset.field = "subject";
    subject.dataset.index = i;

    const room = document.createElement("input");
    room.type = "text";
    room.placeholder = "Каб.";
    room.maxLength = 20;
    room.value = lesson[1];

    room.dataset.field = "room";
    room.dataset.index = i;

    row.append(number, subject, room);
    container.appendChild(row);
  }
}

function collectEditorData() {
  const result = [];

  for (let i = 0; i < 7; i++) {
    const subjectInput = document.querySelector(
      `.edit-lesson input[data-field="subject"][data-index="${i}"]`
    );

    const roomInput = document.querySelector(
      `.edit-lesson input[data-field="room"][data-index="${i}"]`
    );

    if (!subjectInput || !roomInput) continue;

    const subject = subjectInput.value.trim();
    const room = roomInput.value.trim() || "—";

    if (subject) {
      result.push([subject, room]);
    }
  }

  return result;
}

$("saveSchedule").addEventListener("click", async () => {
  if (editingDay >= 5) return;

  const button = $("saveSchedule");

  const newLessons = collectEditorData();

  if (newLessons.length === 0) {
    alert("Добавь хотя бы один урок.");
    return;
  }

  button.disabled = true;
  button.textContent = "Сохраняем...";

  schedule[editingDay] = newLessons;

  saveLocal();
  render();

  const success = await saveToFirebase();

  button.disabled = false;
  button.textContent = "Сохранить изменения";

  if (success) {
    $("editModal").classList.remove("open");
  }
});

// ==========================================
// WEATHER
// ==========================================

const weatherBackground = $("weatherBackground");

function getWeatherInfo(code) {
  if (code === 0) {
    return { emoji: "☀️", text: "Ясно", type: "sunny" };
  }

  if ([1, 2].includes(code)) {
    return { emoji: "🌤️", text: "Переменная облачность", type: "cloudy" };
  }

  if (code === 3) {
    return { emoji: "☁️", text: "Облачно", type: "cloudy" };
  }

  if ([45, 48].includes(code)) {
    return { emoji: "🌫️", text: "Туман", type: "cloudy" };
  }

  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99].includes(code)) {
    return { emoji: "🌧️", text: "Дождь", type: "rainy" };
  }

  if ([71, 73, 75, 77, 85, 86].includes(code)) {
    return { emoji: "❄️", text: "Снег", type: "snowy" };
  }

  return { emoji: "🌤️", text: "Погода", type: "cloudy" };
}

async function loadWeather() {
  try {
    const url =
      "https://api.open-meteo.com/v1/forecast" +
      "?latitude=42.3417" +
      "&longitude=69.5901" +
      "&current=temperature_2m,weather_code,is_day" +
      "&timezone=Asia%2FAlmaty";

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error("Weather request failed");
    }

    const data = await response.json();

    weatherTemperature = Math.round(
      data.current.temperature_2m
    );

    weatherCode = data.current.weather_code;
    weatherIsDay = Boolean(data.current.is_day);

    updateWeatherUI();

  } catch (error) {
    console.error("Weather error:", error);

    elements.tempValue.textContent = "--°";
    elements.weatherText.textContent = "Шымкент";
  }
}

function updateWeatherUI() {
  const info = getWeatherInfo(weatherCode);

  elements.tempValue.textContent =
    weatherTemperature + "°";

  elements.weatherEmoji.textContent = info.emoji;

  elements.weatherText.textContent =
    `Шымкент · ${weatherTemperature}°`;

  weatherBackground.className = "weather-background";

  weatherBackground.classList.add(info.type);

  if (weatherIsDay) {
    weatherBackground.classList.add("day");
    document.body.classList.add("light-mode");
    document.body.classList.remove("night-mode");
  } else {
    weatherBackground.classList.add("night");
    document.body.classList.remove("light-mode");
    document.body.classList.add("night-mode");
  }

  startWeatherAnimation(info.type);
}

// ==========================================
// RAIN AND SNOW CANVAS
// ==========================================

const canvas = $("weatherCanvas");
const ctx = canvas.getContext("2d");

let particles = [];
let animationType = "none";
let animationFrame = null;

function resizeCanvas() {
  const ratio = window.devicePixelRatio || 1;

  canvas.width = window.innerWidth * ratio;
  canvas.height = window.innerHeight * ratio;

  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}

window.addEventListener("resize", resizeCanvas);

resizeCanvas();

function createParticles(type) {
  particles = [];

  const count = type === "rainy" ? 160 : 100;

  for (let i = 0; i < count; i++) {
    particles.push({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      speed: type === "rainy"
        ? 8 + Math.random() * 8
        : 0.8 + Math.random() * 2.5,
      size: type === "rainy"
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

  } else if (animationType === "snowy") {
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
    animationFrame = requestAnimationFrame(drawWeather);
  }
}

function startWeatherAnimation(type) {
  animationType = type === "rainy" || type === "snowy"
    ? type
    : "none";

  if (animationFrame) {
    cancelAnimationFrame(animationFrame);
    animationFrame = null;
  }

  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

  if (animationType !== "none") {
    createParticles(animationType);
    drawWeather();
  }
}

// ==========================================
// AUTOMATIC CLOCK
// ==========================================

function updateClock() {
  const now = getNow();

  if (selectedDay === getCurrentDay()) {
    elements.currentTime.textContent = formatTime(now);
  }

  const previousDay = selectedDay;
  const currentDay = getCurrentDay();

  // При наступлении нового дня переключаемся на него,
  // только если пользователь смотрел предыдущий текущий день.
  if (previousDay === currentDay) {
    render();
  } else if (previousDay === (currentDay + 6) % 7) {
    selectedDay = currentDay;
    render();
  }
}

// ==========================================
// START
// ==========================================

function init() {
  selectedDay = getCurrentDay();

  loadLocal();

  render();

  connectFirebase();

  loadWeather();

  setInterval(updateClock, 1000);

  // Погоду обновляем каждые 15 минут.
  setInterval(loadWeather, 15 * 60 * 1000);

  console.log("Расписание запущено 💜");
}

init();
