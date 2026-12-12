const users = {
    den:    { password: "deko7337", role: "admin" },
    Almas:  { password: "9676",     role: "admin" },
    almass: { password: "433",      role: "student" }
};

const bells = [
    { start: "08:00", end: "08:45" },
    { start: "08:50", end: "09:35" },
    { start: "09:40", end: "10:25" },
    { start: "10:35", end: "11:20" },
    { start: "11:25", end: "12:10" },
    { start: "12:15", end: "13:00" },
    { start: "13:05", end: "13:50" }
];

const dayNames = {
    1: { full: "Понедельник", short: "Пн" },
    2: { full: "Вторник",     short: "Вт" },
    3: { full: "Среда",       short: "Ср" },
    4: { full: "Четверг",     short: "Чт" },
    5: { full: "Пятница",     short: "Пт" }
};

const defaultSchedule = {
    1: [
        { name: "Қ.тарих", room: "каб. 25", icon: "1" },
        { name: "Биология", room: "каб. 1", icon: "2" },
        { name: "Шетел тілі", room: "каб. 42/21", icon: "3" },
        { name: "География", room: "каб. 15", icon: "4" },
        { name: "Информ ЖИ", room: "каб. 2/42", icon: "5" },
        { name: "Шетел тілі (т)", room: "каб. 21", icon: "6" },
        { name: "Қазақ тілі (т)", room: "каб. 10", icon: "7" }
    ],
    2: [
        { name: "БӨД", room: "каб. 22", icon: "1" },
        { name: "Алгебра АБ", room: "каб. 15", icon: "2" },
        { name: "Орыс тілі мен әдебиеті", room: "каб. 13", icon: "3" },
        { name: "Қазақ тілі", room: "каб. 10", icon: "4" },
        { name: "Химия", room: "каб. 18", icon: "5" },
        { name: "Қ.тарих", room: "каб. 8", icon: "6" },
        { name: "Шетел тілі", room: "каб. 20", icon: "7" }
    ],
    3: [
        { name: "Биология", room: "каб. 4", icon: "1" },
        { name: "Д/ш", room: "Спортзал", icon: "2" },
        { name: "Қазақ тілі", room: "каб. 10", icon: "3" },
        { name: "Алгебра АБ", room: "каб. 15", icon: "4" },
        { name: "Шетел тілі", room: "каб. 21", icon: "5" },
        { name: "Химия", room: "каб. 22", icon: "6" }
    ],
    4: [
        { name: "Орыс тілі (т)", room: "каб. 13", icon: "1" },
        { name: "Д.тарих", room: "каб. 8", icon: "2" },
        { name: "Д/ш", room: "Спортзал", icon: "3" },
        { name: "Алгебра АБ", room: "каб. 15", icon: "4" },
        { name: "Қазақ әдебиеті", room: "каб. 10", icon: "5" },
        { name: "География", room: "каб. 8", icon: "6" },
        { name: "ЗТ", room: "каб. 10", icon: "7" }
    ],
    5: [
        { name: "Д/ш", room: "Спортзал", icon: "1" },
        { name: "Орыс тілі мен әдебиеті", room: "каб. 13", icon: "2" },
        { name: "Геометрия", room: "каб. 15", icon: "3" },
        { name: "Қазақ әдебиеті", room: "каб. 11", icon: "4" },
        { name: "Д.тарих", room: "каб. 8", icon: "5" },
        { name: "Шетел тілі", room: "каб. 21", icon: "6" }
    ]
};

let schedule = JSON.parse(localStorage.getItem("scheduleData")) || defaultSchedule;
let currentRole = null;
let currentDay = 1;
let showAllInRight = true;
let manualDaySelected = false;

const authBox = document.getElementById("auth-box");
const mainWidget = document.getElementById("main-widget");
const loginInput = document.getElementById("login-input");
const passwordInput = document.getElementById("password-input");
const loginSubmit = document.getElementById("login-submit");
const authMessage = document.getElementById("auth-message");
const logoutBtn = document.getElementById("logout-btn");

const dayLabel = document.getElementById("day-label");
const prevDayBtn = document.getElementById("prev-day");
const nextDayBtn = document.getElementById("next-day");
const toggleAllBtn = document.getElementById("toggle-all-btn");

const heroBox = document.getElementById("hero-box");
const upcomingList = document.getElementById("upcoming-list");
const weatherEl = document.getElementById("weather");
const weatherFx = document.getElementById("weather-fx");

function toMinutes(hhmm) {
    const [h, m] = hhmm.split(":").map(Number);
    return h * 60 + m;
}

function isWeekendToday() {
    const d = new Date().getDay();
    return d === 0 || d === 6;
}

function getTodayDay() {
    const d = new Date().getDay();
    return d >= 1 && d <= 5 ? d : 1;
}

