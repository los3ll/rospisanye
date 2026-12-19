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

const dayDuration = 86400000;
const timezoneOffset = 5 * 3600000;

const reducedMotion = window.matchMedia(
  "(prefers-reduced-motion: reduce)"
);

let schedule = JSON.parse(JSON.stringify(defaultSchedule));

let today = getDayNumber();
let selectedDate = today;

let lastHeroKey = "";
let lastLessonsKey = "";
let lastMinute = -1;

let db = null;
let scheduleRef = null;
let firebaseReady = false;
let firebaseError = "";
let isSaving = false;
let originalLessons = "";

function getLocalTime() {
  return Date.now() + timezoneOffset;
}

function getDayNumber() {
  return Math.floor(getLocalTime() / dayDuration);
}

function getWeekday(date) {
  return (date + 3) % 7;
}

function getCurrentMinutes() {
  return Math.floor(getLocalTime() / 60000) % 1440;
}

function getMinutes(value) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function getDateLabel(date) {
  return new Date(date * dayDuration).toLocaleDateString(
    "ru-RU",
    {
      timeZone: "UTC",
      day: "numeric",
      month: "long"
    }
  );
}

function setText(id, value) {
  const element = $(id);

  if (element.textContent !== value) {
    element.textContent = value;
  }
}

function normalizeSchedule(data) {
  const result = {};

  for (let day = 0; day < 7; day++) {
    const source = data?.[day];

    if (day >= 5) {
      result[day] = [];
      continue;
    }

    if (!Array.isArray(source)) {
      result[day] = JSON.parse(
        JSON.stringify(defaultSchedule[day])
      );

      continue;
    }

    result[day] = source
      .slice(0, 7)
      .map(lesson => {
        const subject = Array.isArray(lesson)
          ? lesson[0]
          : lesson?.subject;

        const room = Array.isArray(lesson)
          ? lesson[1]
          : lesson?.room;

        return [
          String(subject || "").trim().slice(0, 70),
          String(room || "—").trim().slice(0, 20)
        ];
      })
      .filter(lesson => lesson[0]);
  }

  return result;
}

function serializeSchedule(data) {
  const result = {};

  for (let day = 0; day < 7; day++) {
    result[day] = (data[day] || []).map(lesson => ({
      subject: lesson[0],
      room: lesson[1] || "—"
    }));
  }

  return result;
}

function loadLocal() {
  try {
    const saved = localStorage.getItem("classSchedule");

    if (saved) {
      schedule = normalizeSchedule(JSON.parse(saved));
    }
  } catch {}
}

function saveLocal() {
  try {
    localStorage.setItem(
      "classSchedule",
      JSON.stringify(schedule)
    );
  } catch {}
}

function loadFirebaseScript(name) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");

    script.src =
      "https://www.gstatic.com/firebasejs/10.12.2/firebase-" +
      name +
      "-compat.js";

    script.onload = resolve;

    script.onerror = () => {
      reject(new Error("Не удалось загрузить Firebase"));
    };

    document.head.appendChild(script);
  });
}

async function connectFirebase() {
  try {
    if (!window.firebase) {
      await loadFirebaseScript("app");
    }

    if (!window.firebase.firestore) {
      await loadFirebaseScript("firestore");
    }

    if (!firebase.apps.length) {
      firebase.initializeApp(firebaseConfig);
    }

    db = firebase.firestore();

    scheduleRef = db.collection("schedule").doc("main");

    scheduleRef.onSnapshot(
      {
        includeMetadataChanges: true
      },
      snapshot => {
        if (snapshot.metadata.hasPendingWrites) return;

        if (!snapshot.exists && snapshot.metadata.fromCache) {
          return;
        }

        if (snapshot.exists) {
          const data = snapshot.data();

          if (!data.days) {
            firebaseReady = false;
            firebaseError = "Не найдено расписание";
            return;
          }

          const updated = normalizeSchedule(data.days);

          if (
            JSON.stringify(updated) !== JSON.stringify(schedule)
          ) {
            schedule = updated;
            saveLocal();
            render();
          }
        }

        firebaseReady = true;
        firebaseError = "";
      },
      error => {
        firebaseReady = false;
        firebaseError = error.code || error.message;
      }
    );

  } catch (error) {
    firebaseReady = false;
    firebaseError = error.message;
  }
}

