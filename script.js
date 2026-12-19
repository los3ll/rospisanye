(() => {
  'use strict';

  /* ====================== НАСТРОЙКИ ====================== */

  const PIN = '7337';

  // Облако: Firebase Firestore (через REST, без SDK).
  // Пока projectId и apiKey пустые, сайт работает в режиме «Локально».
  const CLOUD = {
    projectId: 'rosp-1',
    apiKey: 'AIzaSyAG5m9YsaGB-BqVx21dULyY8OemUZvg4FA',
    collection: 'schedule',
    doc: 'main',
  };

  const STORAGE_KEY = 'rospisanye:v1';
  const TZ_OFFSET_HOURS = 5;          // Шымкент: UTC+5
  const POLL_MS = 30000;              // автообновление у всех
  const TICK_MS = 30000;              // пересчёт «сейчас идёт»
  const WEATHER_URL =
    'https://api.open-meteo.com/v1/forecast?latitude=42.32&longitude=69.60&current=temperature_2m';

  const DAYS = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];

  const uid = () => Math.random().toString(36).slice(2, 9);

  // Звонки: номер урока -> [начало, конец]
  const BELLS = [
    ['08:00', '08:45'],
    ['08:50', '09:35'],
    ['09:40', '10:25'],
    ['10:35', '11:20'],
    ['11:25', '12:10'],
    ['12:15', '13:00'],
    ['13:05', '13:50'],
  ];

  // L(номер урока, предмет, кабинет)
  const L = (n, name, room = '') => ({ id: uid(), name, start: BELLS[n - 1][0], end: BELLS[n - 1][1], room });

  const defaultDays = () => [
    // Понедельник
    [
      L(1, 'Қ.тарих', '25'),
      L(2, 'Биология', '1'),
      L(3, 'Шетел тілі', '42/21'),
      L(4, 'География', '15'),
      L(5, 'Информ ЖИ', '2/42'),
      L(6, 'Шетел тілі (т)', '21'),
      L(7, 'Қазақ тілі (т)', '10'),
    ],
    // Вторник
    [
      L(1, 'БӨД', '22'),
      L(2, 'Алгебра АБ', '15'),
      L(3, 'Орыс тілі мен әдебиеті', '13'),
      L(4, 'Қазақ тілі', '10'),
      L(5, 'Химия', '18'),
      L(6, 'Қ.тарих', '8'),
      L(7, 'Шетел тілі', '20'),
    ],
    // Среда
    [
      L(1, 'Биология', '4'),
      L(2, 'Д/ш'),
      L(3, 'Қазақ тілі', '10'),
      L(4, 'Алгебра АБ', '15'),
      L(5, 'Шетел тілі'),
      L(6, 'Химия', '22'),
    ],
    // Четверг
    [
      L(1, 'Орыс тілі (т)', '13'),
      L(2, 'Д.тарих', '8'),
      L(3, 'Д/ш'),
      L(4, 'Алгебра АБ', '15'),
      L(5, 'Қазақ әдебиеті', '10'),
      L(6, 'География', '8'),
      L(7, 'ЗТ', '10'),
    ],
    // Пятница
    [
      L(1, 'Д/ш'),
      L(2, 'Орыс тілі мен әдебиеті', '13'),
      L(3, 'Геометрия', '15'),
      L(4, 'Қазақ әдебиеті', '11'),
      L(5, 'Д.тарих', '8'),
      L(6, 'Шетел тілі', '21'),
    ],
    [], [], // Суббота, Воскресенье
  ];

  /* ====================== СОСТОЯНИЕ ====================== */

  const state = {
    schedule: { days: defaultDays(), updatedAt: 0 },
    selectedDay: 0,
    filter: 'all',
    editing: false,
    dirty: false,
    cloudOk: false,
  };

  const $ = (id) => document.getElementById(id);
  const el = {
    dayTitle: $('dayTitle'),
    prevDay: $('prevDay'),
    nextDay: $('nextDay'),
    weather: $('weatherBadge'),
    sync: $('syncBadge'),
    editBtn: $('editBtn'),
    saveBtn: $('saveBtn'),
    statusCard: $('statusCard'),
    statusTag: $('statusTag'),
    statusIcon: $('statusIcon'),
    statusTitle: $('statusTitle'),
    statusSubtitle: $('statusSubtitle'),
    statusBig: $('statusBig'),
    filterSwitch: $('filterSwitch'),
    list: $('lessonsList'),
    empty: $('lessonsEmpty'),
    addBtn: $('addLessonBtn'),
    template: $('lessonTemplate'),
    modal: $('pinModal'),
    pinDialog: document.querySelector('#pinModal .modal-dialog'),
    pinForm: $('pinForm'),
    pinInput: $('pinInput'),
    pinError: $('pinError'),
    toast: $('toast'),
  };

  /* ====================== ВРЕМЯ ====================== */

  // Текущее время в Шымкенте независимо от часового пояса устройства
  function nowKZ() {
    const d = new Date(Date.now() + TZ_OFFSET_HOURS * 3600 * 1000);
    return { day: (d.getUTCDay() + 6) % 7, minutes: d.getUTCHours() * 60 + d.getUTCMinutes() };
  }

  const toMin = (t) => {
    const [h, m] = String(t || '').split(':').map(Number);
    return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : 0;
  };

  const sortLessons = (arr) => arr.sort((a, b) => toMin(a.start) - toMin(b.start));

  const plural = (n, one, few, many) => {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
    return many;
  };

  /* ====================== ХРАНЕНИЕ ====================== */

  function isValid(s) {
    return s && Array.isArray(s.days) && s.days.length === 7 && s.days.every(Array.isArray);
  }

  function loadLocal() {
    try {
      const s = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (isValid(s)) state.schedule = s;
    } catch (_) { /* пустой кэш */ }
  }

  function saveLocal() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.schedule)); } catch (_) { /* переполнено */ }
  }

  /* ====================== ОБЛАКО (Firestore REST) ====================== */

  const cloudEnabled = () => Boolean(CLOUD.projectId && CLOUD.apiKey);

  const cloudUrl = (extra = '') =>
    `https://firestore.googleapis.com/v1/projects/${CLOUD.projectId}/databases/(default)/documents/` +
    `${CLOUD.collection}/${CLOUD.doc}?key=${CLOUD.apiKey}${extra}`;

  async function cloudPull() {
    const res = await fetch(cloudUrl());
    if (res.status === 404) return null;              // документа ещё нет
    if (!res.ok) throw new Error('cloud ' + res.status);
    const json = await res.json();
    const data = JSON.parse(json.fields.data.stringValue);
    const updatedAt = Number(json.fields.updatedAt.integerValue);
    return { days: data.days, updatedAt };
  }

  async function cloudPush(schedule) {
    const body = {
      fields: {
        data: { stringValue: JSON.stringify({ days: schedule.days }) },
        updatedAt: { integerValue: String(schedule.updatedAt) },
      },
    };
    const res = await fetch(
      cloudUrl('&updateMask.fieldPaths=data&updateMask.fieldPaths=updatedAt'),
      { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    );
    if (!res.ok) throw new Error('cloud ' + res.status);
  }

  async function sync() {
    if (!cloudEnabled()) return;
    try {
      const remote = await cloudPull();
      state.cloudOk = true;
      if (remote === null) {
        state.schedule.updatedAt = Date.now();
        saveLocal();
        await cloudPush(state.schedule);
      } else if (isValid(remote) && remote.updatedAt > state.schedule.updatedAt && !state.dirty && !state.editing) {
        state.schedule = remote;
        saveLocal();
        render();
      }
    } catch (_) {
      state.cloudOk = false;
    }
    renderSync();
  }

  /* ====================== ПОГОДА ====================== */

  async function loadWeather() {
    try {
      const res = await fetch(WEATHER_URL);
      const json = await res.json();
      const t = Math.round(json.current.temperature_2m);
      el.weather.textContent = `Шымкент: ${t > 0 ? '+' : ''}${t}°C`;
    } catch (_) {
      el.weather.textContent = 'Шымкент: —';
    }
  }

  /* ====================== ОТРИСОВКА ====================== */

  const currentLessons = () => state.schedule.days[state.selectedDay];

  function renderSync() {
    const cloud = cloudEnabled() && state.cloudOk;
    el.sync.dataset.state = cloud ? 'cloud' : 'local';
    el.sync.textContent = cloud ? 'Облако' : 'Локально';
  }

  function renderTopbar() {
    el.dayTitle.textContent = DAYS[state.selectedDay];
    el.editBtn.textContent = state.editing ? 'Готово' : 'Изменить';
    el.saveBtn.hidden = !state.dirty;
    el.addBtn.hidden = !state.editing;
    el.filterSwitch.querySelectorAll('.segmented-btn').forEach((b) => {
      const active = b.dataset.filter === state.filter;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-selected', String(active));
    });
  }

  function setStatus(mode, tag, icon, title, subtitle, big) {
    el.statusCard.dataset.mode = mode;
    el.statusTag.textContent = tag;
    el.statusIcon.textContent = icon;
    el.statusTitle.textContent = title;
    el.statusSubtitle.textContent = subtitle;
    el.statusBig.textContent = big;
  }

  function renderStatus() {
    const now = nowKZ();
    const lessons = sortLessons([...currentLessons()]).filter((l) => l.name || l.start);
    const isToday = state.selectedDay === now.day;
    const dayName = DAYS[state.selectedDay];

    if (lessons.length === 0) {
      setStatus('rest', 'ОТДЫХ', '🌴', 'Уроков нет', dayName, 'Выходной');
      return;
    }

    if (isToday) {
      const live = lessons.find((l) => toMin(l.start) <= now.minutes && now.minutes < toMin(l.end));
      if (live) {
        setStatus('live', 'СЕЙЧАС ИДЁТ', '🔔', live.name || 'Урок', `${live.start}–${live.end}`, live.room ? `Каб. ${live.room}` : 'Идёт урок');
        return;
      }
      const next = lessons.find((l) => toMin(l.start) > now.minutes);
      if (next) {
        const isFirst = next === lessons[0];
        setStatus('rest', 'ОТДЫХ', isFirst ? '🎒' : '☕', isFirst ? 'Уроки ещё не начались' : 'Перемена',
          `Дальше: ${next.name || 'урок'} в ${next.start}`, next.room ? `Каб. ${next.room}` : next.start);
        return;
      }
      setStatus('rest', 'ОТДЫХ', '🏠', 'Уроки закончились', 'На сегодня всё', 'Свобода');
      return;
    }

    const n = lessons.length;
    setStatus('schedule', 'РАСПИСАНИЕ', '📚', dayName, `${n} ${plural(n, 'урок', 'урока', 'уроков')}`, dayName);
  }

  function renderLessons() {
    const now = nowKZ();
    const isToday = state.selectedDay === now.day;
    const all = sortLessons(currentLessons());
    const onlyNext = state.filter === 'next' && isToday && !state.editing;
    const visible = onlyNext ? all.filter((l) => toMin(l.end) > now.minutes) : all;

    el.list.textContent = '';
    visible.forEach((lesson) => {
      const li = el.template.content.firstElementChild.cloneNode(true);
      li.dataset.id = lesson.id;

      li.querySelector('.lesson-start').textContent = lesson.start;
      li.querySelector('.lesson-end').textContent = lesson.end;
      li.querySelector('.lesson-name').textContent = lesson.name || 'Без названия';
      li.querySelector('.lesson-room').textContent = lesson.room ? `Каб. ${lesson.room}` : '';

      if (isToday && !state.editing) {
        const s = toMin(lesson.start), e = toMin(lesson.end);
        if (s <= now.minutes && now.minutes < e) li.classList.add('is-current');
        else if (e <= now.minutes) li.classList.add('is-past');
      }

      const edit = li.querySelector('.lesson-edit');
      if (state.editing) {
        li.classList.add('is-editing');
        li.querySelector('.lesson-time').hidden = true;
        li.querySelector('.lesson-body').hidden = true;
        li.querySelector('.lesson-room').hidden = true;
        edit.hidden = false;
        edit.querySelector('.edit-name').value = lesson.name;
        edit.querySelector('.edit-start').value = lesson.start;
        edit.querySelector('.edit-end').value = lesson.end;
        edit.querySelector('.edit-room').value = lesson.room;
      }
      el.list.appendChild(li);
    });

    if (visible.length === 0) {
      el.empty.textContent = onlyNext ? 'На сегодня уроков больше нет' : 'Уроков нет';
      el.empty.hidden = false;
    } else {
      el.empty.hidden = true;
    }
  }

  function render() {
    renderTopbar();
    renderStatus();
    renderLessons();
    renderSync();
  }

  /* ====================== РЕДАКТИРОВАНИЕ ====================== */

  function markDirty() {
    state.dirty = true;
    el.saveBtn.hidden = false;
  }

  const findLesson = (id) => currentLessons().find((l) => l.id === id);

  el.list.addEventListener('input', (e) => {
    const li = e.target.closest('.lesson');
    if (!li || !state.editing) return;
    const lesson = findLesson(li.dataset.id);
    if (!lesson) return;
    if (e.target.classList.contains('edit-name')) lesson.name = e.target.value;
    else if (e.target.classList.contains('edit-start')) lesson.start = e.target.value;
    else if (e.target.classList.contains('edit-end')) lesson.end = e.target.value;
    else if (e.target.classList.contains('edit-room')) lesson.room = e.target.value.trim();
    else return;
    markDirty();
    renderStatus();
  });

  // После смены времени пересортировываем список
  el.list.addEventListener('change', (e) => {
    if (e.target.classList.contains('edit-start') || e.target.classList.contains('edit-end')) renderLessons();
  });

  el.list.addEventListener('click', (e) => {
    const btn = e.target.closest('.lesson-delete');
    if (!btn || !state.editing) return;
    const id = btn.closest('.lesson').dataset.id;
    const arr = currentLessons();
    arr.splice(arr.findIndex((l) => l.id === id), 1);
    markDirty();
    render();
  });

  el.addBtn.addEventListener('click', () => {
    const arr = sortLessons(currentLessons());
    const last = arr[arr.length - 1];
    const start = last ? last.end : '08:30';
    const endMin = Math.min(toMin(start) + 45, 23 * 60 + 59);
    const end = `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}`;
    const lesson = { id: uid(), name: '', start, end, room: '' };
    arr.push(lesson);
    markDirty();
    render();
    const input = el.list.querySelector(`[data-id="${lesson.id}"] .edit-name`);
    if (input) input.focus();
  });

  /* ====================== СОХРАНЕНИЕ ====================== */

  async function saveAll() {
    el.saveBtn.disabled = true;
    el.saveBtn.textContent = 'Сохраняю…';

    state.schedule.days.forEach((d) => d.forEach((l) => {
      l.name = (l.name || '').trim();
    }));
    state.schedule.updatedAt = Date.now();
    saveLocal();

    if (!cloudEnabled()) {
      state.dirty = false;
      toast('Сохранено на этом устройстве. Облако не подключено');
    } else {
      try {
        await cloudPush(state.schedule);
        state.cloudOk = true;
        state.dirty = false;
        toast('Сохранено для всех');
      } catch (_) {
        state.cloudOk = false;
        toast('Нет связи с облаком. Попробуй ещё раз');
      }
    }

    el.saveBtn.disabled = false;
    el.saveBtn.textContent = 'Сохранить всем';
    render();
  }

  el.saveBtn.addEventListener('click', saveAll);

  /* ====================== РЕЖИМ РЕДАКТИРОВАНИЯ И PIN ====================== */

  function openModal() {
    el.pinInput.value = '';
    el.pinError.hidden = true;
    el.modal.hidden = false;
    el.pinInput.focus();
  }

  function closeModal() {
    el.modal.hidden = true;
    el.editBtn.focus();
  }

  el.editBtn.addEventListener('click', () => {
    if (state.editing) {
      state.editing = false;
      render();
    } else {
      openModal();
    }
  });

  el.pinForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (el.pinInput.value === PIN) {
      closeModal();
      state.editing = true;
      render();
    } else {
      el.pinError.hidden = false;
      el.pinInput.value = '';
      el.pinInput.focus();
      el.pinDialog.classList.remove('is-shaking');
      void el.pinDialog.offsetWidth; // перезапуск анимации
      el.pinDialog.classList.add('is-shaking');
    }
  });

  el.modal.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) closeModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !el.modal.hidden) closeModal();
  });

  /* ====================== НАВИГАЦИЯ ====================== */

  const goDay = (delta) => {
    state.selectedDay = (state.selectedDay + delta + 7) % 7;
    render();
  };
  el.prevDay.addEventListener('click', () => goDay(-1));
  el.nextDay.addEventListener('click', () => goDay(1));

  el.filterSwitch.addEventListener('click', (e) => {
    const btn = e.target.closest('.segmented-btn');
    if (!btn) return;
    state.filter = btn.dataset.filter;
    render();
  });

  /* ====================== УВЕДОМЛЕНИЯ ====================== */

  let toastTimer;
  function toast(text) {
    el.toast.textContent = text;
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.toast.hidden = true; }, 3500);
  }

  /* ====================== ЗАПУСК ====================== */

  loadLocal();
  state.selectedDay = nowKZ().day;
  render();

  loadWeather();
  setInterval(loadWeather, 30 * 60 * 1000);

  sync();
  setInterval(sync, POLL_MS);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { sync(); render(); }
  });

  // Пересчёт «сейчас идёт» без перерисовки полей при редактировании
  setInterval(() => {
    if (state.editing) return;
    renderStatus();
    renderLessons();
  }, TICK_MS);
})();
