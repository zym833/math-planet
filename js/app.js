(function () {
  "use strict";

  const Q = window.MathPlanetQuestions;
  const app = document.getElementById("app");
  const modalRoot = document.getElementById("modal-root");
  const toastEl = document.getElementById("toast");
  const confettiLayer = document.getElementById("confetti-layer");

  if (!Q) {
    app.innerHTML = '<div class="fatal">题库加载失败，请刷新页面再试一次。</div>';
    return;
  }

  const {
    GRADES,
    TOPICS,
    getGrade,
    getTopic,
    generateSet,
    checkAnswer,
    answerText
  } = Q;

  const STORAGE_KEY = "math-planet-state-v1";
  const LEVEL_STEP = 240;
  const MAX_MISTAKES = 100;
  const WEEK_LABELS = ["日", "一", "二", "三", "四", "五", "六"];
  const GOAL_OPTIONS = [10, 20, 30, 40];
  const TIMED_OPTIONS = [3, 5, 10];

  const PRAISE = [
    "太棒了，这道题被你稳稳拿下！",
    "思路很清楚，继续保持这个节奏。",
    "漂亮！你找到了题目里的关键线索。",
    "答对啦，数字小星球又亮了一点。",
    "就是这么做，认真思考的你很厉害。",
    "这一步走得很稳，下一题也交给你啦。"
  ];

  const COMFORT = [
    "没关系，错题是发现新线索的机会。",
    "差一点点，读完解析再试一次就会啦。",
    "别着急，慢慢想，数学家也会遇到难题。",
    "这次没答对，但你离答案更近了一步。",
    "把这道题收进错题本，下次一定能拿下。"
  ];

  const TIPS = [
    "做应用题时，先圈出数字和问题，再决定用什么运算。",
    "分数加减要先通分，分数乘法可以先约分再计算。",
    "看到 25 和 4、125 和 8，可以先把它们凑成整百或整千。",
    "计算小数乘除法时，先按整数算，最后再处理小数点。",
    "检查答案时，可以把结果代回题目里读一遍。",
    "遇到不会的题，先写一写已经知道的信息，思路会慢慢出现。"
  ];

  const BADGES = [
    { id: "first", name: "初次着陆", desc: "完成第 1 道题", icon: "sparkles", tone: "amber", check: (s) => s.stats.totalAnswered >= 1 },
    { id: "ten", name: "数字新星", desc: "累计答对 10 道题", icon: "star", tone: "coral", check: (s) => s.stats.totalCorrect >= 10 },
    { id: "fifty", name: "稳步前行", desc: "累计答题 50 道", icon: "flag", tone: "teal", check: (s) => s.stats.totalAnswered >= 50 },
    { id: "hundred", name: "百题勇士", desc: "累计答题 100 道", icon: "trophy", tone: "violet", check: (s) => s.stats.totalAnswered >= 100 },
    { id: "sharp", name: "火眼金睛", desc: "答题 30 道且正确率 ≥ 90%", icon: "target", tone: "sky", check: (s) => s.stats.totalAnswered >= 30 && accuracyOf(s) >= 0.9 },
    { id: "streak3", name: "三日连击", desc: "连续学习 3 天", icon: "flame", tone: "coral", check: (s) => s.stats.streak >= 3 },
    { id: "streak7", name: "一周星轨", desc: "连续学习 7 天", icon: "flame", tone: "amber", check: (s) => s.stats.streak >= 7 },
    { id: "goal", name: "今日达标", desc: "完成一次每日目标", icon: "check", tone: "teal", check: (s) => todayData(s).answered >= s.settings.dailyGoal },
    { id: "topic", name: "知识点达人", desc: "任一知识点练满 15 题且正确率 ≥ 80%", icon: "bulb", tone: "violet", check: (s) => Object.values(s.stats.topics).some((t) => t.attempts >= 15 && t.correct / t.attempts >= 0.8) },
    { id: "mistake", name: "错题清道夫", desc: "订正 5 道错题", icon: "refresh", tone: "teal", check: (s) => s.stats.mistakesFixed >= 5 },
    { id: "timed", name: "限时冲刺", desc: "限时挑战单次答对 10 题", icon: "clock", tone: "sky", check: (s, session) => (session && session.mode === "timed" && session.correct >= 10) || s.stats.timedBest >= 10 },
    { id: "level5", name: "星球领航员", desc: "达到 5 级", icon: "user", tone: "violet", check: (s) => levelOf(s).level >= 5 }
  ];

  let state = loadState();
  let session = null;
  let lastResult = null;
  let timerInterval = null;
  let toastTimer = null;
  let mascotSeq = 0;
  let audioContext = null;
  let growthGrade = state.profile.grade;
  let mistakeFilter = "all";
  let onboardingGrade = state.profile.grade;
  let timedGrade = state.profile.grade;
  let timedDuration = 5;
  let pendingScroll = null;

  /* ---------------------------------- 工具函数 ---------------------------------- */

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[char]));
  }

  function prettyText(value) {
    return escapeHtml(value).replace(/(\d+)\s*\/\s*(\d+)/g, '<span class="frac"><span class="frac-num">$1</span><span class="frac-den">$2</span></span>');
  }

  function todayKey(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function dateFromKey(key) {
    const [year, month, day] = key.split("-").map(Number);
    return new Date(year, month - 1, day);
  }

  function shiftDate(date, offset) {
    const copy = new Date(date);
    copy.setDate(copy.getDate() + offset);
    return copy;
  }

  function formatClock(totalSeconds) {
    const seconds = Math.max(0, Math.ceil(totalSeconds));
    const minutes = Math.floor(seconds / 60);
    const rest = seconds % 60;
    return `${minutes}:${String(rest).padStart(2, "0")}`;
  }

  function formatDuration(seconds) {
    if (!seconds || seconds < 1) return "不到 1 分钟";
    if (seconds < 60) return `${Math.round(seconds)} 秒`;
    const minutes = Math.floor(seconds / 60);
    const rest = Math.round(seconds % 60);
    return rest ? `${minutes} 分 ${rest} 秒` : `${minutes} 分钟`;
  }

  function formatWhen(value) {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const diff = Date.now() - date.getTime();
    if (diff < 60 * 1000) return "刚刚";
    if (diff < 60 * 60 * 1000) return `${Math.floor(diff / 60000)} 分钟前`;
    if (diff < 24 * 60 * 60 * 1000) return `${Math.floor(diff / 3600000)} 小时前`;
    return `${date.getMonth() + 1} 月 ${date.getDate()} 日`;
  }

  function shuffle(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function getBadge(id) {
    return BADGES.find((badge) => badge.id === id) || null;
  }

  function accuracyOf(target = state) {
    if (!target.stats.totalAnswered) return 0;
    return target.stats.totalCorrect / target.stats.totalAnswered;
  }

  function levelOf(target = state) {
    const xp = Math.max(0, Number(target.stats.xp) || 0);
    const level = 1 + Math.floor(xp / LEVEL_STEP);
    const current = xp % LEVEL_STEP;
    const titles = ["星际新手", "好奇探索者", "计算小能手", "轨道领航员", "星球学霸", "银河数学家"];
    return {
      level,
      xp,
      current,
      need: LEVEL_STEP,
      progress: current / LEVEL_STEP,
      title: titles[Math.min(titles.length - 1, level - 1)]
    };
  }

  function getDay(key) {
    return state.stats.days[key] || null;
  }

  function todayData(target = state) {
    const data = target.stats.days[todayKey()];
    return data || { answered: 0, correct: 0, sessions: 0, minutes: 0, bestStreak: 0 };
  }

  function ensureDay() {
    const key = todayKey();
    if (!state.stats.days[key]) {
      state.stats.days[key] = { answered: 0, correct: 0, sessions: 0, minutes: 0, bestStreak: 0 };
    }
    return state.stats.days[key];
  }

  function computeStreak() {
    let cursor = new Date();
    if (!getDay(todayKey(cursor)) || !getDay(todayKey(cursor)).answered) {
      cursor = shiftDate(cursor, -1);
    }
    let count = 0;
    while (true) {
      const data = getDay(todayKey(cursor));
      if (!data || !data.answered) break;
      count += 1;
      cursor = shiftDate(cursor, -1);
    }
    return count;
  }

  function refreshStreak() {
    state.stats.streak = computeStreak();
    state.stats.bestStreak = Math.max(Number(state.stats.bestStreak) || 0, state.stats.streak);
  }

  function lastNDays(count) {
    const days = [];
    const today = new Date();
    for (let i = count - 1; i >= 0; i -= 1) {
      const date = shiftDate(today, -i);
      const key = todayKey(date);
      days.push({
        key,
        date,
        label: i === 0 ? "今天" : `周${WEEK_LABELS[date.getDay()]}`,
        data: getDay(key) || { answered: 0, correct: 0, sessions: 0 }
      });
    }
    return days;
  }

  function topicMastery(topicId) {
    const record = state.stats.topics[topicId];
    if (!record || !record.attempts) return 0;
    const accuracy = record.correct / record.attempts;
    if (record.attempts >= 20 && accuracy >= 0.9) return 3;
    if (record.attempts >= 10 && accuracy >= 0.75) return 2;
    if (record.attempts >= 3) return 1;
    return 0;
  }

  function masteryLabel(stars) {
    return ["未探索", "刚刚起步", "比较熟练", "已经掌握"][stars] || "未探索";
  }

  function masteryDots(topicId) {
    const stars = topicMastery(topicId);
    return `<span class="mastery" aria-label="掌握程度 ${masteryLabel(stars)}">${[0, 1, 2].map((i) => `<span class="mastery-dot ${i < stars ? "is-on" : ""}"></span>`).join("")}</span>`;
  }

  function greeting() {
    const hour = new Date().getHours();
    if (hour < 6) return "夜深了";
    if (hour < 11) return "早上好";
    if (hour < 14) return "中午好";
    if (hour < 18) return "下午好";
    return "晚上好";
  }

  function icon(name, className = "") {
    return `<svg class="icon ${className}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  }

  function planetSvg(size = 200, mood = "happy") {
    mascotSeq += 1;
    const gradient = `planet-g-${mascotSeq}`;
    const ring = `planet-r-${mascotSeq}`;
    const eyes = mood === "cheer"
      ? '<path d="M84 108c8-9 20-9 28 0" class="planet-eye-line"/><path d="M148 108c8-9 20-9 28 0" class="planet-eye-line"/>'
      : mood === "think"
        ? '<circle cx="98" cy="104" r="7" class="planet-eye"/><circle cx="158" cy="104" r="7" class="planet-eye"/><circle cx="100" cy="101" r="2.4" class="planet-glint"/><circle cx="160" cy="101" r="2.4" class="planet-glint"/>'
        : '<circle cx="98" cy="105" r="7.5" class="planet-eye"/><circle cx="158" cy="105" r="7.5" class="planet-eye"/><circle cx="100.5" cy="102" r="2.6" class="planet-glint"/><circle cx="160.5" cy="102" r="2.6" class="planet-glint"/>';
    const mouth = mood === "cheer"
      ? '<path d="M112 132c11 15 28 15 39 0" class="planet-mouth planet-mouth-open"/>'
      : mood === "comfort"
        ? '<path d="M122 138c6-4 14-4 20 0" class="planet-mouth"/>'
        : mood === "think"
          ? '<circle cx="130" cy="137" r="5" class="planet-mouth-fill"/>'
          : '<path d="M117 132c8 8 18 8 26 0" class="planet-mouth"/>';
    const extra = mood === "think"
      ? '<g class="planet-question"><circle cx="205" cy="55" r="17" fill="#fff7e3" stroke="#242e56" stroke-width="3"/><text x="205" y="62" text-anchor="middle" font-size="22" font-weight="800" fill="#242e56">?</text></g>'
      : "";

    return `<svg class="planet-svg" viewBox="0 0 260 240" width="${size}" height="${Math.round(size * 0.92)}" role="img" aria-label="行星小向导">
      <defs>
        <radialGradient id="${gradient}" cx="35%" cy="25%" r="80%">
          <stop offset="0%" stop-color="#ffe89d"/>
          <stop offset="52%" stop-color="#ffc94d"/>
          <stop offset="100%" stop-color="#f0a51d"/>
        </radialGradient>
        <linearGradient id="${ring}" x1="0" x2="1">
          <stop offset="0%" stop-color="#a99bff"/>
          <stop offset="50%" stop-color="#7c6cf0"/>
          <stop offset="100%" stop-color="#5b4bd1"/>
        </linearGradient>
      </defs>
      <ellipse cx="130" cy="128" rx="116" ry="35" fill="none" stroke="url(#${ring})" stroke-width="10" opacity=".55" transform="rotate(-17 130 128)"/>
      <circle cx="130" cy="118" r="72" fill="url(#${gradient})"/>
      <circle cx="130" cy="118" r="72" fill="none" stroke="#e29a15" stroke-width="3" opacity=".45"/>
      <ellipse cx="101" cy="91" rx="14" ry="9" fill="#ffffff" opacity=".24" transform="rotate(-24 101 91)"/>
      <circle cx="86" cy="150" r="10" fill="#e9a21d" opacity=".45"/>
      <circle cx="174" cy="145" r="7" fill="#e9a21d" opacity=".4"/>
      <circle cx="168" cy="80" r="5" fill="#e9a21d" opacity=".35"/>
      <circle cx="72" cy="113" r="8" fill="#ff8a5c" opacity=".28"/>
      <circle cx="183" cy="119" r="10" fill="#ff8a5c" opacity=".24"/>
      <g class="planet-face">${eyes}${mouth}<ellipse cx="83" cy="126" rx="11" ry="5" fill="#ff7a59" opacity=".38"/><ellipse cx="177" cy="126" rx="11" ry="5" fill="#ff7a59" opacity=".38"/></g>
      <path d="M30 178c30 26 172 30 202-2" fill="none" stroke="url(#${ring})" stroke-width="10" stroke-linecap="round" transform="rotate(-17 130 128)" opacity=".9"/>
      <g fill="#fff4c7" opacity=".9">
        <path d="m47 55 3 8 8 3-8 3-3 8-3-8-8-3 8-3z"/>
        <path d="m213 171 2.4 6.4 6.4 2.4-6.4 2.4-2.4 6.4-2.4-6.4-6.4-2.4 6.4-2.4z"/>
        <circle cx="220" cy="34" r="3.2"/>
        <circle cx="38" cy="144" r="3.8"/>
      </g>
      ${extra}
    </svg>`;
  }

  /* ---------------------------------- 状态管理 ---------------------------------- */

  function defaultState() {
    return {
      version: 1,
      profile: { name: "小宇航员", grade: 1, onboarded: false, theme: "light" },
      settings: { sound: true, confetti: true, dailyGoal: 20 },
      stats: {
        xp: 0,
        stars: 0,
        totalAnswered: 0,
        totalCorrect: 0,
        streak: 0,
        bestStreak: 0,
        mistakesFixed: 0,
        timedBest: 0,
        gradesVisited: [],
        badges: [],
        days: {},
        topics: {},
        sessions: [],
        mistakes: []
      }
    };
  }

  function hydrate(raw) {
    const base = defaultState();
    if (!raw || typeof raw !== "object") return base;
    const profile = raw.profile && typeof raw.profile === "object" ? raw.profile : {};
    const settings = raw.settings && typeof raw.settings === "object" ? raw.settings : {};
    const stats = raw.stats && typeof raw.stats === "object" ? raw.stats : {};
    const name = typeof profile.name === "string" && profile.name.trim()
      ? profile.name.trim().slice(0, 12)
      : base.profile.name;
    const gradeId = Number(profile.grade);
    const dailyGoal = Number(settings.dailyGoal);
    const numericKeys = ["xp", "stars", "totalAnswered", "totalCorrect", "streak", "bestStreak", "mistakesFixed", "timedBest"];
    const cleanStats = { ...base.stats, ...stats };
    for (const key of numericKeys) {
      cleanStats[key] = Math.max(0, Number(cleanStats[key]) || 0);
    }
    return {
      ...base,
      ...raw,
      profile: {
        name,
        grade: GRADES.some((grade) => grade.id === gradeId) ? gradeId : base.profile.grade,
        onboarded: profile.onboarded === true,
        theme: profile.theme === "night" ? "night" : "light"
      },
      settings: {
        sound: typeof settings.sound === "boolean" ? settings.sound : base.settings.sound,
        confetti: typeof settings.confetti === "boolean" ? settings.confetti : base.settings.confetti,
        dailyGoal: GOAL_OPTIONS.includes(dailyGoal) ? dailyGoal : base.settings.dailyGoal
      },
      stats: {
        ...cleanStats,
        gradesVisited: Array.from(new Set((Array.isArray(stats.gradesVisited) ? stats.gradesVisited : [])
          .map(Number)
          .filter((id) => GRADES.some((grade) => grade.id === id)))),
        badges: (Array.isArray(stats.badges) ? stats.badges : [])
          .filter((id, index, list) => typeof id === "string" && BADGES.some((badge) => badge.id === id) && list.indexOf(id) === index),
        days: stats.days && typeof stats.days === "object" ? stats.days : {},
        topics: stats.topics && typeof stats.topics === "object" ? stats.topics : {},
        sessions: Array.isArray(stats.sessions) ? stats.sessions.slice(0, 40) : [],
        mistakes: Array.isArray(stats.mistakes) ? stats.mistakes.slice(0, MAX_MISTAKES) : []
      }
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      return hydrate(JSON.parse(raw));
    } catch (error) {
      return defaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      // 隐私模式或存储空间不足时，应用仍然可以在当前页面继续使用。
    }
  }

  function applyTheme() {
    document.body.dataset.theme = state.profile.theme === "night" ? "night" : "light";
  }

  function addGradeVisited(grade) {
    if (!state.stats.gradesVisited.includes(grade)) {
      state.stats.gradesVisited.push(grade);
    }
  }

  function unlockBadges(activeSession) {
    const fresh = [];
    state.stats.badges = state.stats.badges.filter((id) => typeof id === "string");
    for (const badge of BADGES) {
      if (state.stats.badges.includes(badge.id)) continue;
      let earned = false;
      try {
        earned = Boolean(badge.check(state, activeSession));
      } catch (error) {
        earned = false;
      }
      if (earned) {
        state.stats.badges.push(badge.id);
        fresh.push(badge);
        if (activeSession && Array.isArray(activeSession.unlocked)) {
          activeSession.unlocked.push(badge);
        }
      }
    }
    return fresh;
  }

  function recordMistake(question, rawAnswer) {
    const existing = state.stats.mistakes.find((item) => item.id === question.signature);
    if (existing) {
      existing.myAnswer = rawAnswer;
      existing.lastAt = new Date().toISOString();
      existing.attempts = (existing.attempts || 1) + 1;
      return;
    }
    state.stats.mistakes.unshift({
      id: question.signature,
      question,
      prompt: question.prompt,
      answer: question.answer,
      unit: question.unit || "",
      explanation: question.explanation,
      hint: question.hint,
      topicId: question.topicId,
      topicName: question.topicName,
      grade: question.grade,
      inputMode: question.inputMode,
      kind: question.kind,
      choices: question.choices,
      myAnswer: rawAnswer,
      createdAt: new Date().toISOString(),
      lastAt: new Date().toISOString(),
      attempts: 1
    });
    if (state.stats.mistakes.length > MAX_MISTAKES) {
      state.stats.mistakes.length = MAX_MISTAKES;
    }
  }

  function resolveMistake(signature) {
    const index = state.stats.mistakes.findIndex((item) => item.id === signature);
    if (index >= 0) {
      state.stats.mistakes.splice(index, 1);
      state.stats.mistakesFixed = (state.stats.mistakesFixed || 0) + 1;
      return true;
    }
    return false;
  }

  /* ---------------------------------- 声音与彩带 ---------------------------------- */

  function playSound(kind) {
    if (!state.settings.sound) return;
    try {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return;
      if (!audioContext) audioContext = new AudioCtor();
      if (audioContext.state === "suspended") audioContext.resume().catch(() => {});
      const now = audioContext.currentTime;
      const notes = kind === "correct"
        ? [[660, 0], [880, 0.1]]
        : kind === "wrong"
          ? [[280, 0], [210, 0.13]]
          : kind === "badge"
            ? [[523, 0], [659, 0.09], [784, 0.18], [1047, 0.28]]
            : kind === "start"
              ? [[440, 0], [660, 0.1]]
              : [[520, 0]];
      notes.forEach(([frequency, offset]) => {
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        oscillator.type = kind === "wrong" ? "triangle" : "sine";
        oscillator.frequency.setValueAtTime(frequency, now + offset);
        gain.gain.setValueAtTime(0.0001, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.055, now + offset + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.16);
        oscillator.connect(gain);
        gain.connect(audioContext.destination);
        oscillator.start(now + offset);
        oscillator.stop(now + offset + 0.18);
      });
    } catch (error) {
      // 浏览器不允许播放声音时，静默降级。
    }
  }

  function burstConfetti(count = 60) {
    if (!state.settings.confetti || !confettiLayer) return;
    const colors = ["#ff7a59", "#ffc94d", "#7c6cf0", "#26a69a", "#5aa9e6", "#f4a3c0"];
    const fragment = document.createDocumentFragment();
    for (let i = 0; i < count; i += 1) {
      const piece = document.createElement("span");
      piece.className = "confetti-piece";
      piece.style.left = `${Math.random() * 100}%`;
      piece.style.backgroundColor = colors[i % colors.length];
      piece.style.setProperty("--delay", `${Math.random() * 0.35}s`);
      piece.style.setProperty("--duration", `${1.7 + Math.random() * 1.2}s`);
      piece.style.setProperty("--drift", `${(Math.random() - 0.5) * 180}px`);
      piece.style.setProperty("--rotate", `${Math.random() * 360}deg`);
      piece.style.width = `${6 + Math.random() * 7}px`;
      piece.style.height = `${8 + Math.random() * 9}px`;
      piece.style.borderRadius = Math.random() > 0.6 ? "50%" : "2px";
      fragment.appendChild(piece);
    }
    confettiLayer.appendChild(fragment);
    window.setTimeout(() => {
      confettiLayer.innerHTML = "";
    }, 3200);
  }

  function toast(message, tone = "info") {
    if (!toastEl) return;
    window.clearTimeout(toastTimer);
    const iconName = tone === "success" ? "check" : tone === "badge" ? "trophy" : tone === "warn" ? "bulb" : "sparkles";
    toastEl.className = `toast is-${tone} is-visible`;
    toastEl.innerHTML = `${icon(iconName)}<span>${escapeHtml(message)}</span>`;
    toastTimer = window.setTimeout(() => {
      toastEl.classList.remove("is-visible");
    }, 2800);
  }

  /* ---------------------------------- 弹窗 ---------------------------------- */

  function openModal({ title, eyebrow = "", body, actions = [], dismissible = true, wide = false }) {
    const actionHtml = actions.length
      ? `<div class="modal-actions">${actions.map((action) => `<button type="button" class="btn ${action.variant === "primary" ? "btn-primary" : action.variant === "danger" ? "btn-danger" : "btn-ghost"}" data-action="${escapeHtml(action.action)}">${escapeHtml(action.label)}</button>`).join("")}</div>`
      : "";
    modalRoot.innerHTML = `<div class="modal-backdrop" ${dismissible ? 'data-action="modal-backdrop"' : ""}>
      <section class="modal ${wide ? "modal-wide" : ""}" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
        ${dismissible ? `<button type="button" class="modal-close" data-action="close-modal" aria-label="关闭">${icon("close")}</button>` : ""}
        <div class="modal-head">
          ${eyebrow ? `<span class="eyebrow">${escapeHtml(eyebrow)}</span>` : ""}
          <h2>${escapeHtml(title)}</h2>
        </div>
        <div class="modal-body">${body}</div>
        ${actionHtml}
      </section>
    </div>`;
    document.body.classList.add("modal-open");
    const focusTarget = modalRoot.querySelector("input, select, button:not(.modal-close)");
    if (focusTarget) {
      window.setTimeout(() => focusTarget.focus({ preventScroll: true }), 80);
    }
  }

  function closeModal() {
    if (!modalRoot) return;
    modalRoot.innerHTML = "";
    document.body.classList.remove("modal-open");
  }

  function hasModal() {
    return Boolean(modalRoot && modalRoot.children.length);
  }

  function openConfirm({ title, message, confirmLabel, action, danger = false }) {
    openModal({
      title,
      eyebrow: "请确认",
      body: `<p class="modal-copy">${escapeHtml(message)}</p>`,
      actions: [
        { label: "再想想", action: "close-modal", variant: "ghost" },
        { label: confirmLabel, action, variant: danger ? "danger" : "primary" }
      ]
    });
  }

  /* ---------------------------------- 页面框架 ---------------------------------- */

  function navLink(href, label, active, iconName) {
    return `<a class="nav-link ${active ? "is-active" : ""}" href="${href}">${icon(iconName)}<span>${label}</span></a>`;
  }

  function header(active = "home") {
    const today = todayData();
    const goal = state.settings.dailyGoal;
    return `<header class="site-header">
      <div class="header-inner">
        <a class="brand" href="#/home" aria-label="数学小星球首页">
          <span class="brand-planet">${planetSvg(48)}</span>
          <span class="brand-copy"><strong>数学小星球</strong><small>MATH PLANET</small></span>
        </a>
        <nav class="main-nav" aria-label="主导航">
          ${navLink("#/home", "首页", active === "home", "home")}
          ${navLink("#/grades", "题库", active === "grades", "book")}
          ${navLink("#/mistakes", "错题本", active === "mistakes", "refresh")}
          ${navLink("#/growth", "成长册", active === "growth", "chart")}
        </nav>
        <div class="header-stats">
          <span class="header-chip" title="累计星星">${icon("star")}<strong>${state.stats.stars}</strong></span>
          <span class="header-chip" title="连续学习天数">${icon("flame")}<strong>${state.stats.streak}</strong></span>
          <button type="button" class="icon-btn" data-action="toggle-sound" aria-label="${state.settings.sound ? "关闭音效" : "打开音效"}">${icon(state.settings.sound ? "volume" : "mute")}</button>
          <a class="icon-btn" href="#/settings" aria-label="设置">${icon("gear")}</a>
        </div>
      </div>
      <div class="header-progress" aria-hidden="true"><span style="width:${state.settings.dailyGoal ? Math.min(100, (today.answered / state.settings.dailyGoal) * 100) : 0}%"></span></div>
    </header>`;
  }

  function mobileNav(active = "home") {
    const mistakeCount = state.stats.mistakes.length;
    return `<nav class="mobile-nav" aria-label="移动端导航">
      <a class="${active === "home" ? "is-active" : ""}" href="#/home">${icon("home")}<span>首页</span></a>
      <a class="${active === "grades" ? "is-active" : ""}" href="#/grades">${icon("book")}<span>题库</span></a>
      <a class="${active === "mistakes" ? "is-active" : ""}" href="#/mistakes">${icon("refresh")}<span>错题${mistakeCount ? `<b>${mistakeCount}</b>` : ""}</span></a>
      <a class="${active === "growth" ? "is-active" : ""}" href="#/growth">${icon("chart")}<span>成长</span></a>
    </nav>`;
  }

  function footer() {
    return `<footer class="site-footer">
      <span class="footer-brand">${planetSvg(34)} 数学小星球</span>
      <p>每天一点点，数字就会发光。题库自动出题，答案与解析均在本地完成。</p>
      <span class="footer-note">适合小学 1–6 年级 · 无需联网</span>
    </footer>`;
  }

  function pageHead(eyebrow, title, intro) {
    return `<section class="page-head">
      <span class="eyebrow">${escapeHtml(eyebrow)}</span>
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(intro)}</p>
    </section>`;
  }

  function gradeTabs(activeGrade, action = "select-grade") {
    return `<div class="grade-tabs" role="tablist" aria-label="选择年级">
      ${GRADES.map((grade) => `<button type="button" role="tab" aria-selected="${grade.id === activeGrade}" class="grade-tab ${grade.id === activeGrade ? "is-active" : ""}" data-action="${action}" data-grade="${grade.id}">
        <span class="grade-num">${grade.id}</span>
        <span class="grade-tab-copy"><strong>${grade.name}</strong><small>${grade.tag}</small></span>
      </button>`).join("")}
    </div>`;
  }

  function topicCard(topic, grade) {
    return `<button type="button" class="topic-card tone-${topic.tone}" data-action="start-topic" data-topic="${topic.id}" data-grade="${grade}">
      <span class="topic-symbol" aria-hidden="true">${escapeHtml(topic.symbol)}</span>
      <span class="topic-main">
        <span class="topic-name">${escapeHtml(topic.name)}</span>
        <span class="topic-desc">${escapeHtml(topic.desc)}</span>
        <span class="topic-meta">${masteryDots(topic.id)}<span>${masteryLabel(topicMastery(topic.id))}</span></span>
      </span>
      <span class="topic-arrow">${icon("arrow")}</span>
    </button>`;
  }

  function mixedCard(grade) {
    return `<button type="button" class="topic-card topic-mixed" data-action="start-topic" data-topic="mixed" data-grade="${grade}">
      <span class="topic-symbol" aria-hidden="true">${icon("sparkles")}</span>
      <span class="topic-main">
        <span class="topic-name">综合练习</span>
        <span class="topic-desc">把本年级的题型混合起来，看看你是不是全能小选手。</span>
        <span class="topic-meta"><span class="pill pill-warm">推荐</span><span>每次 10 题</span></span>
      </span>
      <span class="topic-arrow">${icon("arrow")}</span>
    </button>`;
  }

  function topicGrid(gradeId) {
    const grade = getGrade(gradeId);
    return `<div class="topic-grid">${mixedCard(grade.id)}${grade.topics.map((topic) => topicCard(topic, grade.id)).join("")}</div>`;
  }

  function statCard(label, value, suffix, iconName, tone, extra = "") {
    return `<article class="stat-card tone-${tone}">
      <span class="stat-icon">${icon(iconName)}</span>
      <div><span class="stat-label">${label}</span><div class="stat-value">${value}<small>${suffix}</small></div>${extra}</div>
    </article>`;
  }

  /* ---------------------------------- 首页 ---------------------------------- */

  function renderHome() {
    const grade = getGrade(state.profile.grade);
    const day = todayData();
    const goal = state.settings.dailyGoal;
    const goalPercent = Math.min(100, goal ? (day.answered / goal) * 100 : 0);
    const level = levelOf();
    const tip = TIPS[new Date().getDate() % TIPS.length];
    const recent = state.stats.sessions.slice(0, 2);
    const mission1 = day.answered >= goal;
    const mission2 = (day.bestStreak || 0) >= 3;
    const mission3 = (day.sessions || 0) >= 1;

    return `<div class="page">
      ${header("home")}
      <main class="container home-main">
        <section class="hero">
          <div class="hero-copy">
            <span class="eyebrow">${greeting()}，${escapeHtml(state.profile.name)}</span>
            <h1>让每一个数字<br><em>都闪一下光。</em></h1>
            <p class="hero-lead">选一个年级，从今天最想练的知识点出发。答对会收获星星，卡住了也别怕，小星会陪你一起看解析。</p>
            <div class="hero-actions">
              <button type="button" class="btn btn-primary btn-lg" data-action="quick-start">${icon("play")}开始闯关</button>
              <button type="button" class="btn btn-soft btn-lg" data-action="timed-modal">${icon("clock")}限时挑战</button>
            </div>
            <div class="hero-meta">
              <span>${icon("target")}今日已答 <strong>${day.answered}</strong> 题</span>
              <span>${icon("flame")}连续 <strong>${state.stats.streak}</strong> 天</span>
              <a href="#/mistakes" class="text-link">错题本 <b>${state.stats.mistakes.length}</b> ${icon("arrow")}</a>
            </div>
          </div>
          <div class="hero-visual" aria-hidden="true">
            <div class="orbit-ring"></div>
            <div class="hero-planet">${planetSvg(292, state.stats.streak >= 3 ? "cheer" : "happy")}</div>
            <div class="float-card float-card-a"><span>7 × 8</span><strong>56</strong></div>
            <div class="float-card float-card-b"><span class="frac"><span class="frac-num">3</span><span class="frac-den">4</span></span><strong>分数</strong></div>
            <div class="float-card float-card-c"><span>25%</span><strong>百分数</strong></div>
            <div class="speech-bubble">今天也一起算一算？</div>
          </div>
        </section>

        <section class="stat-strip" aria-label="学习概况">
          <article class="goal-card">
            <div class="goal-ring" style="--p:${goalPercent}%"><div><strong>${day.answered}</strong><span>/${goal}</span></div></div>
            <div class="goal-copy"><span class="stat-label">今日目标</span><strong>${goalPercent >= 100 ? "完成啦！" : `还差 ${Math.max(0, goal - day.answered)} 题`}</strong><small>${goalPercent >= 100 ? "给自己一个大大的赞" : "一小步也算数"}</small></div>
          </article>
          ${statCard("连续学习", state.stats.streak, "天", "flame", "coral", `<small class="stat-extra">最长 ${state.stats.bestStreak} 天</small>`)}
          ${statCard("累计星星", state.stats.stars, "颗", "star", "amber", `<small class="stat-extra">答对一题 +1 星</small>`)}
          ${statCard(`Lv.${level.level}`, level.title, "", "trophy", "violet", `<div class="mini-progress"><span style="width:${level.progress * 100}%"></span></div><small class="stat-extra">${level.current} / ${level.need} XP</small>`)}
        </section>

        <section class="section" id="topics">
          <div class="section-head">
            <div><span class="eyebrow">题库星球</span><h2>${grade.name}的知识点</h2><p>${escapeHtml(grade.summary)} · 点击任意卡片开始 10 题练习</p></div>
            <a class="text-link" href="#/grades">查看全部年级 ${icon("arrow")}</a>
          </div>
          ${gradeTabs(grade.id)}
          ${topicGrid(grade.id)}
        </section>

        <section class="home-lower">
          <article class="panel missions">
            <div class="panel-head"><div><span class="eyebrow">今日任务</span><h3>完成三件小事</h3></div><span class="pill">${[mission1, mission2, mission3].filter(Boolean).length} / 3</span></div>
            <div class="mission-list">
              ${missionRow(mission1, "完成每日目标", `${day.answered} / ${goal} 题`, Math.min(100, (day.answered / goal) * 100))}
              ${missionRow(mission2, "连续答对 3 题", `今日最高连对 ${day.bestStreak || 0} 题`, Math.min(100, ((day.bestStreak || 0) / 3) * 100))}
              ${missionRow(mission3, "完成一次练习", day.sessions ? "已经完成，真不错" : "答完一组题即可完成", day.sessions ? 100 : 0)}
            </div>
          </article>
          <article class="panel tip-card">
            <span class="tip-bulb">${icon("bulb")}</span>
            <span class="eyebrow">小星贴士</span>
            <h3>慢一点，也是在前进</h3>
            <p>${escapeHtml(tip)}</p>
            <button type="button" class="text-btn" data-action="another-tip">换一条贴士 ${icon("refresh")}</button>
          </article>
        </section>

        <section class="home-lower home-lower-reverse">
          <article class="panel recent-card">
            <div class="panel-head"><div><span class="eyebrow">最近航迹</span><h3>刚刚练过的</h3></div><a class="text-link" href="#/growth">成长册 ${icon("arrow")}</a></div>
            ${recent.length ? `<div class="recent-list">${recent.map((item) => `<div class="recent-item"><span class="recent-icon">${icon(item.mode === "timed" ? "clock" : item.mode === "mistake" ? "refresh" : "check")}</span><div><strong>${escapeHtml(item.topicName || "综合练习")}</strong><small>${item.correct} / ${item.total} 题 · ${formatWhen(item.at)}</small></div><span class="recent-score">${Math.round(item.accuracy * 100)}%</span></div>`).join("")}</div>` : `<div class="empty-inline">${planetSvg(72, "think")}<p>还没有练习记录，从上面的知识点开始吧。</p></div>`}
          </article>
          <article class="panel quick-links">
            <div class="panel-head"><div><span class="eyebrow">快捷入口</span><h3>接下来做什么？</h3></div></div>
            <button type="button" class="quick-link" data-action="start-mistakes"><span>${icon("refresh")}</span><div><strong>重练错题</strong><small>${state.stats.mistakes.length} 道题等着你</small></div>${icon("arrow")}</button>
            <a class="quick-link" href="#/growth"><span>${icon("chart")}</span><div><strong>看看成长</strong><small>徽章、连击和知识点掌握</small></div>${icon("arrow")}</a>
            <a class="quick-link" href="#/settings"><span>${icon("gear")}</span><div><strong>调整小星球</strong><small>昵称、每日目标和音效</small></div>${icon("arrow")}</a>
          </article>
        </section>
      </main>
      ${footer()}
      ${mobileNav("home")}
    </div>`;
  }

  function missionRow(done, title, detail, percent) {
    return `<div class="mission ${done ? "is-done" : ""}">
      <span class="mission-check">${done ? icon("check") : ""}</span>
      <div class="mission-copy"><strong>${title}</strong><small>${detail}</small><div class="mini-progress"><span style="width:${Math.max(0, Math.min(100, percent))}%"></span></div></div>
    </div>`;
  }

  /* ---------------------------------- 题库页 ---------------------------------- */

  function renderGrades() {
    const grade = getGrade(state.profile.grade);
    return `<div class="page">
      ${header("grades")}
      <main class="container">
        ${pageHead("题库星球", "按年级找题目", "每个知识点每次出 10 道题，题目会自动变化。练得越多，掌握星星就越亮。")}
        ${gradeTabs(grade.id)}
        <section class="grade-summary">
          <div class="grade-summary-planet">${planetSvg(126, "happy")}</div>
          <div>
            <span class="eyebrow">${grade.tag}</span>
            <h2>${grade.name} · ${grade.topics.length} 个知识点</h2>
            <p>${escapeHtml(grade.summary)}。先选一个知识点，也可以直接挑战综合练习。</p>
          </div>
          <button type="button" class="btn btn-primary" data-action="start-topic" data-topic="mixed" data-grade="${grade.id}">${icon("play")}综合练习</button>
        </section>
        ${topicGrid(grade.id)}
        <section class="section all-grades">
          <div class="section-head"><div><span class="eyebrow">全部年级</span><h2>六年知识地图</h2><p>从 10 以内加减到分数、百分数和圆，按自己的节奏来。</p></div></div>
          <div class="grade-map">
            ${GRADES.map((item) => `<button type="button" class="grade-map-card ${item.id === grade.id ? "is-active" : ""}" data-action="select-grade" data-grade="${item.id}">
              <span class="grade-map-num">0${item.id}</span>
              <strong>${item.name}</strong>
              <small>${item.summary}</small>
              <span class="grade-map-count">${item.topics.length} 个知识点 ${icon("arrow")}</span>
            </button>`).join("")}
          </div>
        </section>
      </main>
      ${footer()}
      ${mobileNav("grades")}
    </div>`;
  }

  /* ---------------------------------- 练习流程 ---------------------------------- */

  function currentQuestion() {
    return session ? session.questions[session.index] : null;
  }

  function modeLabel(mode) {
    return mode === "timed" ? "限时挑战" : mode === "mistake" ? "错题重练" : "闯关练习";
  }

  function startPractice({ mode = "practice", grade = state.profile.grade, topicId = "mixed", count = 10, duration = 0, mistakeGrade = "all" } = {}) {
    const wantedMistakeGrade = Number(mistakeGrade);
    const mistakeGradeObj = mode === "mistake" && GRADES.some((item) => item.id === wantedMistakeGrade)
      ? getGrade(wantedMistakeGrade)
      : null;
    const gradeObj = mistakeGradeObj || getGrade(grade) || GRADES[0];
    const safeCount = Math.max(1, Math.min(50, Number(count) || 10));
    let questions = [];
    let topicName = "综合练习";

    if (mode === "mistake") {
      const pool = shuffle(state.stats.mistakes.filter((item) => !mistakeGradeObj || Number(item.grade) === mistakeGradeObj.id)).slice(0, 10);
      questions = pool.map((item) => item.question).filter(Boolean);
      topicName = mistakeGradeObj ? `${mistakeGradeObj.name}错题重练` : "错题重练";
      if (!questions.length) {
        toast(mistakeGradeObj ? `这个年级还没有错题，先去做几道${mistakeGradeObj.name}的题吧。` : "错题本还是空的，先去练几道题吧。", "warn");
        return;
      }
    } else {
      const topic = topicId === "mixed" ? null : getTopic(topicId);
      if (topic) topicName = topic.name;
      questions = generateSet({ grade: gradeObj.id, topic: topicId, count: safeCount });
    }

    if (mode !== "mistake" || !mistakeGradeObj) state.profile.grade = gradeObj.id;
    addGradeVisited(gradeObj.id);
    refreshStreak();
    saveState();
    closeModal();
    session = {
      mode,
      grade: gradeObj.id,
      gradeName: gradeObj.name,
      topicId,
      topicName,
      mistakeGrade: mistakeGradeObj ? mistakeGradeObj.id : "all",
      questions,
      index: 0,
      answers: [],
      correct: 0,
      wrong: 0,
      streak: 0,
      maxStreak: 0,
      starsEarned: 0,
      xpEarned: 0,
      unlocked: [],
      startedAt: Date.now(),
      duration,
      endsAt: duration ? Date.now() + duration * 1000 : 0,
      timeLeft: duration,
      currentInput: "",
      selectedChoice: "",
      feedback: null,
      hintShown: false,
      finished: false
    };
    playSound("start");
    go("#/practice");
  }

  function go(hash) {
    closeModal();
    if (window.location.hash === hash) {
      renderRoute();
    } else {
      window.location.hash = hash;
    }
  }

  function renderPractice() {
    if (!session) {
      go("#/home");
      return;
    }
    clearTimer();
    const q = currentQuestion();
    if (!q) {
      finishSession("complete");
      return;
    }
    const feedback = session.feedback;
    const total = session.questions.length;
    const position = session.index + 1;
    const progress = ((session.index + (feedback ? 1 : 0)) / total) * 100;
    const isTimed = session.mode === "timed";
    const questionClass = q.prompt.length > 48 ? "is-long" : "";
    const unit = q.unit ? `<span class="answer-unit">${escapeHtml(q.unit)}</span>` : "";
    const modePill = `<span class="pill ${isTimed ? "pill-warm" : session.mode === "mistake" ? "pill-cool" : ""}">${modeLabel(session.mode)}</span>`;

    app.innerHTML = `<div class="practice-shell">
      <header class="practice-topbar">
        <button type="button" class="icon-btn practice-back" data-action="exit-practice" aria-label="退出练习">${icon("back")}</button>
        <div class="practice-heading"><span class="eyebrow">${escapeHtml(session.gradeName)} · ${escapeHtml(session.topicName)}</span><div class="practice-title-row">${modePill}<span class="practice-counter">第 ${position} / ${total} 题</span></div></div>
        <div class="practice-tools">
          ${isTimed ? `<span class="timer-chip ${session.timeLeft <= 30 ? "is-urgent" : ""}" id="timer-chip">${icon("clock")}<strong id="timer-value">${formatClock(session.timeLeft)}</strong></span>` : ""}
          <span class="streak-chip" title="当前连对">${icon("flame")}<strong>${session.streak}</strong></span>
          <span class="star-chip" title="本组星星">${icon("star")}<strong>${session.starsEarned}</strong></span>
        </div>
      </header>
      <div class="practice-progress"><span style="width:${progress}%"></span></div>
      <main class="practice-main">
        <section class="question-card ${feedback ? (feedback.correct ? "is-correct" : "is-wrong") : ""}">
          <div class="question-meta"><span class="question-topic">${escapeHtml(q.topicName)}</span>${q.instruction ? `<span class="question-instruction">${escapeHtml(q.instruction)}</span>` : `<span class="question-instruction">${q.kind === "choice" ? "选择一个答案" : "填写答案"}</span>`}</div>
          <div class="question-prompt math-text ${questionClass}">${prettyText(q.prompt)}</div>
          ${!feedback ? renderAnswerArea(q, unit) : renderFeedback(q)}
        </section>
        <p class="practice-footnote">${isTimed ? "时间到会自动交卷，先做有把握的题。" : "答错会自动收进错题本，之后可以重练。"} ${icon("bulb")} 小提示：按 Enter 也可以提交。</p>
      </main>
    </div>`;
    startTimerLoop();
  }

  function renderAnswerArea(q, unit) {
    if (q.kind === "choice" || q.inputMode === "choice") {
      return `<div class="choice-grid" role="group" aria-label="选项">
        ${(q.choices || []).map((choice) => `<button type="button" class="choice-btn ${session.selectedChoice === choice ? "is-selected" : ""}" data-action="select-choice" data-choice="${escapeHtml(choice)}">${escapeHtml(choice)}</button>`).join("")}
      </div>
      <div class="submit-row"><button type="button" class="btn btn-primary btn-submit" data-action="submit-answer" ${session.selectedChoice ? "" : "disabled"}>${icon("check")}提交答案</button></div>`;
    }

    const helper = q.inputMode === "fraction"
      ? "分数用 / 输入，例如 3/4；也可以输入相等的小数。"
      : q.unit === "%"
        ? "只填数字，百分号已经准备好了。"
        : q.unit === "°"
          ? "只填数字，单位是度。"
          : "看清楚题目，再填写答案。";

    return `<div class="answer-zone">
      <div class="answer-box">
        <input id="answer-input" class="answer-input" type="text" inputmode="${q.inputMode === "fraction" ? "text" : "decimal"}" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="24" placeholder="在这里输入答案" value="${escapeHtml(session.currentInput)}" aria-label="输入答案">
        ${unit}
      </div>
      <p class="answer-helper">${helper}</p>
      <div class="keypad-tools">
        <button type="button" data-key="-" class="key-tool">负号</button>
        <button type="button" data-key="/" class="key-tool">分数线 /</button>
        <button type="button" data-key="clear" class="key-tool">清空</button>
      </div>
      <div class="keypad" aria-label="数字键盘">
        ${["7", "8", "9", "4", "5", "6", "1", "2", "3", "0", ".", "back"].map((key) => `<button type="button" class="key-btn ${key === "back" ? "key-back" : ""}" data-key="${key}" aria-label="${key === "back" ? "删除" : key}">${key === "back" ? "⌫" : key}</button>`).join("")}
      </div>
      <div class="submit-row"><button type="button" class="btn btn-primary btn-submit" data-action="submit-answer" ${session.currentInput.trim() ? "" : "disabled"}>${icon("check")}提交答案</button></div>
    </div>
    ${session.hintShown ? `<div class="hint-panel"><span class="hint-icon">${icon("bulb")}</span><div><strong>小提示</strong><p>${prettyText(q.hint)}</p></div></div>` : `<div class="hint-row"><button type="button" class="text-btn" data-action="show-hint">${icon("bulb")}需要一点提示？</button></div>`}`;
  }

  function renderFeedback(q) {
    const feedback = session.feedback;
    const isLast = session.index >= session.questions.length - 1;
    return `<div class="feedback ${feedback.correct ? "feedback-correct" : "feedback-wrong"}">
      <div class="feedback-head">
        <span class="feedback-icon">${icon(feedback.correct ? "check" : "bulb")}</span>
        <div><strong>${feedback.correct ? "答对啦！" : "再想一想"}</strong><p>${escapeHtml(feedback.praise)}</p></div>
        <span class="feedback-reward">${feedback.correct ? "+1 ★" : "已收进错题本"}</span>
      </div>
      <div class="feedback-answer">
        <span>正确答案</span><strong class="math-text">${prettyText(answerText(q))}</strong>
        ${feedback.correct ? "" : `<span class="your-answer">你的答案：<b>${escapeHtml(feedback.raw || "（空白）")}</b></span>`}
      </div>
      <div class="explanation"><h4>${icon("bulb")}解析</h4><div class="math-text explanation-text">${prettyText(q.explanation)}</div></div>
      <div class="feedback-actions">
        <span class="feedback-streak">${session.streak >= 2 ? `${icon("flame")}连续答对 ${session.streak} 题` : "每一步都算数"}</span>
        <button type="button" class="btn btn-primary" data-action="next-question">${isLast ? "查看结果" : "下一题"}${icon("arrow")}</button>
      </div>
    </div>`;
  }

  function submitCurrent() {
    if (!session || session.finished || session.feedback) return;
    const q = currentQuestion();
    if (!q) return;
    const input = document.getElementById("answer-input");
    const raw = q.kind === "choice" || q.inputMode === "choice"
      ? session.selectedChoice
      : (input ? input.value : session.currentInput).trim();
    if (!raw) {
      toast("先写下你的答案吧。", "warn");
      if (input) input.focus();
      return;
    }

    const correct = checkAnswer(q, raw);
    session.currentInput = raw;
    session.answers.push({ question: q, raw, correct });
    let praise;
    if (correct) {
      session.correct += 1;
      session.streak += 1;
      session.maxStreak = Math.max(session.maxStreak, session.streak);
      session.starsEarned += 1;
      session.xpEarned += 10;
      state.stats.stars += 1;
      state.stats.xp += 10;
      state.stats.totalCorrect += 1;
      resolveMistake(q.signature);
      praise = PRAISE[Math.floor(Math.random() * PRAISE.length)];
      playSound("correct");
    } else {
      session.wrong += 1;
      session.streak = 0;
      session.xpEarned += 2;
      state.stats.xp += 2;
      recordMistake(q, raw);
      praise = COMFORT[Math.floor(Math.random() * COMFORT.length)];
      playSound("wrong");
    }
    state.stats.totalAnswered += 1;
    const topicRecord = state.stats.topics[q.topicId] || { attempts: 0, correct: 0 };
    topicRecord.attempts += 1;
    if (correct) topicRecord.correct += 1;
    state.stats.topics[q.topicId] = topicRecord;
    const day = ensureDay();
    day.answered += 1;
    if (correct) day.correct += 1;
    day.bestStreak = Math.max(day.bestStreak || 0, session.streak);
    refreshStreak();

    session.feedback = {
      correct,
      raw,
      praise,
      answer: answerText(q)
    };
    const fresh = unlockBadges(session);
    if (fresh.length) {
      toast(`解锁徽章：${fresh.map((badge) => badge.name).join("、")}`, "badge");
      if (fresh.some((badge) => badge.id === "streak3" || badge.id === "streak7")) {
        burstConfetti(30);
      }
    }
    saveState();
    renderPractice();
  }

  function nextQuestion() {
    if (!session || !session.feedback) return;
    if (session.index >= session.questions.length - 1) {
      finishSession("complete");
      return;
    }
    session.index += 1;
    session.feedback = null;
    session.selectedChoice = "";
    session.currentInput = "";
    session.hintShown = false;
    playSound("click");
    renderPractice();
  }

  function finishSession(reason) {
    if (!session || session.finished) return;
    session.finished = true;
    clearTimer();
    const answered = session.answers.length;
    const elapsed = Math.max(1, Math.round((Date.now() - session.startedAt) / 1000));
    let bonusStars = 0;
    let bonusXp = 0;
    if (answered > 0) {
      bonusStars = 2;
      bonusXp = 5;
      state.stats.stars += bonusStars;
      state.stats.xp += bonusXp;
    }
    const day = ensureDay();
    day.sessions = (day.sessions || 0) + 1;
    day.minutes = (day.minutes || 0) + Math.max(0, Math.round(elapsed / 60));
    if (session.mode === "timed") {
      state.stats.timedBest = Math.max(Number(state.stats.timedBest) || 0, session.correct);
    }
    unlockBadges(session);
    refreshStreak();
    const wrongAnswers = session.answers
      .filter((answer) => !answer.correct)
      .map((answer) => ({ question: answer.question, raw: answer.raw }));
    const result = {
      config: {
        mode: session.mode,
        grade: session.grade,
        topicId: session.topicId,
        count: session.questions.length,
        duration: session.duration,
        mistakeGrade: session.mistakeGrade || "all"
      },
      mode: session.mode,
      grade: session.grade,
      gradeName: session.gradeName,
      topicId: session.topicId,
      topicName: session.topicName,
      answered,
      total: session.questions.length,
      correct: session.correct,
      wrong: session.wrong,
      accuracy: answered ? session.correct / answered : 0,
      stars: session.starsEarned + bonusStars,
      xp: session.xpEarned + bonusXp,
      maxStreak: session.maxStreak,
      duration: elapsed,
      reason,
      wrongAnswers,
      newBadges: (session.unlocked || []).slice(),
      at: new Date().toISOString()
    };
    state.stats.sessions.unshift({
      at: result.at,
      mode: result.mode,
      grade: result.grade,
      gradeName: result.gradeName,
      topicId: result.topicId,
      topicName: result.topicName,
      correct: result.correct,
      total: result.total,
      accuracy: result.accuracy,
      stars: result.stars,
      duration: result.duration
    });
    if (state.stats.sessions.length > 40) state.stats.sessions.length = 40;
    saveState();
    lastResult = result;
    session = null;
    window.setTimeout(() => {
      if (window.location.hash === "#/result") {
        if (result.accuracy >= 0.8 || result.reason === "complete") burstConfetti(result.accuracy >= 0.8 ? 70 : 36);
      }
    }, 260);
    go("#/result");
  }

  function clearTimer() {
    if (timerInterval) {
      window.clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function startTimerLoop() {
    clearTimer();
    if (!session || session.mode !== "timed" || session.finished) return;
    const tick = () => {
      if (!session || session.finished) {
        clearTimer();
        return;
      }
      const left = Math.max(0, Math.ceil((session.endsAt - Date.now()) / 1000));
      session.timeLeft = left;
      const timerValue = document.getElementById("timer-value");
      if (timerValue) timerValue.textContent = formatClock(left);
      const chip = document.getElementById("timer-chip");
      if (chip) chip.classList.toggle("is-urgent", left <= 30);
      if (left <= 0) {
        clearTimer();
        finishSession("time");
      }
    };
    tick();
    timerInterval = window.setInterval(tick, 400);
  }

  /* ---------------------------------- 结果页 ---------------------------------- */

  function resultHeadline(result) {
    if (result.reason === "time") return result.correct >= 10 ? "时间到，冲刺漂亮！" : "时间到，先看看收获";
    if (result.accuracy >= 0.9) return "这一组，稳得很！";
    if (result.accuracy >= 0.7) return "完成得不错！";
    if (result.accuracy >= 0.5) return "已经走过一半啦";
    return "每一次尝试都算数";
  }

  function resultMessage(result) {
    if (!result.answered) return "这次先熟悉了题型和节奏，准备好后再出发。";
    if (result.mode === "mistake") return result.accuracy >= 0.8 ? "错题正在变成你的拿手题。" : "把这些题再看一遍，下次会更顺。";
    if (result.reason === "time") return "限时挑战比的是专注和取舍，你已经完成了一次很棒的冲刺。";
    if (result.accuracy >= 0.9) return "准确率很高，说明你不仅会算，也很会检查。";
    if (result.accuracy >= 0.6) return "大部分题目都拿下了，把错题看一遍就更扎实。";
    return "别灰心，先读懂每道题的解析，再练一组会轻松很多。";
  }

  function resultPerfectMarkup(result) {
    if (!result.answered) {
      return `<section class="perfect-card">${icon("bulb")}<div><h2>先热热身，下一次一定更顺</h2><p>这次还没有提交答案。可以先从熟悉的知识点开始，慢慢找到自己的节奏。</p></div><a class="btn btn-soft" href="#/home">${icon("home")}回到首页</a></section>`;
    }
    if (result.answered < result.total) {
      return `<section class="perfect-card">${icon("check")}<div><h2>完成了 ${result.answered} 道题，稳稳的</h2><p>这次作答没有错题${result.reason === "time" ? "，只是时间到啦，下次可以再快一点" : ""}。保持这个准确率，继续往前走。</p></div><button type="button" class="btn btn-soft" data-action="retry-session">${icon("refresh")}再来一组</button></section>`;
    }
    return `<section class="perfect-card">${icon("trophy")}<div><h2>全部答对，太漂亮了！</h2><p>没有错题，说明这一组知识点你已经掌握得很稳。要不要挑战一组限时题？</p></div><button type="button" class="btn btn-soft" data-action="timed-modal">${icon("clock")}去挑战</button></section>`;
  }

  function renderResult() {
    if (!lastResult) {
      go("#/home");
      return;
    }
    const result = lastResult;
    const percent = Math.round(result.accuracy * 100);
    const mood = result.accuracy >= 0.85 ? "cheer" : result.accuracy >= 0.55 ? "happy" : "comfort";
    const newBadges = (result.newBadges || []).map(getBadge).filter(Boolean);
    return `<div class="page">
      ${header("home")}
      <main class="container result-main">
        <section class="result-hero">
          <div class="result-visual">${planetSvg(236, mood)}<span class="result-spark s1">✦</span><span class="result-spark s2">✦</span><span class="result-spark s3">✦</span></div>
          <div class="result-copy">
            <span class="eyebrow">${escapeHtml(result.gradeName)} · ${escapeHtml(result.topicName)}</span>
            <h1>${resultHeadline(result)}</h1>
            <p>${resultMessage(result)}</p>
            <div class="result-tags">
              <span class="pill ${result.reason === "time" ? "pill-warm" : ""}">${result.reason === "time" ? "时间到" : modeLabel(result.mode)}</span>
              <span class="pill">用时 ${formatDuration(result.duration)}</span>
              <span class="pill">最高连对 ${result.maxStreak} 题</span>
            </div>
          </div>
          <div class="score-ring" style="--score:${percent}%"><div><strong>${percent}<small>%</small></strong><span>正确率</span></div></div>
        </section>

        <section class="result-stats">
          <div class="result-stat"><span>${icon("check")}</span><strong>${result.correct}<small> / ${result.answered}</small></strong><p>答对题数</p></div>
          <div class="result-stat"><span>${icon("star")}</span><strong>+${result.stars}</strong><p>获得星星</p></div>
          <div class="result-stat"><span>${icon("sparkles")}</span><strong>+${result.xp}</strong><p>经验值 XP</p></div>
          <div class="result-stat"><span>${icon("target")}</span><strong>${result.maxStreak}</strong><p>最高连对</p></div>
        </section>

        ${newBadges.length ? `<section class="new-badges"><div class="section-head"><div><span class="eyebrow">新发现</span><h2>解锁了 ${newBadges.length} 枚徽章</h2></div></div><div class="badge-row">${newBadges.map(badgeMarkup).join("")}</div></section>` : ""}

        ${result.wrongAnswers.length ? `<section class="review-section">
          <div class="section-head"><div><span class="eyebrow">错题回看</span><h2>把这 ${result.wrongAnswers.length} 道题变成收获</h2><p>已经自动放进错题本，之后可以重练。</p></div><a href="#/mistakes" class="text-link">去错题本 ${icon("arrow")}</a></div>
          <div class="review-list">${result.wrongAnswers.map(({ question, raw }) => `<article class="review-card">
            <div class="review-top"><span class="pill">${escapeHtml(question.topicName)}</span><span class="review-index">正确答案 <strong>${prettyText(answerText(question))}</strong></span></div>
            <div class="math-text review-prompt">${prettyText(question.prompt)}</div>
            <div class="review-answer">你的答案：<b>${escapeHtml(raw || "（空白）")}</b></div>
            <details><summary>看解析</summary><div class="math-text explanation-text">${prettyText(question.explanation)}</div></details>
          </article>`).join("")}</div>
        </section>` : resultPerfectMarkup(result)}

        <div class="result-actions">
          <button type="button" class="btn btn-primary btn-lg" data-action="retry-session">${icon("refresh")}再练一组</button>
          <button type="button" class="btn btn-soft" data-action="start-mistakes" ${state.stats.mistakes.length ? "" : "disabled"}>${icon("book")}重练错题</button>
          <a class="btn btn-ghost" href="#/home">${icon("home")}回到星球</a>
        </div>
      </main>
      ${footer()}
      ${mobileNav("home")}
    </div>`;
  }

  function badgeMarkup(badge) {
    return `<article class="badge-card ${state.stats.badges.includes(badge.id) ? "is-earned" : "is-locked"}">
      <span class="badge-icon tone-${badge.tone}">${icon(badge.icon)}</span>
      <strong>${escapeHtml(badge.name)}</strong>
      <small>${escapeHtml(badge.desc)}</small>
    </article>`;
  }

  /* ---------------------------------- 错题本 ---------------------------------- */

  function renderMistakes() {
    const all = state.stats.mistakes;
    const filtered = mistakeFilter === "all" ? all : all.filter((item) => item.grade === Number(mistakeFilter));
    return `<div class="page">
      ${header("mistakes")}
      <main class="container">
        ${pageHead("错题本", "错题不是敌人", "每一道错题都在告诉你：哪里还可以再稳一点。订正过的题会自动从本子里消失。")}
        <section class="mistake-toolbar">
          <div class="filter-chips" role="group" aria-label="按年级筛选">
            <button type="button" class="chip ${mistakeFilter === "all" ? "is-active" : ""}" data-action="mistake-filter" data-filter="all">全部 <b>${all.length}</b></button>
            ${GRADES.map((grade) => `<button type="button" class="chip ${String(grade.id) === String(mistakeFilter) ? "is-active" : ""}" data-action="mistake-filter" data-filter="${grade.id}">${grade.name} <b>${all.filter((item) => item.grade === grade.id).length}</b></button>`).join("")}
          </div>
          <div class="toolbar-actions">
            <button type="button" class="btn btn-primary" data-action="start-mistakes" ${filtered.length ? "" : "disabled"}>${icon("play")}重练${filtered.length ? ` ${Math.min(10, filtered.length)} 题` : ""}</button>
            <button type="button" class="btn btn-ghost" data-action="clear-mistakes" ${all.length ? "" : "disabled"}>${icon("trash")}清空</button>
          </div>
        </section>
        ${filtered.length ? `<div class="mistake-list">${filtered.map(mistakeCard).join("")}</div>` : `<section class="empty-state">${planetSvg(180, "cheer")}<span class="eyebrow">${all.length ? "这个年级还没有错题" : "错题本是空的"}</span><h2>${all.length ? "换个年级看看吧" : "保持得很好！"}</h2><p>${all.length ? "其他年级的错题还在等你。" : "继续练习，遇到不会的题也没关系，小星会帮你收好。"}</p><a class="btn btn-primary" href="#/grades">去题库练习 ${icon("arrow")}</a></section>`}
      </main>
      ${footer()}
      ${mobileNav("mistakes")}
    </div>`;
  }

  function mistakeCard(item) {
    return `<article class="mistake-card">
      <header class="mistake-head">
        <div class="mistake-tags"><span class="pill">${escapeHtml(item.topicName)}</span><span class="mistake-grade">${getGrade(item.grade).name}</span><span class="mistake-time">${formatWhen(item.lastAt || item.createdAt)}</span></div>
        <button type="button" class="icon-btn icon-btn-small" data-action="remove-mistake" data-id="${escapeHtml(item.id)}" aria-label="移出错题本">${icon("close")}</button>
      </header>
      <div class="math-text mistake-prompt">${prettyText(item.prompt)}</div>
      <div class="mistake-answers"><span>你的答案 <b>${escapeHtml(item.myAnswer || "（空白）")}</b></span><span>正确答案 <b>${prettyText(item.answer + (item.unit || ""))}</b></span></div>
      <details class="mistake-details"><summary>${icon("bulb")}看提示与解析</summary><div class="mistake-hint"><strong>提示</strong><p class="math-text">${prettyText(item.hint || "")}</p></div><div class="math-text explanation-text">${prettyText(item.explanation || "")}</div></details>
    </article>`;
  }

  /* ---------------------------------- 成长册 ---------------------------------- */

  function renderGrowth() {
    const level = levelOf();
    const grade = getGrade(growthGrade);
    const week = lastNDays(7);
    const weekMax = Math.max(1, ...week.map((day) => day.data.answered));
    const topicRows = grade.topics.map((topic) => {
      const record = state.stats.topics[topic.id] || { attempts: 0, correct: 0 };
      const accuracy = record.attempts ? record.correct / record.attempts : 0;
      return `<div class="mastery-row"><div class="mastery-row-head"><button type="button" class="mastery-topic" data-action="start-topic" data-topic="${topic.id}" data-grade="${grade.id}">${escapeHtml(topic.name)}${icon("play")}</button><span>${record.attempts ? `${Math.round(accuracy * 100)}% · ${record.attempts} 题` : "还没练过"}</span></div><div class="mastery-bar"><span style="width:${record.attempts ? Math.max(4, accuracy * 100) : 0}%"></span></div></div>`;
    }).join("");
    const weak = grade.topics
      .map((topic) => ({ topic, record: state.stats.topics[topic.id] || { attempts: 0, correct: 0 } }))
      .filter(({ record }) => record.attempts >= 3)
      .sort((a, b) => (a.record.correct / a.record.attempts) - (b.record.correct / b.record.attempts))[0];

    return `<div class="page">
      ${header("growth")}
      <main class="container">
        ${pageHead("成长册", "看看你走过的星轨", "答题、连击、订正和徽章都会被记录在这里。不是和别人比，是和昨天的自己比。")}
        <section class="growth-hero">
          <div class="level-orbit">
            <div class="level-ring" style="--level:${level.progress * 100}%"><div><strong>Lv.${level.level}</strong><span>${level.title}</span></div></div>
            <span class="level-planet">${planetSvg(88, "happy")}</span>
          </div>
          <div class="growth-copy">
            <span class="eyebrow">当前等级</span>
            <h2>${level.title}</h2>
            <p>再获得 <strong>${level.need - level.current}</strong> XP 就能升到 Lv.${level.level + 1}。每答对一题 +10 XP，参与练习也有经验。</p>
            <div class="xp-bar"><span style="width:${level.progress * 100}%"></span></div>
            <div class="xp-meta"><span>${level.current} / ${level.need} XP</span><span>累计 ${level.xp} XP</span></div>
          </div>
          <div class="growth-stats">
            <div><strong>${state.stats.totalAnswered}</strong><span>累计答题</span></div>
            <div><strong>${Math.round(accuracyOf() * 100)}%</strong><span>总正确率</span></div>
            <div><strong>${state.stats.mistakesFixed}</strong><span>订正错题</span></div>
          </div>
        </section>

        <section class="section">
          <div class="section-head"><div><span class="eyebrow">近七天</span><h2>每天一点点</h2><p>柱子的高度是当天答过的题数。</p></div><span class="pill">本周 ${week.reduce((sum, day) => sum + day.data.answered, 0)} 题</span></div>
          <div class="week-chart">${week.map((day) => `<div class="week-col"><span class="week-value">${day.data.answered || ""}</span><div class="week-bar-track"><span class="week-bar ${day.key === todayKey() ? "is-today" : ""}" style="height:${day.data.answered ? Math.max(6, (day.data.answered / weekMax) * 100) : 2}%"></span></div><span class="week-label">${day.label}</span></div>`).join("")}</div>
        </section>

        <section class="section">
          <div class="section-head"><div><span class="eyebrow">知识点掌握</span><h2>哪一颗星最亮？</h2><p>正确率越高、练习越多，掌握度就越高。</p></div><div class="growth-grade-select">${gradeTabs(grade.id, "growth-grade")}</div></div>
          <div class="growth-grid">
            <div class="panel mastery-panel">${topicRows}</div>
            <div class="panel advice-panel">
              <span class="tip-bulb">${icon("target")}</span>
              <span class="eyebrow">学习建议</span>
              <h3>${weak ? `再照顾一下「${escapeHtml(weak.topic.name)}」` : "先从一个知识点开始"}</h3>
              <p>${weak ? `这个知识点目前正确率 ${Math.round((weak.record.correct / weak.record.attempts) * 100)}%，再练一组，把错题里的思路补上。` : "练习 3 道以上，小星就能看出你的掌握情况，并给出更具体的建议。"}</p>
              <button type="button" class="btn btn-soft" data-action="start-topic" data-topic="${weak ? weak.topic.id : grade.topics[0].id}" data-grade="${grade.id}">${icon("play")}去练一组</button>
            </div>
          </div>
        </section>

        <section class="section">
          <div class="section-head"><div><span class="eyebrow">徽章墙</span><h2>收集属于你的星章</h2><p>已解锁 ${state.stats.badges.length} / ${BADGES.length} 枚。</p></div></div>
          <div class="badge-grid">${BADGES.map(badgeMarkup).join("")}</div>
        </section>

        <section class="section">
          <div class="section-head"><div><span class="eyebrow">练习记录</span><h2>最近走过的路</h2></div><a class="text-link" href="#/mistakes">看错题 ${icon("arrow")}</a></div>
          ${state.stats.sessions.length ? `<div class="session-list">${state.stats.sessions.slice(0, 8).map((item) => `<div class="session-row"><span class="session-icon">${icon(item.mode === "timed" ? "clock" : item.mode === "mistake" ? "refresh" : "check")}</span><div class="session-copy"><strong>${escapeHtml(item.topicName || "综合练习")}</strong><small>${getGrade(item.grade).name} · ${formatWhen(item.at)} · ${formatDuration(item.duration)}</small></div><div class="session-score"><strong>${item.correct}/${item.total}</strong><span>${Math.round(item.accuracy * 100)}%</span></div></div>`).join("")}</div>` : `<div class="empty-inline">${planetSvg(90, "think")}<p>还没有练习记录。完成第一组题，这里就会亮起来。</p></div>`}
        </section>
      </main>
      ${footer()}
      ${mobileNav("growth")}
    </div>`;
  }

  /* ---------------------------------- 设置页 ---------------------------------- */

  function renderSettings() {
    const level = levelOf();
    return `<div class="page">
      ${header("settings")}
      <main class="container settings-main">
        ${pageHead("小星球设置", "把它调成你喜欢的样子", "昵称、年级、每日目标和声音都可以改。所有学习数据只保存在这台设备上。")}
        <form id="settings-form" class="settings-form">
          <section class="panel settings-section">
            <div class="settings-head"><span class="settings-icon tone-coral">${icon("user")}</span><div><h3>我的信息</h3><p>让小星知道怎么称呼你。</p></div></div>
            <div class="field-grid">
              <label class="field"><span>昵称</span><input name="nickname" type="text" maxlength="12" value="${escapeHtml(state.profile.name)}" placeholder="小宇航员"></label>
              <label class="field"><span>默认年级</span><select name="grade">${GRADES.map((grade) => `<option value="${grade.id}" ${grade.id === state.profile.grade ? "selected" : ""}>${grade.name}</option>`).join("")}</select></label>
            </div>
          </section>

          <section class="panel settings-section">
            <div class="settings-head"><span class="settings-icon tone-amber">${icon("target")}</span><div><h3>每日目标</h3><p>目标不用太大，每天能完成最重要。</p></div></div>
            <div class="goal-options" role="group" aria-label="每日答题目标">
              ${GOAL_OPTIONS.map((goal) => `<button type="button" class="goal-option ${state.settings.dailyGoal === goal ? "is-active" : ""}" data-action="choose-goal" data-goal="${goal}"><strong>${goal}</strong><span>题 / 天</span></button>`).join("")}
            </div>
            <input type="hidden" name="dailyGoal" value="${state.settings.dailyGoal}">
          </section>

          <section class="panel settings-section">
            <div class="settings-head"><span class="settings-icon tone-violet">${icon("sparkles")}</span><div><h3>体验</h3><p>声音、彩带和夜间模式。</p></div></div>
            <div class="switch-list">
              <label class="switch-row"><div><strong>答题音效</strong><small>答对和答错时播放轻柔提示音</small></div><span class="switch"><input type="checkbox" name="sound" ${state.settings.sound ? "checked" : ""}><span></span></span></label>
              <label class="switch-row"><div><strong>庆祝彩带</strong><small>完成练习或解锁徽章时撒下彩带</small></div><span class="switch"><input type="checkbox" name="confetti" ${state.settings.confetti ? "checked" : ""}><span></span></span></label>
              <label class="switch-row"><div><strong>夜间模式</strong><small>深色背景，晚上练习更柔和</small></div><span class="switch"><input type="checkbox" name="night" ${state.profile.theme === "night" ? "checked" : ""}><span></span></span></label>
            </div>
          </section>

          <div class="settings-actions"><button type="submit" class="btn btn-primary btn-lg">${icon("check")}保存设置</button><a class="btn btn-ghost" href="#/home">取消</a></div>
        </form>

        <section class="panel data-panel">
          <div class="settings-head"><span class="settings-icon tone-teal">${icon("download")}</span><div><h3>学习数据</h3><p>当前共答题 ${state.stats.totalAnswered} 道，Lv.${level.level}，${state.stats.stars} 颗星星。</p></div></div>
          <div class="data-actions">
            <button type="button" class="btn btn-soft" data-action="export-data">${icon("download")}导出学习数据</button>
            <button type="button" class="btn btn-ghost" data-action="reset-data">${icon("trash")}恢复初始状态</button>
          </div>
          <p class="data-note">导出文件是 JSON 格式，可以自己留存。清除浏览器数据会同时清空学习记录。</p>
        </section>

        <section class="about-card">${planetSvg(74, "happy")}<div><strong>数学小星球 · v1.0</strong><p>纯本地运行的小学数学练习，题目由题库引擎即时生成。没有广告，也不需要注册。</p></div></section>
      </main>
      ${footer()}
      ${mobileNav("home")}
    </div>`;
  }

  /* ---------------------------------- 首页交互弹窗 ---------------------------------- */

  function openOnboarding() {
    onboardingGrade = state.profile.grade || 1;
    const name = state.profile.name && state.profile.name !== "小宇航员" ? state.profile.name : "";
    openModal({
      title: "欢迎来到数学小星球",
      eyebrow: "第一次见面",
      dismissible: false,
      body: `<div class="onboarding">
        <div class="onboarding-planet">${planetSvg(180, "cheer")}</div>
        <p class="onboarding-copy">我是星球向导小星。这里没有排名，只有一颗颗被你点亮的数字星星。先告诉我怎么称呼你吧。</p>
        <label class="field"><span>你的称呼</span><input id="onboard-name" type="text" maxlength="12" value="${escapeHtml(name)}" placeholder="小宇航员"></label>
        <div class="field"><span>现在读几年级？</span><div class="onboard-grades">${GRADES.map((grade) => `<button type="button" class="onboard-grade ${grade.id === onboardingGrade ? "is-active" : ""}" data-action="onboard-grade" data-grade="${grade.id}"><strong>${grade.id}</strong><span>${grade.name}</span></button>`).join("")}</div></div>
        <p class="onboarding-note">之后可以在设置里随时修改。</p>
      </div>`,
      actions: [{ label: "开始探索", action: "finish-onboarding", variant: "primary" }]
    });
  }

  function openTimedModal() {
    timedGrade = state.profile.grade;
    timedDuration = 5;
    openModal({
      title: "来一场限时挑战",
      eyebrow: "专注一小会儿",
      body: `<div class="timed-modal">
        <p class="modal-copy">在限定时间内尽可能多答对。时间到会自动交卷，不用紧张，先做有把握的题。</p>
        <label class="field"><span>选择年级</span><select id="timed-grade">${GRADES.map((grade) => `<option value="${grade.id}" ${grade.id === timedGrade ? "selected" : ""}>${grade.name} · ${grade.tag}</option>`).join("")}</select></label>
        <div class="field"><span>挑战时长</span><div class="duration-options">${TIMED_OPTIONS.map((duration) => `<button type="button" class="duration-option ${duration === timedDuration ? "is-active" : ""}" data-action="timed-duration" data-duration="${duration}"><strong>${duration}</strong><span>分钟</span></button>`).join("")}</div></div>
        <div class="timed-note">${icon("bulb")} 小建议：先做简单的题，遇到卡住的先跳过会更快。</div>
      </div>`,
      actions: [
        { label: "取消", action: "close-modal", variant: "ghost" },
        { label: "开始挑战", action: "start-timed", variant: "primary" }
      ]
    });
  }

  function openTipModal() {
    const tip = TIPS[Math.floor(Math.random() * TIPS.length)];
    openModal({
      title: "小星贴士",
      eyebrow: "换一条",
      body: `<div class="tip-modal">${planetSvg(112, "think")}<p>${escapeHtml(tip)}</p></div>`,
      actions: [{ label: "知道啦", action: "close-modal", variant: "primary" }]
    });
  }

  /* ---------------------------------- 路由与渲染 ---------------------------------- */

  function currentRoute() {
    return window.location.hash || "#/home";
  }

  function renderRoute() {
    clearTimer();
    applyTheme();
    const hash = currentRoute();

    if (hash === "#/practice") {
      if (!session || session.finished) {
        window.location.hash = "#/home";
        return;
      }
      renderPractice();
      return;
    }

    if (hash !== "#/practice" && session && !session.finished) {
      session = null;
    }

    let html;
    if (hash === "#/grades") {
      html = renderGrades();
    } else if (hash === "#/mistakes") {
      html = renderMistakes();
    } else if (hash === "#/growth") {
      html = renderGrowth();
    } else if (hash === "#/settings") {
      html = renderSettings();
    } else if (hash === "#/result") {
      if (!lastResult) {
        window.location.hash = "#/home";
        return;
      }
      html = renderResult();
    } else {
      html = renderHome();
    }
    app.innerHTML = html;
    const titles = {
      "#/grades": "题库 · 数学小星球",
      "#/mistakes": "错题本 · 数学小星球",
      "#/growth": "成长册 · 数学小星球",
      "#/settings": "设置 · 数学小星球",
      "#/result": "练习结果 · 数学小星球"
    };
    document.title = titles[hash] || "数学小星球 · 小学数学练习";
    if (pendingScroll) {
      const target = pendingScroll;
      pendingScroll = null;
      window.requestAnimationFrame(() => {
        const element = document.getElementById(target);
        if (element) element.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    } else {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
    if (hash === "#/home" && !state.profile.onboarded) {
      window.setTimeout(() => {
        if (!hasModal() && currentRoute() === "#/home") openOnboarding();
      }, 420);
    }
  }

  /* ---------------------------------- 事件处理 ---------------------------------- */

  function selectGrade(grade) {
    const id = Number(grade);
    if (!GRADES.some((item) => item.id === id)) return;
    state.profile.grade = id;
    growthGrade = id;
    saveState();
    pendingScroll = "topics";
    renderRoute();
  }

  function handleKeypad(key) {
    if (!session || session.feedback) return;
    let value = session.currentInput || "";
    if (key === "back") {
      value = value.slice(0, -1);
    } else if (key === "clear") {
      value = "";
    } else if (value.length < 24) {
      value += key;
    }
    session.currentInput = value;
    const input = document.getElementById("answer-input");
    if (input) {
      input.value = value;
      input.focus({ preventScroll: true });
    }
    updateSubmitState();
  }

  function updateSubmitState() {
    if (!session || session.feedback) return;
    const button = document.querySelector('[data-action="submit-answer"]');
    if (!button) return;
    const hasValue = session.selectedChoice || (document.getElementById("answer-input")?.value || session.currentInput || "").trim();
    button.disabled = !hasValue;
  }

  function handleAction(action, element) {
    switch (action) {
      case "modal-backdrop":
        if (eventTargetIsBackdrop(element)) closeModal();
        break;
      case "close-modal":
        closeModal();
        break;
      case "toggle-sound":
        state.settings.sound = !state.settings.sound;
        saveState();
        if (state.settings.sound) playSound("click");
        renderRoute();
        toast(state.settings.sound ? "音效已打开" : "音效已关闭", "success");
        break;
      case "quick-start":
        startPractice({ grade: state.profile.grade, topicId: "mixed", count: 10, mode: "practice" });
        break;
      case "timed-modal":
        openTimedModal();
        break;
      case "start-timed": {
        const select = document.getElementById("timed-grade");
        const grade = select ? Number(select.value) : timedGrade;
        closeModal();
        startPractice({ grade, topicId: "mixed", count: 30, mode: "timed", duration: timedDuration * 60 });
        break;
      }
      case "timed-duration":
        timedDuration = Number(element.dataset.duration) || 5;
        document.querySelectorAll(".duration-option").forEach((button) => button.classList.toggle("is-active", Number(button.dataset.duration) === timedDuration));
        break;
      case "select-grade":
        selectGrade(element.dataset.grade);
        break;
      case "growth-grade":
        growthGrade = Number(element.dataset.grade) || state.profile.grade;
        renderRoute();
        break;
      case "start-topic":
        startPractice({ grade: Number(element.dataset.grade) || state.profile.grade, topicId: element.dataset.topic || "mixed", count: 10, mode: "practice" });
        break;
      case "start-mistakes":
        startPractice({ mode: "mistake", grade: state.profile.grade, topicId: "mistakes", mistakeGrade: mistakeFilter });
        break;
      case "select-choice":
        if (!session || session.feedback) return;
        session.selectedChoice = element.dataset.choice || "";
        document.querySelectorAll(".choice-btn").forEach((button) => button.classList.toggle("is-selected", button.dataset.choice === session.selectedChoice));
        updateSubmitState();
        playSound("click");
        break;
      case "show-hint":
        if (!session || session.feedback) return;
        session.hintShown = true;
        renderPractice();
        break;
      case "submit-answer":
        submitCurrent();
        break;
      case "next-question":
        nextQuestion();
        break;
      case "exit-practice":
        openConfirm({
          title: "要离开这次练习吗？",
          message: "这一组还没做完，离开后本次进度不会保存。",
          confirmLabel: "离开",
          action: "confirm-exit-practice",
          danger: true
        });
        break;
      case "confirm-exit-practice":
        closeModal();
        clearTimer();
        session = null;
        go("#/home");
        break;
      case "retry-session":
        if (!lastResult) return;
        startPractice(lastResult.config);
        break;
      case "mistake-filter":
        mistakeFilter = element.dataset.filter;
        renderRoute();
        break;
      case "remove-mistake": {
        const id = element.dataset.id;
        state.stats.mistakes = state.stats.mistakes.filter((item) => item.id !== id);
        saveState();
        renderRoute();
        toast("已从错题本移除", "success");
        break;
      }
      case "clear-mistakes":
        openConfirm({ title: "清空错题本？", message: "清空后无法恢复，但不会影响答题记录。", confirmLabel: "清空", action: "confirm-clear-mistakes", danger: true });
        break;
      case "confirm-clear-mistakes":
        state.stats.mistakes = [];
        saveState();
        closeModal();
        renderRoute();
        toast("错题本已经清空", "success");
        break;
      case "onboard-grade":
        onboardingGrade = Number(element.dataset.grade) || 1;
        document.querySelectorAll(".onboard-grade").forEach((button) => button.classList.toggle("is-active", Number(button.dataset.grade) === onboardingGrade));
        break;
      case "finish-onboarding": {
        const input = document.getElementById("onboard-name");
        const name = input ? input.value.trim() : "";
        state.profile.name = name || "小宇航员";
        state.profile.grade = onboardingGrade;
        state.profile.onboarded = true;
        growthGrade = onboardingGrade;
        saveState();
        closeModal();
        playSound("start");
        burstConfetti(40);
        renderRoute();
        toast(`欢迎你，${state.profile.name}！`, "success");
        break;
      }
      case "choose-goal": {
        const goal = Number(element.dataset.goal) || 20;
        const hidden = document.querySelector('#settings-form input[name="dailyGoal"]');
        if (hidden) hidden.value = String(goal);
        document.querySelectorAll(".goal-option").forEach((button) => button.classList.toggle("is-active", Number(button.dataset.goal) === goal));
        break;
      }
      case "export-data": {
        const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `math-planet-backup-${todayKey()}.json`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
        toast("学习数据已导出", "success");
        break;
      }
      case "reset-data":
        openConfirm({
          title: "恢复初始状态？",
          message: "昵称、答题记录、错题本和徽章都会被清空。这个操作无法撤销。",
          confirmLabel: "全部清空",
          action: "confirm-reset",
          danger: true
        });
        break;
      case "confirm-reset":
        state = defaultState();
        growthGrade = 1;
        mistakeFilter = "all";
        lastResult = null;
        session = null;
        saveState();
        closeModal();
        renderRoute();
        toast("小星球已经恢复初始状态", "success");
        break;
      case "another-tip":
        openTipModal();
        break;
      default:
        break;
    }
  }

  document.addEventListener("click", (event) => {
    const keyButton = event.target.closest("[data-key]");
    if (keyButton && session && !session.feedback) {
      event.preventDefault();
      handleKeypad(keyButton.dataset.key);
      playSound("click");
      return;
    }
    const actionElement = event.target.closest("[data-action]");
    if (!actionElement) return;
    if (actionElement.dataset.action === "modal-backdrop" && event.target !== actionElement) return;
    event.preventDefault();
    handleAction(actionElement.dataset.action, actionElement);
  });

  document.addEventListener("input", (event) => {
    if (event.target.id === "answer-input" && session && !session.feedback) {
      session.currentInput = event.target.value;
      updateSubmitState();
    }
  });

  document.addEventListener("submit", (event) => {
    if (event.target.id !== "settings-form") return;
    event.preventDefault();
    const data = new FormData(event.target);
    const nickname = String(data.get("nickname") || "").trim();
    const grade = Number(data.get("grade")) || 1;
    const dailyGoal = Number(data.get("dailyGoal")) || 20;
    state.profile.name = nickname || "小宇航员";
    state.profile.grade = grade;
    state.profile.theme = data.get("night") ? "night" : "light";
    state.settings.sound = Boolean(data.get("sound"));
    state.settings.confetti = Boolean(data.get("confetti"));
    state.settings.dailyGoal = GOAL_OPTIONS.includes(dailyGoal) ? dailyGoal : 20;
    growthGrade = grade;
    saveState();
    applyTheme();
    toast("设置已保存", "success");
    renderRoute();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (hasModal()) {
        const dismissible = modalRoot.querySelector(".modal-backdrop[data-action]");
        if (dismissible) closeModal();
      }
      return;
    }
    if (hasModal()) return;
    if (event.key !== "Enter") return;
    if (!session || currentRoute() !== "#/practice") return;
    if (session.feedback) {
      event.preventDefault();
      nextQuestion();
    } else {
      event.preventDefault();
      submitCurrent();
    }
  });

  window.addEventListener("hashchange", () => {
    renderRoute();
  });

  window.addEventListener("beforeunload", (event) => {
    if (session && !session.finished) {
      event.preventDefault();
      event.returnValue = "";
    }
  });

  /* ---------------------------------- 启动 ---------------------------------- */

  refreshStreak();
  saveState();
  applyTheme();
  if (!window.location.hash) {
    window.history.replaceState(null, "", "#/home");
  }
  renderRoute();
})();