async function saveFirebase(day, lessons) {
  if (!firebaseReady || !scheduleRef) {
    throw new Error(
      firebaseError || "Нет подключения к Firebase"
    );
  }

  const formatted = lessons.map(lesson => ({
    subject: lesson[0],
    room: lesson[1] || "—"
  }));

  const previous = originalLessons;

  await db.runTransaction(async transaction => {
    const snapshot = await transaction.get(scheduleRef);

    const updatedAt =
      firebase.firestore.FieldValue.serverTimestamp();

    if (snapshot.exists) {
      const remote = normalizeSchedule(snapshot.data().days);

      if (JSON.stringify(remote[day]) !== previous) {
        throw new Error(
          "Этот день уже изменили. Открой редактор заново."
        );
      }

      transaction.set(
        scheduleRef,
        {
          days: {
            [day]: formatted
          },
          updatedAt
        },
        {
          merge: true
        }
      );

    } else {
      const updated = {
        ...schedule,
        [day]: lessons
      };

      transaction.set(scheduleRef, {
        days: serializeSchedule(updated),
        updatedAt
      });
    }
  });
}

function animateElement(element, direction = 0, delay = 0) {
  if (
    !element ||
    !element.animate ||
    reducedMotion.matches
  ) {
    return;
  }

  element.getAnimations().forEach(animation => {
    animation.cancel();
  });

  const opacity = getComputedStyle(element).opacity;

  element.animate(
    [
      {
        opacity: 0,
        transform: `translate3d(${direction * 15}px, 8px, 0)`
      },
      {
        opacity,
        transform: "translate3d(0, 0, 0)"
      }
    ],
    {
      duration: 320,
      delay,
      easing: "cubic-bezier(.22,.61,.36,1)",
      fill: "backwards"
    }
  );
}

function getDayState(day, minute) {
  const lessons = schedule[day] || [];

  if (day >= 5 || !lessons.length) {
    return { type: "rest" };
  }

  if (selectedDate !== today) {
    return {
      type: "preview",
      index: 0
    };
  }

  if (minute < 480) {
    return { type: "rest" };
  }

  for (let i = 0; i < lessons.length; i++) {
    const start = getMinutes(times[i][0]);
    const end = getMinutes(times[i][1]);

    if (minute >= start && minute < end) {
      return {
        type: "lesson",
        index: i,
        remaining: end - minute
      };
    }

    if (minute < start && i > 0) {
      return {
        type: "break",
        index: i,
        remaining: start - minute
      };
    }
  }

  return { type: "rest" };
}

function roomLabel(room) {
  if (!room || room === "—") return "";
  return `Кабинет ${room}`;
}

function showNext(day, index) {
  const lesson = schedule[day]?.[index];

  if (!lesson) {
    $("nextCard").hidden = true;
    return;
  }

  $("nextCard").hidden = false;

  setText("nextSubject", lesson[0]);

  const room = lesson[1] && lesson[1] !== "—"
    ? ` · каб. ${lesson[1]}`
    : "";

  setText(
    "nextDetails",
    `${times[index][0]} — ${times[index][1]}${room}`
  );
}