function getTimeState(lessons, day) {
    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();

    if (!lessons.length) {
        return {
            mode: "none",
            nextStartIndex: 0,
            kicker: "РАСПИСАНИЕ",
            badge: "—",
            title: "Уроков нет",
            sub: "",
            time: "—"
        };
    }

    // Если пользователь переключил день стрелками — показываем начало выбранного дня
    if (manualDaySelected) {
        return {
            mode: "preview",
            nextStartIndex: 0,
            kicker: dayNames[day].full.toUpperCase(),
            badge: lessons[0].icon || "1",
            title: lessons[0].name,
            sub: lessons[0].room,
            time: `${bells[0].start} – ${bells[0].end}`
        };
    }

    const firstStart = toMinutes(bells[0].start);
    const lastIdx = lessons.length - 1;
    const lastEnd = toMinutes(bells[lastIdx].end);

    if (nowMins < firstStart) {
        return {
            mode: "before",
            nextStartIndex: 0,
            kicker: "СЛЕДУЮЩИЙ УРОК",
            badge: lessons[0].icon || "1",
            title: lessons[0].name,
            sub: lessons[0].room,
            time: `${bells[0].start} – ${bells[0].end}`
        };
    }

    if (nowMins > lastEnd) {
        return {
            mode: "after",
            nextStartIndex: 0,
            kicker: "РАСПИСАНИЕ",
            badge: lessons[0].icon || "1",
            title: lessons[0].name,
            sub: lessons[0].room,
            time: `${bells[0].start} – ${bells[0].end}`
        };
    }

    for (let i = 0; i < lessons.length; i++) {
        const s = toMinutes(bells[i].start);
        const e = toMinutes(bells[i].end);

        if (nowMins >= s && nowMins < e) {
            return {
                mode: "lesson",
                nextStartIndex: i + 1,
                kicker: "ТЕКУЩИЙ УРОК",
                badge: lessons[i].icon || String(i + 1),
                title: lessons[i].name,
                sub: lessons[i].room,
                time: `${bells[i].start} – ${bells[i].end}`
            };
        }

        if (i < lessons.length - 1) {
            const nextS = toMinutes(bells[i + 1].start);
            if (nowMins >= e && nowMins < nextS) {
                return {
                    mode: "break",
                    nextStartIndex: i + 1,
                    kicker: "ПЕРЕМЕНА",
                    badge: "||",
                    title: `<span class="break-text">(перерыв)</span>`,
                    sub: `${lessons[i + 1].name} · ${lessons[i + 1].room}`,
                    time: `${bells[i].end} – ${bells[i + 1].start}`
                };
            }
        }
    }

    return {
        mode: "preview",
        nextStartIndex: 0,
        kicker: dayNames[day].full.toUpperCase(),
        badge: lessons[0].icon || "1",
        title: lessons[0].name,
        sub: lessons[0].room,
        time: `${bells[0].start} – ${bells[0].end}`
    };
}

function renderUpcoming(day, lessons, nextStartIndex) {
    upcomingList.innerHTML = "";

    const items = showAllInRight
        ? lessons.map((lesson, idx) => ({ lesson, idx }))
        : lessons.slice(nextStartIndex).map((lesson, offset) => ({ lesson, idx: nextStartIndex + offset }));

    if (!items.length) {
        upcomingList.innerHTML = `<div class="upcoming-meta">Больше уроков нет</div>`;
        return;
    }

    items.forEach(({ lesson, idx }) => {
        const bell = bells[idx] || { start: "", end: "" };
        const row = document.createElement("div");
        row.className = "upcoming-item";

        const editBtnHtml = currentRole === "admin"
            ? `<button type="button" class="edit-btn" onclick="editRoom(${day}, ${idx})" title="Изменить кабинет">✏️</button>`
            : "";

        row.innerHTML = `
            <div>
                <div class="upcoming-name">${lesson.name}</div>
                <div class="upcoming-meta">${bell.start} · ${lesson.room}</div>
            </div>
            ${editBtnHtml}
        `;
        upcomingList.appendChild(row);
    });
}

function renderBoard(day) {
    currentDay = day;
    const todayNum = getTodayDay();
    const isToday = !isWeekendToday() && !manualDaySelected && day === todayNum;
    const prefix = isToday ? "Сегодня" : dayNames[day].full;
    dayLabel.textContent = `${prefix} · ${dayNames[day].short}`;

    const lessons = schedule[day] || [];

    if (isWeekendToday() && !manualDaySelected && day === todayNum) {
        heroBox.innerHTML = `
            <span class="kicker">ОТДЫХ</span>
            <div class="hero-main">
                <div class="hero-badge">:)</div>
                <div>
                    <div class="hero-title">Отдых :)</div>
                    <div class="hero-room-sub">Сегодня уроков нет, хорошего отдыха)</div>
                </div>
            </div>
            <div class="hero-time">Выходной</div>
        `;
        renderUpcoming(day, lessons, 0);
        return;
    }

    const state = getTimeState(lessons, day);
    heroBox.innerHTML = `
        <span class="kicker">${state.kicker}</span>
        <div class="hero-main">
            <div class="hero-badge">${state.badge}</div>
            <div>
                <div class="hero-title">${state.title}</div>
                <div class="hero-room-sub">${state.sub}</div>
            </div>
        </div>
        <div class="hero-time">${state.time}</div>
    `;

    renderUpcoming(day, lessons, state.nextStartIndex);
}

