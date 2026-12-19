(() => {
  'use strict';

  const errBanner = document.getElementById('jsError');
  const showError = (msg) => {
    if (!errBanner) return;
    errBanner.textContent = 'Ошибка: ' + msg;
    errBanner.hidden = false;
  };
  window.addEventListener('error', (e) => showError(e.message || 'сбой'));
  window.addEventListener('unhandledrejection', (e) => showError((e.reason && e.reason.message) || 'сеть'));

  const PIN = '7337';
  const STORAGE_KEY = 'rospisanye:v4';
  const TZ_OFFSET_HOURS = 5; // Шымкент UTC+5
  const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast?latitude=42.32&longitude=69.60&current=temperature_2m,weather_code';
  const DAYS = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];

  const BELLS = [
    ['08:00', '08:45'],
    ['08:50', '09:35'],
    ['09:40', '10:25'],
    ['10:35', '11:20'],
    ['11:25', '12:10'],
    ['12:15', '13:00'],
    ['13:05', '13:50'],
  ];
  const uid = () => Math.random().toString(36).slice(2, 9);
  const L = (n, name, room = '') => ({ id: uid(), name, start: BELLS[n - 1][0], end: BELLS[n - 1][1], room });

  const defaultDays = () => [
    [L(1, 'Қ.тарих', '25'), L(2, 'Биология', '1'), L(3, 'Шетел тілі', '42/21'), L(4, 'География', '15'), L(5, 'Информ ЖИ', '2/42'), L(6, 'Шетел тілі (т)', '21'), L(7, 'Қазақ тілі (т)', '10')],
    [L(1, 'БӨД', '22'), L(2, 'Алгебра АБ', '15'), L(3, 'Орыс тілі мен әдебиеті', '13'), L(4, 'Қазақ тілі', '10'), L(5, 'Химия', '18'), L(6, 'Қ.тарих', '8'), L(7, 'Шетел тілі', '20')],
    [L(1, 'Биология', '4'), L(2, 'Д/ш'), L(3, 'Қазақ тілі', '10'), L(4, 'Алгебра АБ', '15'), L(5, 'Шетел тілі'), L(6, 'Химия', '22')],
    [L(1, 'Орыс тілі (т)', '13'), L(2, 'Д.тарих', '8'), L(3, 'Д/ш'), L(4, 'Алгебра АБ', '15'), L(5, 'Қазақ әдебиеті', '10'), L(6, 'География', '8'), L(7, 'ЗТ', '10')],
    [L(1, 'Д/ш'), L(2, 'Орыс тілі мен әдебиеті', '13'), L(3, 'Геометрия', '15'), L(4, 'Қазақ әдебиеті', '11'), L(5, 'Д.тарих', '8'), L(6, 'Шетел тілі', '21')],
    [],
    [],
  ];

  const state = {
    days: defaultDays(),
    selectedDay: 0,
    filter: 'all',
    editing: false,
    dirty: false,
  };

  const $ = (id) => document.getElementById(id);
  const el = {
    fx: $('fx'), fxClouds: $('fxClouds'), fxCanvas: $('fxCanvas'),
    dayTitle: $('dayTitle'), prevDay: $('prevDay'), nextDay: $('nextDay'),
    weather: $('weatherBadge'), sync: $('syncBadge'),
    editBtn: $('editBtn'), saveBtn: $('saveBtn'),
    statusCard: $('statusCard'), statusTag: $('statusTag'), statusIcon: $('statusIcon'),
    statusTitle: $('statusTitle'), statusSubtitle: $('statusSubtitle'), statusBig: $('statusBig'),
    filterSwitch: $('filterSwitch'), list: $('lessonsList'), empty: $('lessonsEmpty'),
    addBtn: $('addLessonBtn'), template: $('lessonTemplate'),
    modal: $('pinModal'), pinDialog: document.querySelector('#pinModal .modal-dialog'),
    pinForm: $('pinForm'), pinInput: $('pinInput'), pinError: $('pinError'), toast: $('toast'),
  };

  function nowKZ() {
    const d = new Date(Date.now() + TZ_OFFSET_HOURS * 3600 * 1000);
    return { day: (d.getUTCDay() + 6) % 7, minutes: d.getUTCHours() * 60 + d.getUTCMinutes() };
  }

  const toMin = (t) => {
    const [h, m] = String(t || '').split(':').map(Number);
    return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : 0;
  };
  const sortLessons = (arr) => [...arr].sort((a, b) => toMin(a.start) - toMin(b.start));

  function loadLocal() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (Array.isArray(raw) && raw.length === 7 && raw.every(Array.isArray)) state.days = raw;
    } catch (_) {}
  }
  function saveLocal() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.days)); } catch (_) {}
  }

  // Погода: облака / дождь / снег
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let cloudsReady = false;

  function spawnClouds(container, count = 5) {
    container.textContent = '';
    for (let i = 0; i < count; i++) {
      const c = document.createElement('div');
      c.className = 'cloud';
      const dur = (48 + Math.random() * 65).toFixed(1);
      c.style.top = (4 + Math.random() * 26).toFixed(1) + '%';
      c.style.setProperty('--s', (0.6 + Math.random() * 0.85).toFixed(2));
      c.style.animationDuration = dur + 's';
      c.style.animationDelay = (-Math.random() * dur).toFixed(1) + 's';
      container.appendChild(c);
    }
  }

  function createFX(canvas) {
    const ctx = canvas.getContext('2d');
    let kind = 'none', drops = [], raf = null, w = 0, h = 0;
    const resize = () => {
      w = canvas.width = Math.max(1, window.innerWidth);
      h = canvas.height = Math.max(1, window.innerHeight);
    };
    window.addEventListener('resize', resize);
    resize();

    const seed = () => {
      const n = kind === 'rain' ? 110 : kind === 'snow' ? 75 : 0;
      drops = Array.from({ length: n }, () => kind === 'rain'
        ? { x: Math.random() * w, y: Math.random() * h, len: 14 + Math.random() * 14, sp: 7 + Math.random() * 6 }
        : { x: Math.random() * w, y: Math.random() * h, r: 1.5 + Math.random() * 2.4, sp: 0.7 + Math.random() * 1.1, sw: Math.random() * 6 });
    };

    const loop = () => {
      ctx.clearRect(0, 0, w, h);
      if (kind === 'rain') {
        ctx.strokeStyle = 'rgba(215, 228, 255, 0.52)';
        ctx.lineWidth = 1.4;
        for (const p of drops) {
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - 3, p.y + p.len); ctx.stroke();
          p.y += p.sp; p.x -= 1.2;
          if (p.y > h) { p.y = -p.len; p.x = Math.random() * w; }
        }
      } else if (kind === 'snow') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        for (const p of drops) {
          p.sw += 0.02;
          ctx.beginPath(); ctx.arc(p.x + Math.sin(p.sw) * 8, p.y, p.r, 0, Math.PI * 2); ctx.fill();
          p.y += p.sp;
          if (p.y > h) { p.y = -5; p.x = Math.random() * w; }
        }
      }
      raf = requestAnimationFrame(loop);
    };

    return {
      setKind(next) {
        if (next === kind) return;
        kind = next; seed();
        if (raf) cancelAnimationFrame(raf);
        raf = null;
        ctx.clearRect(0, 0, w, h);
        if (kind !== 'none' && !reducedMotion) loop();
      },
    };
  }

  const fxCanvas = createFX(el.fxCanvas);

  function applyWeather(code) {
    const hour = Math.floor(nowKZ().minutes / 60);
    el.fx.dataset.day = hour >= 6 && hour < 20 ? '1' : '0';

    let mood = 'cloud';
    if (code === 0) mood = 'clear';
    else if ([51, 53, 55, 61, 63, 65, 80, 81, 82, 95, 96, 99].includes(code)) mood = 'rain';
    else if ([71, 73, 75, 77, 85, 86].includes(code)) mood = 'snow';

    el.fx.dataset.mood = mood;
    el.fxClouds.style.display = mood === 'clear' ? 'none' : '';
    if (mood !== 'clear' && !cloudsReady && !reducedMotion) {
      spawnClouds(el.fxClouds, 5);
      cloudsReady = true;
    }
    fxCanvas.setKind(mood === 'rain' ? 'rain' : mood === 'snow' ? 'snow' : 'none');
  }

  async function loadWeather() {
    try {
      const r = await fetch(WEATHER_URL);
      if (!r.ok) return;
      const j = await r.json();
      const t = Math.round(j.current.temperature_2m);
      el.weather.textContent = `Шымкент: ${t > 0 ? '+' : ''}${t}°C`;
      applyWeather(j.current.weather_code);
    } catch (_) {
      applyWeather(2);
    }
  }

  function renderStatus() {
    const now = nowKZ();
    const isWeekend = state.selectedDay >= 5;
    const lessons = sortLessons(state.days[state.selectedDay]);

    if (isWeekend || lessons.length === 0) {
      el.statusCard.dataset.mode = 'rest';
      el.statusTag.textContent = 'ВЫХОДНОЙ';
      el.statusIcon.textContent = '😌';
      el.statusTitle.textContent = 'отдых;)';
      el.statusSubtitle.textContent = DAYS[state.selectedDay];
      el.statusBig.textContent = 'Уроков нет';
      return;
    }

    if (state.selectedDay === now.day) {
      const live = lessons.find((l) => toMin(l.start) <= now.minutes && now.minutes < toMin(l.end));
      if (live) {
        el.statusCard.dataset.mode = 'live';
        el.statusTag.textContent = 'СЕЙЧАС';
        el.statusIcon.textContent = '🔔';
        el.statusTitle.textContent = live.name;
        el.statusSubtitle.textContent = `${live.start}–${live.end}`;
        el.statusBig.textContent = live.room ? `${live.room} каб` : 'Без каб';
        return;
      }
      const next = lessons.find((l) => toMin(l.start) > now.minutes);
      if (next) {
        el.statusCard.dataset.mode = 'rest';
        el.statusTag.textContent = 'СЛЕДУЮЩИЙ';
        el.statusIcon.textContent = '🎒';
        el.statusTitle.textContent = next.name;
        el.statusSubtitle.textContent = `Начало в ${next.start}`;
        el.statusBig.textContent = next.room ? `${next.room} каб` : next.start;
        return;
      }
      el.statusCard.dataset.mode = 'rest';
      el.statusTag.textContent = 'КОНЕЦ ДНЯ';
      el.statusIcon.textContent = '🌙';
      el.statusTitle.textContent = 'отдых;)';
      el.statusSubtitle.textContent = 'На сегодня всё';
      el.statusBig.textContent = 'Свободно';
      return;
    }

    el.statusCard.dataset.mode = 'rest';
    el.statusTag.textContent = 'РАСПИСАНИЕ';
    el.statusIcon.textContent = '📚';
    el.statusTitle.textContent = DAYS[state.selectedDay];
    el.statusSubtitle.textContent = `Уроков: ${lessons.length}`;
    el.statusBig.textContent = lessons[0].start;
  }

  function renderLessons() {
    const now = nowKZ();
    const isToday = state.selectedDay === now.day;
    const all = sortLessons(state.days[state.selectedDay]);
    const visible = (state.filter === 'next' && isToday && !state.editing)
      ? all.filter((l) => toMin(l.end) > now.minutes)
      : all;

    el.list.textContent = '';
    for (const lesson of visible) {
      const li = el.template.content.firstElementChild.cloneNode(true);
      li.dataset.id = lesson.id;
      li.querySelector('.lesson-start').textContent = lesson.start;
      li.querySelector('.lesson-end').textContent = lesson.end;
      li.querySelector('.lesson-name').textContent = lesson.name || 'Урок';
      li.querySelector('.lesson-room').textContent = lesson.room ? `${lesson.room} каб` : '';

      if (isToday && !state.editing) {
        const s = toMin(lesson.start), e = toMin(lesson.end);
        if (s <= now.minutes && now.minutes < e) li.classList.add('is-current');
        else if (e <= now.minutes) li.classList.add('is-past');
      }

      if (state.editing) {
        li.classList.add('is-editing');
        li.querySelector('.lesson-time').hidden = true;
        li.querySelector('.lesson-body').hidden = true;
        li.querySelector('.lesson-room').hidden = true;
        const edit = li.querySelector('.lesson-edit');
        edit.hidden = false;
        edit.querySelector('.edit-name').value = lesson.name;
        edit.querySelector('.edit-start').value = lesson.start;
        edit.querySelector('.edit-end').value = lesson.end;
        edit.querySelector('.edit-room').value = lesson.room;
      }
      el.list.appendChild(li);
    }

    el.empty.hidden = visible.length > 0;
    el.empty.textContent = state.selectedDay >= 5 ? 'отдых;)' : 'Уроков нет';
  }

  function render() {
    const now = nowKZ();
    el.dayTitle.textContent = DAYS[state.selectedDay];
    el.dayTitle.dataset.today = String(state.selectedDay === now.day);
    el.editBtn.textContent = state.editing ? 'Готово' : 'Изменить';
    el.saveBtn.hidden = !state.dirty;
    el.addBtn.hidden = !state.editing;
    el.filterSwitch.querySelectorAll('.segmented-btn').forEach((b) => {
      const on = b.dataset.filter === state.filter;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', String(on));
    });
    renderStatus();
    renderLessons();
  }

  // События
  el.prevDay.addEventListener('click', () => { state.selectedDay = (state.selectedDay + 6) % 7; render(); });
  el.nextDay.addEventListener('click', () => { state.selectedDay = (state.selectedDay + 1) % 7; render(); });

  el.filterSwitch.addEventListener('click', (e) => {
    const btn = e.target.closest('.segmented-btn');
    if (!btn) return;
    state.filter = btn.dataset.filter;
    renderLessons();
  });

  el.editBtn.addEventListener('click', () => {
    if (state.editing) { state.editing = false; render(); return; }
    el.pinInput.value = '';
    el.pinError.hidden = true;
    el.modal.hidden = false;
    el.pinInput.focus();
  });

  el.pinForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (el.pinInput.value === PIN) {
      el.modal.hidden = true;
      state.editing = true;
      render();
    } else {
      el.pinError.hidden = false;
      el.pinDialog.classList.remove('is-shaking');
      void el.pinDialog.offsetWidth;
      el.pinDialog.classList.add('is-shaking');
    }
  });
  el.modal.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) el.modal.hidden = true; });

  const markDirty = () => { state.dirty = true; el.saveBtn.hidden = false; };

  el.list.addEventListener('input', (e) => {
    const li = e.target.closest('.lesson');
    if (!li || !state.editing) return;
    const lesson = state.days[state.selectedDay].find((x) => x.id === li.dataset.id);
    if (!lesson) return;
    if (e.target.classList.contains('edit-name')) lesson.name = e.target.value;
    if (e.target.classList.contains('edit-start')) lesson.start = e.target.value;
    if (e.target.classList.contains('edit-end')) lesson.end = e.target.value;
    if (e.target.classList.contains('edit-room')) lesson.room = e.target.value.trim();
    markDirty();
    renderStatus();
  });

  el.list.addEventListener('click', (e) => {
    const btn = e.target.closest('.lesson-delete');
    if (!btn || !state.editing) return;
    const id = btn.closest('.lesson').dataset.id;
    const arr = state.days[state.selectedDay];
    const idx = arr.findIndex((x) => x.id === id);
    if (idx !== -1) arr.splice(idx, 1);
    markDirty();
    render();
  });

  el.addBtn.addEventListener('click', () => {
    const arr = sortLessons(state.days[state.selectedDay]);
    const start = arr.length ? arr[arr.length - 1].end : '08:00';
    const endMin = Math.min(toMin(start) + 45, 1439);
    const end = `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}`;
    state.days[state.selectedDay].push({ id: uid(), name: '', start, end, room: '' });
    markDirty();
    render();
  });

  el.saveBtn.addEventListener('click', () => {
    saveLocal();
    state.dirty = false;
    render();
    const t = el.toast;
    t.textContent = 'Сохранено локально';
    t.hidden = false;
    clearTimeout(t._timer);
    t._timer = setTimeout(() => { t.hidden = true; }, 2500);
  });

  // Старт
  loadLocal();
  state.selectedDay = nowKZ().day;
  render();
  loadWeather();
  setInterval(loadWeather, 30 * 60 * 1000);
  setInterval(() => { if (!state.editing) { renderStatus(); renderLessons(); } }, 20000);
})();