function renderStatus(day, minute, direction = 0) {
  const state = getDayState(day, minute);
  const lessons = schedule[day] || [];

  const key = JSON.stringify([
    selectedDate,
    state.type,
    state.index,
    lessons[state.index],
    lessons[(state.index ?? -2) + 1]
  ]);

  const changed = key !== lastHeroKey;

  lastHeroKey = key;

  const resting = state.type === "rest";

  $("heroContent").hidden = resting;
  $("restMessage").hidden = !resting;

  if (resting) {
    $("nextCard").hidden = true;

    if (changed) {
      animateElement($("restMessage"), direction);
    }

    return;
  }

  const index = state.index;

  if (state.type === "lesson" || state.type === "preview") {
    const lesson = lessons[index];

    setText("currentSubject", lesson[0]);
    setText("currentRoom", roomLabel(lesson[1]));

    setText("lessonStart", times[index][0]);
    setText("lessonEnd", times[index][1]);

    setText(
      "timeLeft",
      state.type === "lesson"
        ? `Осталось ${state.remaining} мин`
        : ""
    );

    showNext(day, index + 1);
  }

  if (state.type === "break") {
    setText("currentSubject", "Перемена ☕");
    setText("currentRoom", "");

    setText("lessonStart", times[index - 1][1]);
    setText("lessonEnd", times[index][0]);

    setText(
      "timeLeft",
      `До урока ${state.remaining} мин`
    );

    showNext(day, index);
  }

  if (changed) {
    animateElement($("heroContent"), direction);

    if (!$("nextCard").hidden) {
      animateElement($("nextCard"), direction, 50);
    }
  }
}

function renderLessons(day, minute, direction = 0) {
  const lessons = schedule[day] || [];
  const isToday = selectedDate === today;

  $("lessonsCard").hidden = !lessons.length || day >= 5;

  const states = lessons.map((lesson, index) => {
    const start = getMinutes(times[index][0]);
    const end = getMinutes(times[index][1]);

    return {
      current: isToday && minute >= start && minute < end,
      passed: isToday && minute >= end
    };
  });

  const key = JSON.stringify([
    selectedDate,
    lessons,
    states
  ]);

  if (key === lastLessonsKey) return;

  lastLessonsKey = key;

  const list = $("lessonList");

  list.replaceChildren();

  if (!lessons.length || day >= 5) return;

  lessons.forEach((lesson, index) => {
    const state = states[index];

    const item = document.createElement("div");

    item.className = "lesson-item";

    if (state.current) {
      item.classList.add("current");
    }

    if (state.passed) {
      item.classList.add("passed");
    }

    const number = document.createElement("div");
    number.className = "lesson-number";
    number.textContent = index + 1;

    const details = document.createElement("div");
    details.className = "lesson-details";

    const subject = document.createElement("h3");
    subject.textContent = lesson[0];

    const room = document.createElement("p");
    room.textContent = roomLabel(lesson[1]);

    details.append(subject, room);

    const hours = document.createElement("div");
    hours.className = "lesson-hours";

    hours.textContent =
      `${times[index][0]} — ${times[index][1]}`;

    item.append(number, details, hours);

    list.appendChild(item);

    animateElement(item, direction, index * 30);
  });
}

function render(direction = 0) {
  const currentDay = getDayNumber();

  if (currentDay !== today) {
    if (selectedDate === today) {
      selectedDate = currentDay;
    }

    today = currentDay;
  }

  const day = getWeekday(selectedDate);
  const minute = getCurrentMinutes();

  setText("dayName", days[day]);
  setText("dayDate", getDateLabel(selectedDate));

  renderStatus(day, minute, direction);
  renderLessons(day, minute, direction);
}

function changeDay(amount) {
  selectedDate += amount;

  render(amount);

  animateElement($("todayButton"), amount);
}

$("prevDay").onclick = () => changeDay(-1);

$("nextDay").onclick = () => changeDay(1);

$("todayButton").onclick = () => {
  if (selectedDate === getDayNumber()) return;

  selectedDate = getDayNumber();

  render();

  animateElement($("todayButton"));
};

function openPin() {
  $("pinInput").value = "";

  setText("pinError", "");

  $("pinModal").classList.add("open");

  setTimeout(() => {
    $("pinInput").focus();
  }, 100);
}

function closePin() {
  $("pinModal").classList.remove("open");
  $("pinInput").value = "";
}

function closeEditor() {
  if (isSaving) return;

  $("editModal").classList.remove("open");
}

