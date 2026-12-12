// Початкові дані: персональний план 12 грудня 2026 – 13 лютого 2027.
// Усе можна редагувати в застосунку.

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

export function defaultSettings(today) {
  return {
    name: '',
    theme: 'auto',
    palette: 'sky',
    glass: true,
    dayStartsAt: '04:00',
    evening: {
      enabled: true,
      start: '22:00',
      end: '00:30',
      label: 'Час для розмови й близькості',
    },
    quiet: { start: '00:30', end: '09:00' },
    sleep: {
      enabled: true,
      currentWake: '14:30',
      targetWake: '08:30',
      shiftStart: '2026-12-12',
      shiftEnd: '2027-01-08',
      hours: 8.5,
    },
    notify: {
      system: false,
      tone: 'gentle',
      silent: false,
      vibrate: true,
      maxPerDay: 3,
      respectVacation: true,
      deadlineAlerts: true,
    },
    semesterStart: '2027-02-14',
    sections: { ideas: true, journal: true },
    createdAt: Date.now(),
    seededOn: today,
  };
}

export function seedData(today) {
  const now = Date.now();
  let order = 0;
  const stamp = () => ({ createdAt: now + (order++), updatedAt: now });

  const categories = [
    { id: 'c-sleep', name: 'Сон і відпочинок', color: '#6E6AA6' },
    { id: 'c-care', name: 'Тіло й турбота', color: '#4F7360' },
    { id: 'c-home', name: 'Дім', color: '#B89A4E' },
    { id: 'c-creative', name: 'Творчість', color: '#C07A57' },
    { id: 'c-study', name: 'Навчання', color: '#5D8BA8' },
    { id: 'c-org', name: 'Організація', color: '#8A8F98' },
    { id: 'c-love', name: 'Близькі', color: '#B5677D' },
  ].map((c) => ({ ...c, ...stamp() }));

  const phases = [
    {
      id: 'p1', title: 'Відновлення базових ритмів', kind: 'normal',
      start: '2026-12-12', end: '2026-12-25',
      focus: 'М\'яко повернути опору: сон, їжа, рух, турбота про себе.',
      priorities: [
        'Поступово покращувати режим сну',
        'Сформувати м\'яку ранкову рутину',
        'Сформувати вечірню рутину',
        'Регулярніше харчуватися',
        'Додати легку фізичну активність',
        'Відновити базову турботу про себе',
        'Виконувати дрібні домашні справи',
        'Спостерігати за енергією та настроєм',
      ],
    },
    {
      id: 'p2', title: 'Поступове повернення до активності', kind: 'normal',
      start: '2026-12-26', end: '2027-01-08',
      focus: 'Тренувати початок задач і короткі творчі сесії.',
      priorities: [
        'Продовжувати стабілізувати сон',
        'Тренувати початок задач',
        'Короткі творчі сесії',
        'Покращити планування й організацію',
        'Невеликі навчальні або професійні задачі',
        'Стійка щоденна рутина',
      ],
    },
    {
      id: 'p3', title: 'Відпустка в Парижі', kind: 'vacation',
      start: '2027-01-09', end: '2027-01-21',
      focus: 'Повноцінний відпочинок. Жодних обов\'язкових задач, цілей чи нагадувань.',
      priorities: [],
    },
    {
      id: 'p4', title: 'Підготовка до нового семестру', kind: 'normal',
      start: '2027-01-22', end: '2027-02-13',
      focus: 'Відновити ритм і підготувати реалістичний старт семестру.',
      priorities: [
        'Відновити стійкий щоденний розклад',
        'Організувати навчальні обов\'язки',
        'Практикувати творчі й технічні навички',
        'Покращити процес роботи із завданнями',
        'Розбити майбутні проєкти на менші кроки',
        'Підготувати реалістичний план перших тижнів семестру',
      ],
    },
  ].map((p) => ({ ...p, ...stamp() }));

  const G = (id, title, categoryId, phaseId, description = '') => ({ id, title, categoryId, phaseId, description, archived: false, ...stamp() });
  const goals = [
    G('g-sleep', 'Поступово зсунути сон до підйому о 08:00–09:00', 'c-sleep', 'p1', 'Без різких змін: щодня трохи раніше, зберігаючи достатньо сну.'),
    G('g-morning', 'М\'яка ранкова рутина', 'c-care', 'p1'),
    G('g-evening', 'Вечірня рутина, що береже час для розмов', 'c-care', 'p1'),
    G('g-meals', 'Регулярне харчування', 'c-care', 'p1'),
    G('g-move', 'Легкий рух щодня', 'c-care', 'p1'),
    G('g-home', 'Дрібні домашні справи', 'c-home', 'p1'),
    G('g-observe', 'Спостерігати за енергією й настроєм', 'c-care', 'p1'),
    G('g-start', 'Тренувати початок задач', 'c-org', 'p2', 'Мета — почати, а не зробити ідеально.'),
    G('g-creative', 'Короткі творчі сесії', 'c-creative', 'p2'),
    G('g-study', 'Невеликі навчальні й професійні задачі', 'c-study', 'p2'),
    G('g-semester', 'Організувати навчальні обов\'язки', 'c-study', 'p4'),
    G('g-skills', 'Практика творчих і технічних навичок', 'c-creative', 'p4'),
    G('g-projects', 'Розбити майбутні проєкти на кроки', 'c-org', 'p4'),
    G('g-plan', 'Реалістичний план перших тижнів семестру', 'c-study', 'p4'),
  ];

  const T = (title, goalId, priority, extra = {}) => ({
    id: uid(), title, goalId, priority, description: '', status: 'todo',
    plannedFor: null, dueDate: null, estimate: null, smallStep: '', reminderTime: null, parentId: null,
    ...extra, ...stamp(),
  });

  const inPhase1 = today >= '2026-12-12' && today <= '2026-12-25';
  const d0 = inPhase1 ? today : null;

  const tasks = [
    T('Прогулянка 10–15 хвилин при денному світлі', 'g-move', 'important', { plannedFor: d0, estimate: 15, smallStep: 'Вдягнутися й вийти надвір хоча б на 3 хвилини' }),
    T('Прибрати одну поверхню (стіл або тумбочку)', 'g-home', 'growth', { plannedFor: d0, estimate: 10, smallStep: 'Прибрати лише 5 речей' }),
    T('Скласти короткий список продуктів на 2–3 дні', 'g-meals', 'growth', { plannedFor: d0, estimate: 10, smallStep: 'Записати 3 страви, які легко приготувати' }),
    T('Довгий теплий душ як турбота про себе', 'g-morning', 'optional', { plannedFor: d0, estimate: 20 }),
    // Резерв без дати — для наступних фаз
    T('Обрати одну творчу ідею для 15-хвилинних сесій', 'g-creative', 'growth', { estimate: 15 }),
    T('Переглянути матеріали минулого семестру (20 хв)', 'g-study', 'growth', { estimate: 20 }),
    T('Розібрати робочий стіл на комп\'ютері', 'g-start', 'optional', { estimate: 15 }),
    T('Зібрати список предметів і дедлайнів семестру', 'g-semester', 'important', { dueDate: '2027-01-28', estimate: 45, smallStep: 'Відкрити розклад і виписати назви предметів' }),
    T('Розбити перший великий проєкт на кроки', 'g-projects', 'important', { dueDate: '2027-02-05', estimate: 30 }),
    T('Скласти план перших двох тижнів семестру', 'g-plan', 'important', { dueDate: '2027-02-12', estimate: 45 }),
  ];

  const S = (text) => ({ id: uid(), text });
  const routines = [
    { id: 'r-morning', name: 'Ранок без поспіху', part: 'morning', active: true, steps: [
      S('Склянка води'), S('Відкрити штори або увімкнути яскраве світло'), S('Вмитися й почистити зуби'),
      S('Сніданок протягом 1–2 годин після підйому'), S('5 хвилин руху або розтяжки'),
    ], ...stamp() },
    { id: 'r-day', name: 'День', part: 'day', active: true, steps: [
      S('Повноцінний прийом їжі'), S('Вийти надвір або постояти біля вікна'), S('Перевірити енергію й попити води'),
    ], ...stamp() },
    { id: 'r-evening', name: 'Вечір', part: 'evening', active: true, steps: [
      S('Вечеря або легкий перекус до розмови'), S('Підготувати речі на завтра (2 хвилини)'),
      S('Гігієна й догляд за собою'), S('Після розмови — приглушити світло й екрани'), S('Лягти ближче до орієнтиру сну'),
    ], ...stamp() },
  ];

  const R = (id, kind, variants, timing, extra = {}) => ({
    id, kind, variants, text: variants.gentle, enabled: true, freq: 'daily', ...timing, ...extra, ...stamp(),
  });
  const reminders = [
    R('rem-priority', 'priority', {
      gentle: 'Згадай свій головний пріоритет на сьогодні {priority}. Одного маленького кроку достатньо.',
      neutral: 'Твій головний пріоритет на сьогодні: {priority}',
      brief: 'Головний пріоритет {priority}',
    }, { anchor: 'wake', offset: 60, time: '10:00' }),
    R('rem-energy', 'energy', {
      gentle: 'Зупинись на хвилинку й перевір свою енергію. План можна підлаштувати.',
      neutral: 'Час перевірити рівень енергії.',
      brief: 'Як енергія?',
    }, { anchor: 'wake', offset: 240, time: '13:00' }),
    R('rem-creative', 'creative', {
      gentle: 'Можливо, 15 хвилин для творчої ідеї? Лише якщо хочеться.',
      neutral: 'Подумай про 15 хвилин над творчою ідеєю.',
      brief: '15 хвилин творчості?',
    }, { anchor: 'wake', offset: 360, time: '16:00', freq: 'weekdays' }),
    R('rem-sleep', 'sleep', {
      gentle: 'Пам\'ятаєш намір поступово покращувати сон? Орієнтир на сьогодні — лягти близько {bed}.',
      neutral: 'Орієнтир сну на сьогодні: {bed}. Підйом: {wake}.',
      brief: 'Сон ≈ {bed}',
    }, { anchor: 'clock', time: '21:00' }),
    R('rem-enough', 'kind', {
      gentle: 'Тобі не потрібно встигнути все сьогодні. Те, що вже зроблено, має значення.',
      neutral: 'Не обов\'язково завершувати все сьогодні.',
      brief: 'Достатньо — це теж добре.',
    }, { anchor: 'clock', time: '19:30' }),
  ];

  return { categories, phases, goals, tasks, routines, reminders, days: [], ideas: [], journal: [] };
}

export { uid };