function editRoom(day, index) {
    const oldRoom = schedule[day][index].room;
    const newRoom = prompt("Новый кабинет для «" + schedule[day][index].name + "»:", oldRoom);
    if (newRoom && newRoom.trim() !== "") {
        schedule[day][index].room = newRoom.trim();
        localStorage.setItem("scheduleData", JSON.stringify(schedule));
        renderBoard(day);
    }
}

function startWeatherFX(type) {
    if (!weatherFx) return;
    weatherFx.innerHTML = "";

    if (type === "clouds") {
        const presets = [
            { top: 12, dur: 44, delay: -8, scale: 1.1 },
            { top: 34, dur: 56, delay: -24, scale: 0.9 },
            { top: 66, dur: 48, delay: -16, scale: 1.2 },
            { top: 82, dur: 62, delay: -34, scale: 1.0 }
        ];
        presets.forEach(p => {
            const cloud = document.createElement("div");
            cloud.className = "cloud";
            cloud.style.top = `${p.top}%`;
            cloud.style.width = `${340 * p.scale}px`;
            cloud.style.height = `${95 * p.scale}px`;
            cloud.style.animationDuration = `${p.dur}s`;
            cloud.style.animationDelay = `${p.delay}s`;
            weatherFx.appendChild(cloud);
        });
        return;
    }

    if (type === "rain" || type === "snow") {
        const count = type === "rain" ? 45 : 35;
        for (let i = 0; i < count; i++) {
            const drop = document.createElement("div");
            drop.className = type === "rain" ? "raindrop" : "snowflake";
            drop.style.left = Math.random() * 100 + "vw";
            drop.style.animationDuration = (type === "rain" ? 0.6 + Math.random() * 0.6 : 4 + Math.random() * 5) + "s";
            drop.style.animationDelay = Math.random() * 4 + "s";
            if (type === "snow") {
                const size = 3 + Math.random() * 5;
                drop.style.width = size + "px";
                drop.style.height = size + "px";
            }
            weatherFx.appendChild(drop);
        }
    }
}

async function loadWeather() {
    document.body.classList.remove("weather-clear", "weather-clouds", "weather-rain", "weather-snow");

    try {
        const res = await fetch("https://api.open-meteo.com/v1/forecast?latitude=42.3417&longitude=69.5901&current_weather=true");
        const data = await res.json();
        const temp = Math.round(data.current_weather.temperature);
        const code = data.current_weather.weathercode;

        let status = "Ясно";
        let fxType = "clear";

        if (code >= 71 && code <= 77 || code === 85 || code === 86) {
            status = "Снег";
            fxType = "snow";
        } else if (code >= 51 && code <= 67 || code >= 80 && code <= 82 || code >= 95) {
            status = "Дождь";
            fxType = "rain";
        } else if (code >= 1 && code <= 3) {
            status = "Облачно";
            fxType = "clouds";
        }

        document.body.classList.add(`weather-${fxType}`);
        weatherEl.textContent = `Шымкент: ${temp > 0 ? "+" : ""}${temp}°C · ${status}`;
        startWeatherFX(fxType);
    } catch (e) {
        document.body.classList.add("weather-clouds");
        weatherEl.textContent = "Шымкент: нет связи с погодой";
        startWeatherFX("clouds");
    }
}

loginSubmit.addEventListener("click", () => {
    const login = loginInput.value.trim();
    const pass = passwordInput.value;

    if (users[login] && users[login].password === pass) {
        currentRole = users[login].role;
        authMessage.textContent = "";
        authBox.classList.add("hidden");
        mainWidget.classList.remove("hidden");
        manualDaySelected = false;
        showAllInRight = true;
        toggleAllBtn.textContent = "Далее";
        renderBoard(getTodayDay());
        loadWeather();
    } else {
        authMessage.textContent = "Неверный логин или пароль";
    }
});

logoutBtn.addEventListener("click", () => {
    currentRole = null;
    manualDaySelected = false;
    mainWidget.classList.add("hidden");
    authBox.classList.remove("hidden");
    passwordInput.value = "";
});

prevDayBtn.addEventListener("click", () => {
    manualDaySelected = true;
    const next = currentDay === 1 ? 5 : currentDay - 1;
    renderBoard(next);
});

nextDayBtn.addEventListener("click", () => {
    manualDaySelected = true;
    const next = currentDay === 5 ? 1 : currentDay + 1;
    renderBoard(next);
});

toggleAllBtn.addEventListener("click", () => {
    showAllInRight = !showAllInRight;
    toggleAllBtn.textContent = showAllInRight ? "Далее" : "Все";
    renderBoard(currentDay);
});

setInterval(() => {
    if (!mainWidget.classList.contains("hidden")) {
        renderBoard(currentDay);
    }
}, 30000);