$("editButton").onclick = openPin;
$("closePin").onclick = closePin;
$("closeModal").onclick = closeEditor;

$("confirmPin").onclick = () => {
  if ($("pinInput").value !== PIN) {
    setText("pinError", "Неверный PIN-код");
    return;
  }

  closePin();

  const day = getWeekday(selectedDate);

  $("editDay").value = day < 5 ? day : 0;

  renderEditor();

  $("editModal").classList.add("open");
};

$("pinInput").addEventListener("keydown", event => {
  if (event.key === "Enter") {
    $("confirmPin").click();
  }
});

$("pinModal").onclick = event => {
  if (event.target === $("pinModal")) {
    closePin();
  }
};

$("editModal").onclick = event => {
  if (event.target === $("editModal")) {
    closeEditor();
  }
};

document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    closePin();
    closeEditor();
  }
});

$("editDay").onchange = renderEditor;

function renderEditor() {
  const container = $("editLessons");
  const day = Number($("editDay").value);

  container.replaceChildren();

  setText("saveError", "");

  originalLessons = JSON.stringify(schedule[day]);

  for (let i = 0; i < 7; i++) {
    const lesson = schedule[day][i] || ["", ""];

    const row = document.createElement("div");
    row.className = "edit-lesson";

    const number = document.createElement("span");
    number.textContent = i + 1;

    const subject = document.createElement("input");

    subject.type = "text";
    subject.maxLength = 70;
    subject.placeholder = "Предмет";
    subject.value = lesson[0];

    const room = document.createElement("input");

    room.type = "text";
    room.maxLength = 20;
    room.placeholder = "Каб.";
    room.value = lesson[1] === "—" ? "" : lesson[1];

    row.append(number, subject, room);

    container.appendChild(row);
  }
}

function collectEditor() {
  const result = [];

  document.querySelectorAll(".edit-lesson").forEach(row => {
    const inputs = row.querySelectorAll("input");

    const subject = inputs[0].value.trim();
    const room = inputs[1].value.trim() || "—";

    result.push([subject, room]);
  });

  while (result.length && !result[result.length - 1][0]) {
    result.pop();
  }

  return result;
}

$("saveSchedule").onclick = async () => {
  if (isSaving) return;

  const day = Number($("editDay").value);
  const lessons = collectEditor();

  if (!lessons.length) {
    setText("saveError", "Добавь хотя бы один урок.");
    return;
  }

  if (lessons.some(lesson => !lesson[0])) {
    setText("saveError", "Заполни предметы по порядку.");
    return;
  }

  if (!navigator.onLine) {
    setText("saveError", "Нет подключения к интернету.");
    return;
  }

  isSaving = true;

  $("saveSchedule").disabled = true;
  $("editDay").disabled = true;
  $("editLessons").inert = true;

  setText("saveError", "");
  setText("saveSchedule", "Сохраняем...");

  try {
    await saveFirebase(day, lessons);

    $("editModal").classList.remove("open");

  } catch (error) {
    setText(
      "saveError",
      error.code || error.message || "Ошибка сохранения"
    );
  } finally {
    isSaving = false;

    $("saveSchedule").disabled = false;
    $("editDay").disabled = false;
    $("editLessons").inert = false;

    setText("saveSchedule", "Сохранить изменения");
  }
};

const canvas = $("weatherCanvas");
const ctx = canvas.getContext("2d");

let weatherAnimation = null;
let animationType = "none";
let particles = [];
let lastFrame = 0;

let previewIndex = -1;
let previewTimer = null;
let previewActive = false;

let realWeather = {
  type: "cloudy",
  icon: "☁️",
  day: getCurrentMinutes() >= 360 &&
       getCurrentMinutes() < 1200
};

