const EDIT_CODE = '2424';
const STORAGE_KEY = 'rospisanye_data_v2';

const DEFAULT_SCHEDULE = {
  1: {
    name: 'Понедельник · Пн',
    lessons: [
      { name: 'Қ.тарих', time: '08:00', room: '25' },
      { name: 'Биология', time: '08:50', room: '1' },
      { name: 'Шетел тілі', time: '09:40', room: '42/21' },
      { name: 'География', time: '10:35', room: '15' },
      { name: 'Информатика', time: '11:25', room: '2/42' },
      { name: 'Шетел тілі (т)', time: '12:15', room: '21' },
      { name: 'Қазақ тілі (т)', time: '13:05', room: '10' }
    ]
  },
  2: {
    name: 'Вторник · Вт',
    lessons: [
      { name: 'Алгебра', time: '08:00', room: '12' },
      { name: 'Физика', time: '08:50', room: '18' },
      { name: 'Информатика', time: '09:40', room: '2' },
      { name: 'Қазақ әдебиеті', time: '10:35', room: '10' },
      { name: 'Дене шынықтыру', time: '11:25', room: 'зал' }
    ]
  },
  3: {
    name: 'Среда · Ср',
    lessons: [
      { name: 'Геометрия', time: '08:00', room: '12' },
      { name: 'Химия', time: '08:50', room: '14' },
      { name: 'Дүниежүзі тарихы', time: '09:40', room: '25' },
      { name: 'Орыс тілі', time: '10:35', room: '9' }
    ]
  },
  4: {
    name: 'Четверг · Чт',
    lessons: [
      { name: 'Алгебра', time: '08:00', room: '12' },
      { name: 'Биология', time: '08:50', room: '1' },
      { name: 'Физика', time: '09:40', room: '18' },
      { name: 'География', time: '10:35', room: '15' }
    ]
  },
  5: {
    name: 'Пятница · Пт',
    lessons: [
      { name: 'Информатика', time: '08:00', room: '2' },
      { name: 'Шетел тілі', time: '08:50', room: '42/21' },
      { name: 'Қазақ тілі', time: '09:40', room: '10' },
      { name: 'Дене шынықтыру', time: '10:35', room: 'зал' }
    ]
  },
  6: { name: 'Суббота · Сб', lessons: [] },
  0: { name: 'Воскресенье · Вс', lessons: [] }
};

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

let scheduleData = loadSchedule();
let currentDay = new Date().getDay();
let isEditMode = false;
let hasUnsavedChanges = false;
let showAllLessons = true;

const dayLabel = document.getElementById('dayLabel');
const lessonList = document.getElementById('lessonList');
const statusTag = document.getElementById('statusTag');
const statusIcon = document.getElementById('statusIcon');
const statusTitle = document.getElementById('statusTitle');
const statusSub = document.getElementById('statusSub');
const bigStatus = document.getElementById('bigStatus');
const editModeBtn = document.getElementById('editModeBtn');
const saveBtn = document.getElementById('saveBtn');
const filterToggleBtn = document.getElementById('filterToggleBtn');
const listTitle = document.getElementById('listTitle');
const codeModal = document.getElementById('codeModal');
const codeInput = document.getElementById('codeInput');
const codeError = document.getElementById('codeError');
const toast = document.getElementById('toast');

function loadSchedule() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return JSON.parse(saved);
  } catch (e) {}
  return JSON.parse(JSON.stringify(DEFAULT_SCHEDULE));
}

function showToast(msg) {
  toast.textContent = msg;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2200);
}

