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
  return ((date + 3) % 7 + 7) % 7;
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

  if (element && element.textContent !== value) {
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
  ) return;

  element.getAnimations().forEach(animation => {
    animation.cancel();
  });

  const opacity = getComputedStyle(element).opacity;

  element.animate(
    [
      {
        opacity: 0,
        transform: `translate3d(${direction * 15}px,8px,0)`
      },
      {
        opacity,
        transform: "translate3d(0,0,0)"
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

  if (
    selectedDate !== today ||
    minute < getMinutes(times[0][0])
  ) {
    return {
      type: "preview",
      index: 0
    };
  }

  for (let i = 0; i < lessons.length; i++) {
    const start = getMinutes(times[i][0]);
    const end = getMinutes(times[i][1]);

    if (minute < start) {
      return {
        type: "break",
        index: i,
        remaining: start - minute
      };
    }

    if (minute < end) {
      return {
        type: "lesson",
        index: i,
        remaining: end - minute
      };
    }
  }

  return {
    type: "finished",
    index: 0
  };
}

const lessonLabel = document.querySelector(".hero-symbol");
const nextLabel = document.querySelector(".next-heading");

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

  nextLabel.textContent = `ДАЛЬШЕ · ${index + 1}-Й УРОК`;

  setText("nextSubject", lesson[0]);

  const room = lesson[1] && lesson[1] !== "—"
    ? ` · каб. ${lesson[1]}`
    : "";

  setText(
    "nextDetails",
    `${times[index][0]} — ${times[index][1]}${room}`
  );
}

function renderStatus(day, state, direction = 0) {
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

  $("heroCard").dataset.state = state.type;

  $("heroContent").hidden = resting;
  $("restMessage").hidden = !resting;

  if (resting) {
    lessonLabel.textContent = "";
    $("nextCard").hidden = true;

    if (changed) {
      animateElement($("restMessage"), direction);
    }

    return;
  }

  const index = state.index;
  const lesson = lessons[index];

  lessonLabel.textContent = `${index + 1}-й урок`;

  setText("currentSubject", lesson[0]);
  setText("currentRoom", roomLabel(lesson[1]));

  setText("lessonStart", times[index][0]);
  setText("lessonEnd", times[index][1]);

  let status = "";

  if (state.type === "lesson") {
    status = `Осталось ${state.remaining} мин`;
  } else if (state.type === "break") {
    status = `Перемена · до начала ${state.remaining} мин`;
  } else if (state.type === "finished") {
    status = "Уроки на сегодня закончились";
  }

  setText("timeLeft", status);

  showNext(day, index + 1);

  if (changed) {
    animateElement($("heroContent"), direction);

    if (!$("nextCard").hidden) {
      animateElement($("nextCard"), direction, 50);
    }
  }
}

function renderLessons(day, state, direction = 0) {
  const lessons = schedule[day] || [];

  $("lessonsCard").hidden = state.type === "rest";

  const key = JSON.stringify([
    selectedDate,
    lessons,
    state.type,
    state.index
  ]);

  if (key === lastLessonsKey) return;

  lastLessonsKey = key;

  const list = $("lessonList");

  list.replaceChildren();

  if (!lessons.length || day >= 5) return;

  lessons.forEach((lesson, index) => {
    const item = document.createElement("div");

    item.className = "lesson-item";

    if (state.type === "lesson" && index === state.index) {
      item.classList.add("current");
    }

    if (
      index < state.index ||
      state.type === "finished"
    ) {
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

  const state = getDayState(day, minute);

  renderStatus(day, state, direction);
  renderLessons(day, state, direction);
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
    subject.setAttribute("aria-label", `Предмет ${i + 1}`);

    const room = document.createElement("input");

    room.type = "text";
    room.maxLength = 20;
    room.placeholder = "Каб.";
    room.value = lesson[1] === "—" ? "" : lesson[1];
    room.setAttribute("aria-label", `Кабинет ${i + 1}`);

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

window.addEventListener("resize", () => {
  resizeCanvas();
  restartWeatherAnimation();
});

function getWeatherInfo(code, day) {
  let type = "cloudy";
  let icon = "☁️";

  if (code === 0) {
    type = "sunny";
    icon = day ? "☀️" : "🌙";
  } else if ([1, 2, 3].includes(code)) {
    type = "cloudy";
    icon = day && code < 3 ? "🌤️" : "☁️";
  } else if ([45, 48].includes(code)) {
    type = "foggy";
    icon = "🌫️";
  } else if ([51, 53, 55, 56, 57].includes(code)) {
    type = "drizzle";
    icon = "🌦️";
  } else if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) {
    type = "rainy";
    icon = "🌧️";
  } else if ([71, 73, 75, 77, 85, 86].includes(code)) {
    type = "snowy";
    icon = "❄️";
  } else if (code === 95) {
    type = "storm";
    icon = "⛈️";
  } else if ([96, 99].includes(code)) {
    type = "hail";
    icon = "🧊";
  }

  return { type, icon, day };
}

function applyWeather(weather) {
  const className =
    `sky ${weather.type} ${weather.day ? "day" : "night"}`;

  if ($("sky").className !== className) {
    $("sky").className = className;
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
      opacity: .3 + Math.random() * .55
    };
  });
}

function drawWeather(timestamp) {
  if (!ctx || animationType === "none") return;

  const delta = Math.min(
    (timestamp - lastFrame) / 1000,
    .05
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

      ctx.fillStyle = `rgba(242,248,255,${p.opacity})`;

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (animationType === "hail") {
      p.x -= 45 * delta;

      ctx.fillStyle = `rgba(205,230,255,${p.opacity})`;

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const storm = animationType === "storm";
      const drizzle = animationType === "drizzle";

      const wind = storm ? 210 : drizzle ? 35 : 95;

      p.x -= wind * delta;

      const opacity = drizzle
        ? p.opacity * .38
        : p.opacity * .57;

      ctx.strokeStyle = `rgba(190,218,255,${opacity})`;
      ctx.lineWidth = drizzle ? .8 : 1.2;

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
  ) return;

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

  const nextType = supported.includes(type) ? type : "none";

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

reducedMotion.addEventListener?.(
  "change",
  restartWeatherAnimation
);

function drawEmblem(canvasNode, name) {
  const c = canvasNode.getContext("2d");

  if (!c) return;

  const tau = Math.PI * 2;

  c.setTransform(
    canvasNode.width / 220,
    0,
    0,
    canvasNode.height / 170,
    0,
    0
  );

  c.clearRect(0, 0, 220, 170);

  c.save();

  c.lineJoin = "round";
  c.lineCap = "round";

  function gradient(g, colors) {
    colors.forEach((color, i) => {
      g.addColorStop(i / (colors.length - 1), color);
    });

    return g;
  }

  function ellipse(
    x, y, a, b,
    fill,
    stroke,
    width = 1,
    angle = 0
  ) {
    c.beginPath();

    c.ellipse(x, y, a, b, angle, 0, tau);

    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }

    if (stroke) {
      c.lineWidth = width;
      c.strokeStyle = stroke;
      c.stroke();
    }
  }

  function shape(d, fill, stroke, width = 1) {
    const path = new Path2D(d);

    if (fill) {
      c.fillStyle = fill;
      c.fill(path);
    }

    if (stroke) {
      c.lineWidth = width;
      c.strokeStyle = stroke;
      c.stroke(path);
    }
  }

  function gleam(x, y, size, color) {
    c.save();
    c.translate(x, y);
    c.scale(size, size);

    shape(
      "M0 -1 Q.08 -.06 .82 0 Q.08 .06 0 1 Q-.08 .06 -.82 0 Q-.08 -.06 0 -1",
      color
    );

    c.restore();
  }

  if (name === "sky") {
    ellipse(
      110, 84, 108, 82,
      gradient(
        c.createRadialGradient(110,84,5,110,84,85),
        ["#6295ff77","#4267ef33","#4369ff00"]
      )
    );

    for (let i = 1; i < 36; i++) {
      const r = i % 3 ? .7 : 1.25;

      ellipse(
        14 + (i * 89) % 190,
        10 + (i * 37) % 149,
        r, r,
        "#c4e1ffae"
      );
    }

    c.save();
    c.translate(111,85);
    c.rotate(-.36);

    const rim = gradient(
      c.createLinearGradient(-92,0,92,0),
      ["#7d8eef","#cfedff","#9da9ff","#869dff"]
    );

    function rings() {
      ellipse(0,0,101,23,null,"#a9beff80",1);
      ellipse(0,0,94,20,null,rim,5);
      ellipse(0,0,86,17,null,"#e0ecffc9",1.6);
      ellipse(0,0,80,15,null,"#6583ff8c",4);
    }

    rings();

    ellipse(
      0,0,54,54,
      gradient(
        c.createRadialGradient(-18,-41,0,-14,-32,85),
        [
          "#edfbff",
          "#92c9ff",
          "#6693f5",
          "#4a58bc",
          "#272461"
        ]
      ),
      "#b0d5ff9c"
    );

    c.save();
    c.clip();

    for (let i = 0; i < 9; i++) {
      const y = -55 + i * 11;

      shape(
        `M-60 ${y} q50 27 130 -3`,
        null,
        i % 2 ? "#b5e1ff30" : "#4846a224",
        i % 3 ? 7 : 2
      );
    }

    c.restore();

    c.beginPath();
    c.rect(-110,0,220,40);
    c.clip();

    rings();

    c.restore();

    gleam(40,48,12,"#e9fbff");
    gleam(169,23,7,"#c9ebff");
    gleam(177,119,10,"#fff3b8");
    gleam(61,145,6,"white");

    ellipse(33,70,4,4,"#96cfff");

    ellipse(
      186,95,6,6,
      gradient(
        c.createLinearGradient(183,88,187,100),
        ["#ffedc6","#fb9d7b"]
      )
    );
  }

  if (name === "sakura") {
    shape(
      "M222 7 Q185 55 149 57 Q111 59 67 112 Q121 63 161 66 Q184 62 222 29Z",
      "#81515d"
    );

    shape(
      "M159 61 Q136 35 85 29 M180 52 Q173 108 125 138 M116 78 L65 65",
      null,
      "#925c66",
      3
    );

    const leaves = [
      [102,41,-.75],
      [176,72,.15],
      [66,105,-1.9],
      [145,117,1.1],
      [173,61,2.9]
    ];

    for (const [x,y,a] of leaves) {
      c.save();

      c.translate(x,y);
      c.rotate(a);

      shape(
        "M0 0Q-18 -18 0 -39 Q17 -16 0 0",
        "#8caa84"
      );

      shape(
        "M0 -3L0 -29",
        null,
        "#e6f3c3",
        1
      );

      c.restore();
    }

    const flowers = [
      [85,32,15],
      [75,71,18],
      [138,128,17],
      [181,37,26],
      [161,84,30],
      [92,107,24],
      [125,58,34]
    ];

    for (const [x,y,r] of flowers) {
      c.save();

      c.translate(x,y);
      c.scale(r/32,r/32);
      c.rotate(x);

      for (let i = 0; i < 5; i++) {
        c.rotate(tau/5);

        shape(
          "M0 1 C-19 -8 -18 -31 -4 -32 L0 -28 L4 -32 C18 -31 19 -8 0 1",
          gradient(
            c.createLinearGradient(0,-32,0,0),
            ["#fffafc","#ffcbdf","#ef769c"]
          ),
          "#e787a581",
          .9
        );
      }

      for (let i = 0; i < 10; i++) {
        c.rotate(tau/10);

        shape("M0 0L0 -10",null,"#bf446d",.8);

        ellipse(0,-10,1.55,1.55,"#ed9f43");
      }

      ellipse(0,0,4,4,"#e9a036");

      c.restore();
    }

    gleam(47,52,9,"#db829c");
    gleam(188,132,8,"#cf7b98");
  }

  if (name === "paper") {
    const pen = "#224e98";

    c.rotate(-.05);

    c.setLineDash([5,6]);

    shape(
      "M2 131 C33 76 97 107 63 133 C35 155 38 100 95 100",
      null,
      "#4167b4",
      2.3
    );

    c.setLineDash([]);

    shape(
      "M48 67 L187 30 L134 134 L102 102 L80 125 L83 83Z",
      "#fffef7",
      pen,
      3
    );

    shape(
      "M83 83 L185 31 L95 97 L80 125Z",
      "#aec9fe",
      pen,
      2.2
    );

    shape(
      "M95 97 L102 102 L80 125Z",
      "#6887c1",
      pen,
      2
    );

    shape(
      "M49 70 L186 29 L135 136 M158 121 L174 110 M165 129 L186 126 M49 47 L39 36 M63 42 L59 23",
      null,
      pen,
      1.6
    );

    shape(
      "M40 84 q-8 -13 -16 -7 q-7 7 13 20 q20 -16 14 -21 q-6 -6 -11 8",
      "#f69999",
      "#c74955",
      1.7
    );
  }

  if (name === "aero") {
    const leaves = [
      [117,128,-1.03,81],
      [129,131,.64,100],
      [144,139,1.18,55]
    ];

    for (const [x,y,angle,len] of leaves) {
      c.save();

      c.translate(x,y);
      c.rotate(angle);
      c.scale(len/85,len/85);

      shape(
        "M0 0Q-47 -41 2 -87 Q38 -32 0 0",
        gradient(
          c.createLinearGradient(-21,0,19,0),
          ["#329e36","#d2f448","#56b719"]
        ),
        "#f1ffab"
      );

      shape(
        "M0 0Q-6 -45 2 -84",
        null,
        "#f9ffa0",
        1.6
      );

      c.restore();
    }

    const bubbles = [
      [55,42,17],
      [154,33,10],
      [104,83,50],
      [158,116,20],
      [45,124,8]
    ];

    for (const [x,y,r] of bubbles) {
      c.save();

      c.translate(x,y);
      c.scale(r/50,r/50);

      ellipse(
        0,0,50,50,
        gradient(
          c.createRadialGradient(11,20,0,0,0,54),
          [
            "#d4ffff8a",
            "#5df7f798",
            "#30b9eaad",
            "#137bcecc",
            "#9fffff"
          ]
        ),
        "#ffffff",
        2
      );

      ellipse(
        -6,-24,37,20,
        gradient(
          c.createLinearGradient(0,-41,0,-3),
          ["#ffffffed","#ffffff00"]
        ),
        null,
        1,
        -.32
      );

      ellipse(-23,-30,10,4,"#fff",null,1,-.65);

      shape(
        "M-22 36Q20 57 40 11 Q33 52 -22 36",
        "#fff"
      );

      c.restore();
    }

    gleam(133,43,13,"#fff");
  }

  if (name === "terminal") {
    c.translate(110,85);
    c.rotate(.23);

    c.shadowBlur = 5;
    c.shadowColor = "#54ffc4";

    for (let i = -5; i <= 5; i++) {
      const y = i * 10;

      ellipse(
        0,y,
        Math.sqrt(3481-y*y),
        7,
        null,
        "#70ffc489",
        1.15
      );

      if (i >= 0) {
        ellipse(
          0,0,
          2+i*11.4,
          59,
          null,
          "#6af7bc",
          .9
        );
      }
    }

    ellipse(0,0,59,59,null,"#b4ffdd",1.2);
    ellipse(0,0,94,15,null,"#6deca6",1.3,-.59);
    ellipse(75,-52,4,4,"#dbffcc");
  }

  if (name === "retro") {
    function box(x,y,w,h,color) {
      c.fillStyle = color;
      c.fillRect(x,y,w,h);
    }

    function bevel(x,y,w,h) {
      box(x-2,y-2,w+4,h+4,"#1e2347");
      box(x,y,w,h,"#7c8395");
      box(x,y,w-5,h-5,"#fff");
      box(x+5,y+5,w-10,h-10,"#c5cad4");
    }

    bevel(78,103,64,31);
    bevel(48,127,124,19);
    bevel(44,20,132,98);

    box(56,32,106,68,"#535975");
    box(60,36,103,64,"#193d94");
    box(62,37,98,60,"#529df5");

    box(84,55,10,16,"#111a44");
    box(126,55,10,16,"#111a44");

    box(92,79,6,6,"#111a44");
    box(98,85,24,5,"#111a44");
    box(122,79,6,6,"#111a44");

    box(147,105,12,5,"#24be4d");

    shape(
      "M148 76V136L163 122L176 146L188 140L174 116L196 116Z",
      "white",
      "#181b30",
      4
    );

    for (const [x,y] of [[27,107],[189,43],[20,56]]) {
      box(x-2,y-9,5,19,"#fff899");
      box(x-9,y-2,19,5,"#fff899");
    }
  }

  c.restore();
}

function setupThemes() {
  const sticker = document.querySelector(".brand-icon");

  try {
    const probe = document.createElement("canvas")
      .getContext("2d");

    if (probe) {
      probe.font =
        '28px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

      probe.fillText(sticker.textContent,2,30);

      const rgba = probe.getImageData(0,0,44,40).data;

      if (!rgba.some(
        (v,i) => i % 4 === 0 && v > rgba[i+2] + 40
      )) {
        sticker.textContent = "🙄";
      }
    }
  } catch {
    sticker.textContent = "🙄";
  }

  const html = document.documentElement;

  const { key, valid, paint } = window.scheduleAppearance;

  const panel = $("themePanel");

  const radios = [
    ...panel.querySelectorAll('input[name="theme"]')
  ];

  const art = $("themeArt");
  const scene = $("scenery");
  const sky = $("sky");
  const warning = $("storageWarning");

  let current = html.dataset.theme;
  let transition = null;
  let generation = 0;
  let fallbackTimer;
  let lastSwitch = -Infinity;
  let paintDeadline;

  function fillScene(name) {
    sky.dataset.scene = name;

    scene.replaceChildren();

    const total = {
      sky: 21,
      sakura: 23,
      aero: 13,
      retro: 5
    }[name] || 0;

    for (let i = 0; i < total; i++) {
      const piece = document.createElement("i");

      const size = (i * 17 % 23) / 23;

      piece.style.cssText = [
        "left:" + (i * 47 + 3) % 99 + "%",
        "top:" + (i * 31 + 5) % 99 + "%",
        "--size:" + (.55 + size * .85),
        "--wind:" + (i % 2 ? -1 : 1),
        "animation-delay:-" + (i * 3.79 + .32) + "s",
        "animation-duration:" +
          (name === "sky"
            ? 4 + i % 5
            : 14 + i % 11) +
          "s"
      ].join(";");

      scene.append(piece);
    }
  }

  function apply(name) {
    if (name === current && sky.dataset.scene) return;

    current = name;

    paint(name);
    fillScene(name);
    drawEmblem(art, name);
  }

  function check(name) {
    for (const radio of radios) {
      radio.checked = radio.value === name;

      radio.closest("label").classList.toggle(
        "selected",
        radio.checked
      );
    }
  }

  function cleanFallback() {
    document.querySelectorAll(
      ".fading-sky,.fading-art"
    ).forEach(element => element.remove());

    html.classList.remove("soft-change");
  }

  function fallback(name) {
    cleanFallback();

    const backdrop = sky.cloneNode(true);

    backdrop.removeAttribute("id");

    backdrop.querySelectorAll("[id]").forEach(element => {
      element.removeAttribute("id");
    });

    backdrop.classList.add("fading-sky");

    const oldWeather = backdrop.querySelector("canvas");

    oldWeather.getContext("2d")?.drawImage(canvas,0,0);

    sky.after(backdrop);

    const oldArt = art.cloneNode();

    oldArt.removeAttribute("id");
    oldArt.className = "fading-art";

    oldArt.getContext("2d")?.drawImage(art,0,0);

    art.after(oldArt);

    html.classList.add("soft-change");

    void html.offsetWidth;

    apply(name);

    clearTimeout(fallbackTimer);

    fallbackTimer = setTimeout(cleanFallback, 360);
  }

  function switchTheme(value, save = true, reset = false) {
    const name = valid(value);

    const id = ++generation;

    check(name);

    if (save) {
      warning.textContent = "";

      try {
        if (reset) {
          localStorage.removeItem(key);
        } else {
          localStorage.setItem(key, name);
        }
      } catch {
        warning.textContent =
          "Не удалось сохранить тему. Она действует до перезагрузки.";
      }
    }

    const now = performance.now();

    const rapid = now - lastSwitch < 160;

    lastSwitch = now;

    clearTimeout(paintDeadline);
    clearTimeout(fallbackTimer);

    cleanFallback();

    if (transition) {
      transition.skipTransition();
      transition = null;
    }

    if (name === current) return;

    if (
      rapid ||
      reducedMotion.matches ||
      document.hidden
    ) {
      apply(name);
      return;
    }

    if (document.startViewTransition) {
      try {
        const change = document.startViewTransition(() => {
          if (id !== generation) return;

          clearTimeout(paintDeadline);

          apply(name);
        });

        transition = change;

        paintDeadline = setTimeout(() => {
          if (
            id !== generation ||
            current === name
          ) return;

          change.skipTransition();

          apply(name);
        }, 280);

        change.ready.catch(() => {});

        change.finished.then(
          () => {
            if (transition === change) {
              transition = null;
            }
          },
          () => {
            if (id === generation) {
              apply(name);
            }
          }
        );
      } catch {
        fallback(name);
      }
    } else {
      fallback(name);
    }
  }

  for (const radio of radios) {
    const miniature = radio
      .closest("label")
      .querySelector("canvas");

    drawEmblem(miniature, radio.value);

    radio.onchange = () => {
      if (radio.checked) {
        switchTheme(radio.value);
      }
    };
  }

  check(current);
  apply(current);

  $("themeButton").onclick = () => {
    panel.showModal();

    panel.querySelector(":checked").focus({
      preventScroll: true
    });

    panel.querySelector(".selected").scrollIntoView({
      block: "nearest"
    });
  };

  $("resetTheme").onclick = () => {
    switchTheme("sky", true, true);
  };

  $("closeThemes").onclick = () => panel.close();

  $("doneThemes").onclick = () => panel.close();

  panel.onclick = event => {
    if (event.target === panel) {
      panel.close();
    }
  };

  window.addEventListener("storage", event => {
    if (event.key !== key && event.key !== null) return;

    try {
      if (event.storageArea === localStorage) {
        switchTheme(localStorage.getItem(key), false);
      }
    } catch {}
  });

  reducedMotion.addEventListener?.("change", () => {
    if (!reducedMotion.matches) return;

    transition?.skipTransition();

    cleanFallback();

    document.getAnimations?.().forEach(animation => {
      animation.cancel();
    });
  });
}

function init() {
  loadLocal();

  resizeCanvas();

  applyWeather(realWeather);

  updateClock();

  setupThemes();

  connectFirebase();

  loadWeather();

  setInterval(updateClock, 1000);

  setInterval(loadWeather, 15 * 60 * 1000);
}

init();