const weatherTests = [
  { type: "rainy", icon: "🌧️", day: true },
  { type: "snowy", icon: "❄️", day: false },
  { type: "storm", icon: "⛈️", day: false },
  { type: "cloudy", icon: "☁️", day: true },
  { type: "foggy", icon: "🌫️", day: true },
  { type: "drizzle", icon: "🌦️", day: true },
  { type: "hail", icon: "🧊", day: false },
  { type: "sunny", icon: "☀️", day: true },
  { type: "sunny", icon: "🌙", day: false }
];

function resizeCanvas() {
  if (!ctx) return;

  const ratio = Math.min(window.devicePixelRatio || 1, 2);

  canvas.width = window.innerWidth * ratio;
  canvas.height = window.innerHeight * ratio;

  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}

window.addEventListener("resize", resizeCanvas);

function getWeatherInfo(code, day) {
  if (code === 0) {
    return {
      type: "sunny",
      icon: day ? "☀️" : "🌙",
      day
    };
  }

  if ([1, 2, 3].includes(code)) {
    return {
      type: "cloudy",
      icon: day && code < 3 ? "🌤️" : "☁️",
      day
    };
  }

  if ([45, 48].includes(code)) {
    return {
      type: "foggy",
      icon: "🌫️",
      day
    };
  }

  if ([51, 53, 55, 56, 57].includes(code)) {
    return {
      type: "drizzle",
      icon: "🌦️",
      day
    };
  }

  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) {
    return {
      type: "rainy",
      icon: "🌧️",
      day
    };
  }

  if ([71, 73, 75, 77, 85, 86].includes(code)) {
    return {
      type: "snowy",
      icon: "❄️",
      day
    };
  }

  if ([95, 97].includes(code)) {
    return {
      type: "storm",
      icon: "⛈️",
      day
    };
  }

  if ([96, 99].includes(code)) {
    return {
      type: "hail",
      icon: "🧊",
      day
    };
  }

  return {
    type: "cloudy",
    icon: "☁️",
    day
  };
}

function applyWeather(weather) {
  const theme =
    `sky ${weather.type} ${weather.day ? "day" : "night"}`;

  if ($("sky").className !== theme) {
    $("sky").className = theme;
  }

  setText("weatherEmoji", weather.icon);

  startWeatherAnimation(weather.type);
}