function timeToMinutes(t) {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

function render() {
  const day = scheduleData[currentDay];
  dayLabel.textContent = day.name;

  const now = new Date();
  const isToday = currentDay === now.getDay();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  if (day.lessons.length === 0) {
    statusTag.textContent = 'ОТДЫХ';
    statusIcon.textContent = ':)';
    statusTitle.textContent = 'Отдых :)';
    statusSub.textContent = 'Сегодня уроков нет, хорошего отдыха)';
    bigStatus.textContent = 'Выходной';
  } else {
    const currentLesson = isToday
      ? day.lessons.find((l) => {
          const start = timeToMinutes(l.time);
          return nowMinutes >= start && nowMinutes < start + 45;
        })
      : null;

    if (currentLesson) {
      statusTag.textContent = 'СЕЙЧАС ИДЁТ';
      statusIcon.textContent = '●';
      statusTitle.textContent = currentLesson.name;
      statusSub.textContent = `Начало в ${currentLesson.time} · каб. ${currentLesson.room}`;
      bigStatus.textContent = `Каб. ${currentLesson.room}`;
    } else {
      statusTag.textContent = 'РАСПИСАНИЕ';
      statusIcon.textContent = '📚';
      statusTitle.textContent = `${day.lessons.length} уроков`;
      statusSub.textContent = `Первый в ${day.lessons[0].time}`;
      bigStatus.textContent = day.name.split(' · ')[0];
    }
  }

  let lessonsToShow = day.lessons.map((l, idx) => ({ ...l, idx }));
  if (!showAllLessons && isToday) {
    lessonsToShow = lessonsToShow.filter((l) => timeToMinutes(l.time) + 45 > nowMinutes);
  }

  listTitle.textContent = showAllLessons ? 'ВСЕ УРОКИ' : 'ДАЛЬШЕ';
  filterToggleBtn.textContent = showAllLessons ? 'Далее' : 'Все уроки';

  lessonList.innerHTML = '';
  if (lessonsToShow.length === 0) {
    lessonList.innerHTML =
      '<div style="font-size:13px; color:rgba(255,255,255,0.65); padding:10px 0;">Уроков нет</div>';
  } else {
    lessonsToShow.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'lesson-item';

      const start = timeToMinutes(item.time);
      if (isToday && nowMinutes >= start && nowMinutes < start + 45) {
        row.classList.add('is-now');
      }

      const left = document.createElement('div');
      left.innerHTML = `<div class="lesson-name">${item.name}</div>`;

      const meta = document.createElement('div');
      meta.className = 'lesson-meta';

      if (isEditMode) {
        const timeSpan = document.createElement('span');
        timeSpan.textContent = `${item.time} · каб. `;
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'edit-room-input';
        input.value = item.room;
        input.addEventListener('input', (e) => {
          scheduleData[currentDay].lessons[item.idx].room = e.target.value;
          hasUnsavedChanges = true;
          saveBtn.style.display = 'inline-block';
        });
        meta.appendChild(timeSpan);
        meta.appendChild(input);
      } else {
        meta.textContent = `${item.time} · каб. ${item.room}`;
      }

      left.appendChild(meta);
      row.appendChild(left);
      lessonList.appendChild(row);
    });
  }

  editModeBtn.textContent = isEditMode ? 'Готово' : 'Изменение';
  editModeBtn.classList.toggle('active-edit', isEditMode);
  saveBtn.style.display = hasUnsavedChanges ? 'inline-block' : 'none';
}

document.getElementById('prevDayBtn').addEventListener('click', () => {
  const pos = DAY_ORDER.indexOf(currentDay);
  currentDay = DAY_ORDER[(pos - 1 + DAY_ORDER.length) % DAY_ORDER.length];
  render();
});

document.getElementById('nextDayBtn').addEventListener('click', () => {
  const pos = DAY_ORDER.indexOf(currentDay);
  currentDay = DAY_ORDER[(pos + 1) % DAY_ORDER.length];
  render();
});

filterToggleBtn.addEventListener('click', () => {
  showAllLessons = !showAllLessons;
  render();
});

editModeBtn.addEventListener('click', () => {
  if (isEditMode) {
    isEditMode = false;
    render();
  } else {
    codeInput.value = '';
    codeError.textContent = '';
    codeModal.classList.add('open');
    setTimeout(() => codeInput.focus(), 50);
  }
});

function checkCode() {
  if (codeInput.value.trim() === EDIT_CODE) {
    codeModal.classList.remove('open');
    isEditMode = true;
    render();
    showToast('Режим изменения включён');
  } else {
    codeError.textContent = 'Неверный код';
  }
}

document.getElementById('submitCodeBtn').addEventListener('click', checkCode);
codeInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') checkCode();
});
document.getElementById('cancelCodeBtn').addEventListener('click', () => {
  codeModal.classList.remove('open');
});

saveBtn.addEventListener('click', () => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(scheduleData));
  hasUnsavedChanges = false;
  isEditMode = false;
  render();
  showToast('Изменения сохранены');
});

fetch('https://api.open-meteo.com/v1/forecast?latitude=42.3417&longitude=69.5901&current_weather=true')
  .then((r) => r.json())
  .then((data) => {
    if (data && data.current_weather) {
      const temp = Math.round(data.current_weather.temperature);
      const sign = temp > 0 ? '+' : '';
      document.getElementById('weatherBadge').textContent = `Шымкент: ${sign}${temp}°C`;
    }
  })
  .catch(() => {});

render();