async function loadWeather() {
  try {
    const url =
      "https://api.open-meteo.com/v1/forecast" +
      "?latitude=42.3417" +
      "&longitude=69.5901" +
      "&current=temperature_2m,weather_code,is_day" +
      "&timezone=Asia%2FAlmaty";

    const response = await fetch(url, {
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error("Weather unavailable");
    }

    const data = await response.json();

    const current = data.current;

    realWeather = getWeatherInfo(
      current.weather_code,
      Boolean(current.is_day)
    );

    setText(
      "tempValue",
      `${Math.round(current.temperature_2m)}°`
    );

    if (!previewActive) {
      applyWeather(realWeather);
    }

  } catch {
    const minute = getCurrentMinutes();

    realWeather.day = minute >= 360 && minute < 1200;

    if (!previewActive) {
      applyWeather(realWeather);
    }
  }
}

$("weatherButton").onclick = () => {
  previewIndex = (previewIndex + 1) % weatherTests.length;

  previewActive = true;

  clearTimeout(previewTimer);

  $("weatherButton").classList.add("preview");

  applyWeather(weatherTests[previewIndex]);

  previewTimer = setTimeout(() => {
    previewActive = false;
    previewIndex = -1;

    $("weatherButton").classList.remove("preview");

    applyWeather(realWeather);
  }, 15000);
};

function createParticles() {
  const mobile = window.innerWidth < 600;

  const counts = {
    rainy: mobile ? 105 : 190,
    drizzle: mobile ? 65 : 120,
    snowy: mobile ? 70 : 135,
    storm: mobile ? 135 : 230,
    hail: mobile ? 80 : 150
  };

  const count = counts[animationType] || 0;

  particles = Array.from({ length: count }, () => {
    let speed = 400 + Math.random() * 450;
    let size = 10 + Math.random() * 15;

    if (animationType === "snowy") {
      speed = 22 + Math.random() * 55;
      size = 1 + Math.random() * 2.8;
    }

    if (animationType === "drizzle") {
      speed = 200 + Math.random() * 230;
      size = 4 + Math.random() * 5;
    }

    if (animationType === "storm") {
      speed = 550 + Math.random() * 500;
      size = 14 + Math.random() * 20;
    }

    if (animationType === "hail") {
      speed = 400 + Math.random() * 400;
      size = 1.4 + Math.random() * 2;
    }

    return {
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      speed,
      size,
      phase: Math.random() * Math.PI * 2,
      drift: Math.random() * 20 - 10,
      opacity: 0.3 + Math.random() * 0.55
    };
  });
}

function drawWeather(timestamp) {
  if (!ctx || animationType === "none") return;

  const delta = Math.min(
    (timestamp - lastFrame) / 1000,
    0.05
  );

  lastFrame = timestamp;

  const width = window.innerWidth;
  const height = window.innerHeight;

  ctx.clearRect(0, 0, width, height);

  particles.forEach(p => {
    p.y += p.speed * delta;

    if (animationType === "snowy") {
      p.x += (
        Math.sin(timestamp / 1300 + p.phase) * 20 +
        p.drift
      ) * delta;

      ctx.fillStyle =
        `rgba(242,248,255,${p.opacity})`;

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();

    } else if (animationType === "hail") {
      p.x -= 45 * delta;

      ctx.fillStyle =
        `rgba(205,230,255,${p.opacity})`;

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();

    } else {
      const storm = animationType === "storm";
      const drizzle = animationType === "drizzle";

      const wind = storm ? 210 : drizzle ? 35 : 95;

      p.x -= wind * delta;

      const opacity = drizzle
        ? p.opacity * 0.38
        : p.opacity * 0.57;

      ctx.strokeStyle =
        `rgba(190,218,255,${opacity})`;

      ctx.lineWidth = drizzle ? 0.8 : 1.2;

      ctx.beginPath();

      ctx.moveTo(p.x, p.y);

      ctx.lineTo(
        p.x - (wind / p.speed) * p.size,
        p.y + p.size
      );

      ctx.stroke();
    }

    if (p.y > height + 25) {
      p.y = -30;
      p.x = Math.random() * width;
    }

    if (p.x < -25) {
      p.x = width + 25;
    }

    if (p.x > width + 25) {
      p.x = -25;
    }
  });

  weatherAnimation = requestAnimationFrame(drawWeather);
}

function restartWeatherAnimation() {
  if (!ctx) return;

  if (weatherAnimation !== null) {
    cancelAnimationFrame(weatherAnimation);
    weatherAnimation = null;
  }

  ctx.clearRect(
    0,
    0,
    window.innerWidth,
    window.innerHeight
  );

  if (
    animationType === "none" ||
    reducedMotion.matches ||
    document.hidden
  ) {
    return;
  }

  createParticles();

  lastFrame = performance.now();

  weatherAnimation = requestAnimationFrame(drawWeather);
}

function startWeatherAnimation(type) {
  const supported = [
    "rainy",
    "drizzle",
    "snowy",
    "storm",
    "hail"
  ];

  const nextType = supported.includes(type)
    ? type
    : "none";

  if (animationType === nextType) return;

  animationType = nextType;

  restartWeatherAnimation();
}

function updateClock() {
  const minute = Math.floor(getLocalTime() / 60000);

  if (minute === lastMinute) return;

  lastMinute = minute;

  render();
}

document.addEventListener("visibilitychange", () => {
  updateClock();
  restartWeatherAnimation();
});

if (reducedMotion.addEventListener) {
  reducedMotion.addEventListener(
    "change",
    restartWeatherAnimation
  );
}

function init() {
  loadLocal();
  resizeCanvas();
  applyWeather(realWeather);
  updateClock();
  connectFirebase();
  loadWeather();

  setInterval(updateClock, 1000);
  setInterval(loadWeather, 15 * 60 * 1000);
}

init();
