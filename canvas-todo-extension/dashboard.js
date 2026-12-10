const greetingEl = document.getElementById("greeting");
const subtitleEl = document.getElementById("subtitle");
const openCanvasLink = document.getElementById("openCanvasLink");
const rescanBtn = document.getElementById("rescanBtn");
const rescanText = document.getElementById("rescanText");
const scanGradesBtn = document.getElementById("scanGradesBtn");
const scanGradesText = document.getElementById("scanGradesText");
const copyAllBtn = document.getElementById("copyAllBtn");

const tasksView = document.getElementById("tasksView");
const calendarView = document.getElementById("calendarView");
const scheduleView = document.getElementById("scheduleView");
const gradesView = document.getElementById("gradesView");

const scanScheduleBtn = document.getElementById("scanScheduleBtn");
const scanScheduleText = document.getElementById("scanScheduleText");
const scheduleMeta = document.getElementById("scheduleMeta");
const scheduleBanner = document.getElementById("scheduleBanner");
const scheduleList = document.getElementById("scheduleList");

const toggleCustomTaskBtn = document.getElementById("toggleCustomTaskBtn");
const customTaskForm = document.getElementById("customTaskForm");
const ctTitle = document.getElementById("ctTitle");
const ctCourse = document.getElementById("ctCourse");
const ctCategory = document.getElementById("ctCategory");
const ctDue = document.getElementById("ctDue");
const saveCustomTaskBtn = document.getElementById("saveCustomTaskBtn");

const timerDisplay = document.getElementById("timerDisplay");
const timerStartBtn = document.getElementById("timerStartBtn");
const timerResetBtn = document.getElementById("timerResetBtn");
const quickNotesInput = document.getElementById("quickNotesInput");
const notesSavedStatus = document.getElementById("notesSavedStatus");

const calendarLayout = document.getElementById("calendarLayout");
const calDayPanel = document.getElementById("calDayPanel");
const calWeekdays = document.getElementById("calWeekdays");
const calMonthLabel = document.getElementById("calMonthLabel");
const calGrid = document.getElementById("calGrid");
const calPrevBtn = document.getElementById("calPrevBtn");
const calTodayBtn = document.getElementById("calTodayBtn");
const calNextBtn = document.getElementById("calNextBtn");
const calSelectedTitle = document.getElementById("calSelectedTitle");
const calSelectedCount = document.getElementById("calSelectedCount");
const calSelectedSub = document.getElementById("calSelectedSub");
const calDayList = document.getElementById("calDayList");

const kpiTotal = document.getElementById("kpiTotal");
const kpiDoneText = document.getElementById("kpiDoneText");
const kpiUrgent = document.getElementById("kpiUrgent");
const kpiOverdueText = document.getElementById("kpiOverdueText");
const kpiHW = document.getElementById("kpiHW");
const kpiCW = document.getElementById("kpiCW");

const courseStrip = document.getElementById("courseStrip");
const searchInput = document.getElementById("searchInput");
const showDoneToggle = document.getElementById("showDoneToggle");
const statusBanner = document.getElementById("statusBanner");
const taskContainer = document.getElementById("taskContainer");
const focusList = document.getElementById("focusList");
const focusCount = document.getElementById("focusCount");

const progressPct = document.getElementById("progressPct");
const progressFill = document.getElementById("progressFill");
const barHWCount = document.getElementById("barHWCount");
const barHW = document.getElementById("barHW");
const barCWCount = document.getElementById("barCWCount");
const barCW = document.getElementById("barCW");
const barQuizCount = document.getElementById("barQuizCount");
const barQuiz = document.getElementById("barQuiz");

const gradesMeta = document.getElementById("gradesMeta");
const gradesBanner = document.getElementById("gradesBanner");
const gradesGrid = document.getElementById("gradesGrid");
const customBlackbaudHost = document.getElementById("customBlackbaudHost");

const toast = document.getElementById("toast");

let canvasItems = [];
let customTasks = [];
let allItems = [];
let allGrades = null;
let previousGrades = {};
let allSchedule = null;
let checkedIds = new Set();

function syncAllItems() {
  allItems = [...canvasItems, ...customTasks];
}
let activeFilter = "all";
let activeCourse = "all";
let searchQuery = "";
let showChecked = false;
let calDate = new Date();
let calMode = "month";
let selectedDayKey = toDateKey(new Date());

function toDateKey(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function setGreeting() {
  const hr = new Date().getHours();
  const part = hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening";
  const dateStr = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric"
  });
  greetingEl.textContent = `${part} — Canvas Home`;
  subtitleEl.textContent = `${dateStr} • Ready to scan`;
}

function formatTimeAgo(iso) {
  if (!iso) return "just now";
  const diffMin = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

function getDueBucket(dueAt) {
  if (!dueAt) return "no_date";
  const now = new Date();
  const due = new Date(dueAt);
  if (due < now) return "overdue";

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfTomorrow = new Date(startOfToday.getTime() + 86400000);
  const startOfNextWeek = new Date(startOfToday.getTime() + 7 * 86400000);

  if (due < startOfTomorrow) return "today";
  if (due < startOfNextWeek) return "week";
  return "later";
}

function formatDueText(item) {
  if (!item.dueAt) return item.dueLabel || "No due date";
  const due = new Date(item.dueAt);
  const now = new Date();
  const diffMs = due.getTime() - now.getTime();
  const absHours = Math.round(Math.abs(diffMs) / 3600000);

  const dateStr = due.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const timeStr = due.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

  if (diffMs < 0) {
    const overdueStr = absHours < 24 ? `${absHours}h` : `${Math.round(absHours / 24)}d`;
    return `Overdue by ${overdueStr} (${dateStr})`;
  }
  if (absHours < 24) {
    return `Due in ${Math.max(1, absHours)}h (${timeStr})`;
  }
  return `Due ${dateStr} at ${timeStr}`;
}

async function saveCheckedIds() {
  await chrome.storage.local.set({ checkedIds: Array.from(checkedIds) });
}

function createTaskRowEl(item) {
  const isDone = checkedIds.has(item.id);
  const row = document.createElement("div");
  row.className = `task-row ${isDone ? "is-done" : ""}`;

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.className = "task-check";
  checkbox.checked = isDone;
  checkbox.addEventListener("change", async () => {
    if (checkbox.checked) {
      checkedIds.add(item.id);
      if (typeof window.launchConfetti === "function") {
        const rect = checkbox.getBoundingClientRect();
        window.launchConfetti(rect.left + rect.width / 2, rect.top + rect.height / 2);
      }
    } else {
      checkedIds.delete(item.id);
    }
    await saveCheckedIds();
    renderAll();
  });

  const content = document.createElement("div");
  content.className = "task-content";

  const badgeLabel = item.category === "classwork" ? "Classwork" : item.category === "quiz" ? "Test" : "HW";
  const badges = document.createElement("div");
  badges.className = "task-badges";
  badges.innerHTML = `<span class="badge badge-${item.category}">${badgeLabel}</span><span class="course-label"></span>`;
  badges.querySelector(".course-label").textContent = item.courseName;

  const link = document.createElement(item.url ? "a" : "span");
  link.className = "task-link";
  if (item.url) {
    link.href = item.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  }
  link.textContent = item.title;

  const bucket = getDueBucket(item.dueAt);
  const dueClass = bucket === "overdue" ? "due-overdue" : bucket === "today" ? "due-soon" : "";

  const meta = document.createElement("div");
  meta.className = "task-meta";
  const dueSpan = document.createElement("span");
  dueSpan.className = dueClass;
  dueSpan.textContent = formatDueText(item);
  meta.appendChild(dueSpan);

  if (item.points !== null && item.points !== undefined) {
    const pts = document.createElement("span");
    pts.textContent = `${item.points} pts`;
    meta.appendChild(pts);
  }

  content.appendChild(badges);
  content.appendChild(link);
  content.appendChild(meta);
  row.appendChild(checkbox);
  row.appendChild(content);

  if (item.isCustom) {
    const delBtn = document.createElement("button");
    delBtn.className = "task-del-btn";
    delBtn.title = "Delete custom task";
    delBtn.textContent = "✕";
    delBtn.addEventListener("click", async () => {
      customTasks = customTasks.filter((t) => t.id !== item.id);
      checkedIds.delete(item.id);
      await chrome.storage.local.set({ customTasks, checkedIds: Array.from(checkedIds) });
      syncAllItems();
      renderAll();
    });
    row.appendChild(delBtn);
  }
  return row;
}

function renderCourseStrip() {
  const pending = allItems.filter((i) => !checkedIds.has(i.id));
  const counts = new Map();
  for (const item of pending) {
    counts.set(item.courseName, (counts.get(item.courseName) || 0) + 1);
  }

  if (counts.size === 0) {
    courseStrip.classList.add("hidden");
    return;
  }

  courseStrip.classList.remove("hidden");
  courseStrip.innerHTML = "";

  const allBtn = document.createElement("button");
  allBtn.className = `course-chip ${activeCourse === "all" ? "active" : ""}`;
  allBtn.innerHTML = `<span>All Courses</span><span class="course-chip-count">${pending.length}</span>`;
  allBtn.addEventListener("click", () => {
    activeCourse = "all";
    renderAll();
  });
  courseStrip.appendChild(allBtn);

  for (const [course, count] of counts.entries()) {
    const btn = document.createElement("button");
    btn.className = `course-chip ${activeCourse === course ? "active" : ""}`;
    const nameSpan = document.createElement("span");
    nameSpan.textContent = course;
    const countSpan = document.createElement("span");
    countSpan.className = "course-chip-count";
    countSpan.textContent = count;
    btn.appendChild(nameSpan);
    btn.appendChild(countSpan);
    btn.addEventListener("click", () => {
      activeCourse = course;
      renderAll();
    });
    courseStrip.appendChild(btn);
  }
}

function renderStatsAndSidebar() {
  const totalCount = allItems.length;
  const doneCount = allItems.filter((i) => checkedIds.has(i.id)).length;
  const pending = allItems.filter((i) => !checkedIds.has(i.id));

  const overdueItems = pending.filter((i) => getDueBucket(i.dueAt) === "overdue");
  const todayItems = pending.filter((i) => getDueBucket(i.dueAt) === "today");
  const urgentItems = [...overdueItems, ...todayItems];

  const hwCount = pending.filter((i) => i.category === "hw").length;
  const cwCount = pending.filter((i) => i.category === "classwork").length;
  const quizCount = pending.filter((i) => i.category === "quiz").length;

  kpiTotal.textContent = pending.length;
  kpiDoneText.textContent = `${doneCount} checked off`;
  kpiUrgent.textContent = urgentItems.length;
  kpiOverdueText.textContent = `${overdueItems.length} overdue`;
  kpiHW.textContent = hwCount;
  kpiCW.textContent = cwCount;

  const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
  progressPct.textContent = `${pct}%`;
  progressFill.style.width = `${pct}%`;

  const pendingTotal = Math.max(1, pending.length);
  barHWCount.textContent = hwCount;
  barHW.style.width = `${Math.round((hwCount / pendingTotal) * 100)}%`;
  barCWCount.textContent = cwCount;
  barCW.style.width = `${Math.round((cwCount / pendingTotal) * 100)}%`;
  barQuizCount.textContent = quizCount;
  barQuiz.style.width = `${Math.round((quizCount / pendingTotal) * 100)}%`;

  focusCount.textContent = urgentItems.length;
  focusList.innerHTML = "";
  if (urgentItems.length === 0) {
    focusList.innerHTML = `<p class="sidebar-desc">Nothing overdue or due today.</p>`;
  } else {
    for (const item of urgentItems.slice(0, 5)) {
      const a = document.createElement("a");
      a.className = "focus-item";
      a.href = item.url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.innerHTML = `<div class="focus-item-title"></div><div class="focus-item-sub"></div>`;
      a.querySelector(".focus-item-title").textContent = item.title;
      a.querySelector(".focus-item-sub").textContent = `${item.courseName} • ${formatDueText(item)}`;
      focusList.appendChild(a);
    }
  }
}

function renderTasks() {
  const filtered = allItems.filter((item) => {
    if (!showChecked && checkedIds.has(item.id)) return false;
    if (activeFilter !== "all" && item.category !== activeFilter) return false;
    if (activeCourse !== "all" && item.courseName !== activeCourse) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      if (!`${item.title} ${item.courseName}`.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  taskContainer.innerHTML = "";

  if (allItems.length === 0) {
    taskContainer.innerHTML = `
      <div class="empty-box">
        <h3>No Canvas tasks loaded yet</h3>
        <p>Keep your Canvas tab open in Chrome and click <strong>Scan Canvas</strong> above.</p>
      </div>`;
    return;
  }

  if (filtered.length === 0) {
    taskContainer.innerHTML = `
      <div class="empty-box">
        <h3>No matching tasks</h3>
        <p>Try clearing your search or switching tabs.</p>
      </div>`;
    return;
  }

  const groups = [
    { key: "overdue", label: "Overdue" },
    { key: "today", label: "Due Today" },
    { key: "week", label: "This Week" },
    { key: "later", label: "Upcoming" },
    { key: "no_date", label: "No Due Date" }
  ];

  for (const group of groups) {
    const groupItems = filtered.filter((i) => getDueBucket(i.dueAt) === group.key);
    if (groupItems.length === 0) continue;

    const header = document.createElement("div");
    header.className = `group-title ${group.key === "overdue" ? "overdue" : ""}`;
    header.innerHTML = `<span>${group.label}</span><span>${groupItems.length}</span>`;
    taskContainer.appendChild(header);

    for (const item of groupItems) {
      taskContainer.appendChild(createTaskRowEl(item));
    }
  }
}

function renderCalendar() {
  if (!calGrid) return;
  const year = calDate.getFullYear();
  const month = calDate.getMonth();
  const todayKey = toDateKey(new Date());

  const byDate = new Map();
  for (const item of allItems) {
    if (!item.dueAt) continue;
    const key = toDateKey(new Date(item.dueAt));
    if (!byDate.has(key)) byDate.set(key, []);
    byDate.get(key).push(item);
  }

  calGrid.classList.toggle("is-week", calMode === "week");
  calGrid.classList.toggle("is-day", calMode === "day");
  calWeekdays.classList.toggle("hidden", calMode === "day");
  calDayPanel.classList.toggle("hidden", calMode !== "month");
  calendarLayout.classList.toggle("is-full", calMode !== "month");

  calGrid.innerHTML = "";

  if (calMode === "day") {
    const dayKey = toDateKey(calDate);
    selectedDayKey = dayKey;
    calMonthLabel.textContent = calDate.toLocaleDateString(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric"
    });
    const dayItems = byDate.get(dayKey) || [];
    if (dayItems.length === 0) {
      calGrid.innerHTML = `<div class="empty-box"><h3>Nothing due on this day</h3><p>Use Prev / Next or switch to Week or Month view.</p></div>`;
    } else {
      for (const item of dayItems) {
        calGrid.appendChild(createTaskRowEl(item));
      }
    }
    return;
  }

  if (calMode === "week") {
    const startOfWeek = new Date(calDate.getFullYear(), calDate.getMonth(), calDate.getDate() - calDate.getDay());
    const endOfWeek = new Date(startOfWeek.getFullYear(), startOfWeek.getMonth(), startOfWeek.getDate() + 6);
    const startStr = startOfWeek.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    const endStr = endOfWeek.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
    calMonthLabel.textContent = `${startStr} – ${endStr}`;

    for (let i = 0; i < 7; i++) {
      const d = new Date(startOfWeek.getFullYear(), startOfWeek.getMonth(), startOfWeek.getDate() + i);
      const key = toDateKey(d);
      const dayItems = byDate.get(key) || [];

      const cell = document.createElement("div");
      cell.className = "cal-cell";
      if (key === todayKey) cell.classList.add("is-today");

      const numRow = document.createElement("div");
      numRow.className = "cal-day-num";
      numRow.innerHTML = `<span>${d.toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>${key === todayKey ? '<span class="cal-today-dot"></span>' : ""}`;
      cell.appendChild(numRow);

      for (const item of dayItems) {
        const a = document.createElement("a");
        const isDone = checkedIds.has(item.id);
        a.className = `cal-week-card cal-pill-${item.category} ${isDone ? "is-done" : ""}`;
        a.href = item.url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.innerHTML = `<div></div><div class="cal-week-card-sub"></div>`;
        a.firstElementChild.textContent = item.title;
        a.lastElementChild.textContent = item.courseName;
        cell.appendChild(a);
      }
      calGrid.appendChild(cell);
    }
    return;
  }

  // Month view
  calMonthLabel.textContent = calDate.toLocaleDateString(undefined, {
    month: "long",
    year: "numeric"
  });
  const firstDay = new Date(year, month, 1);
  const startOffset = firstDay.getDay();
  const gridStart = new Date(year, month, 1 - startOffset);

  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    const key = toDateKey(d);
    const dayItems = byDate.get(key) || [];

    const cell = document.createElement("div");
    cell.className = "cal-cell";
    if (d.getMonth() !== month) cell.classList.add("is-outside");
    if (key === todayKey) cell.classList.add("is-today");
    if (key === selectedDayKey) cell.classList.add("is-selected");

    const numRow = document.createElement("div");
    numRow.className = "cal-day-num";
    numRow.innerHTML = `<span>${d.getDate()}</span>${key === todayKey ? '<span class="cal-today-dot"></span>' : ""}`;
    cell.appendChild(numRow);

    for (const item of dayItems.slice(0, 2)) {
      const pill = document.createElement("div");
      const isDone = checkedIds.has(item.id);
      pill.className = `cal-pill cal-pill-${item.category} ${isDone ? "is-done" : ""}`;
      pill.textContent = item.title;
      pill.title = `${item.courseName}: ${item.title}`;
      cell.appendChild(pill);
    }

    if (dayItems.length > 2) {
      const more = document.createElement("div");
      more.className = "cal-more";
      more.textContent = `+${dayItems.length - 2} more`;
      cell.appendChild(more);
    }

    cell.addEventListener("click", () => {
      selectedDayKey = key;
      renderCalendar();
    });
    calGrid.appendChild(cell);
  }

  renderSelectedDay(byDate.get(selectedDayKey) || []);
}

function renderSelectedDay(items) {
  if (!calDayList) return;
  const [y, m, d] = selectedDayKey.split("-").map(Number);
  const dateObj = new Date(y, m - 1, d);
  calSelectedTitle.textContent = dateObj.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric"
  });
  calSelectedCount.textContent = items.length;
  calSelectedSub.textContent = items.length === 1 ? "1 assignment due" : `${items.length} assignments due`;
  calDayList.innerHTML = "";

  if (items.length === 0) {
    calDayList.innerHTML = `<div class="empty-box" style="padding: 24px 10px;"><p>Nothing due on this day.</p></div>`;
    return;
  }

  for (const item of items) {
    calDayList.appendChild(createTaskRowEl(item));
  }
}

function renderGrades() {
  gradesGrid.innerHTML = "";
  const gradedCourses = (allGrades?.courses || []).filter((c) => {
    const g = String(c.grade || "").trim();
    return g && g !== "--" && g.toLowerCase() !== "n/a" && g.toLowerCase() !== "no grade yet" && g.includes("%");
  });

  if (!allGrades || gradedCourses.length === 0) {
    gradesGrid.innerHTML = `
      <div class="empty-box" style="grid-column: 1 / -1;">
        <h3>No Blackbaud grades scanned yet</h3>
        <p>Open your <strong>My Pinecrest / Blackbaud</strong> tab (e.g. Progress page) and click <strong>Scan Blackbaud Grades</strong> above.</p>
      </div>`;
    return;
  }

  gradesMeta.textContent = `Synced from ${allGrades.site} (${formatTimeAgo(allGrades.scannedAt)}) • ${gradedCourses.length} graded classes`;

  for (const c of gradedCourses) {
    const card = document.createElement("div");
    card.className = "grade-card";
    card.style.cursor = "pointer";

    const num = parseFloat(String(c.grade).replace("%", ""));
    let gradeClass = "grade-neutral";
    if (!Number.isNaN(num)) {
      if (num >= 90) gradeClass = "grade-a";
      else if (num >= 80) gradeClass = "grade-b";
      else if (num >= 70) gradeClass = "grade-c";
      else gradeClass = "grade-low";
    }

    const prevNum = previousGrades?.[c.course];
    let deltaHtml = "";
    if (typeof prevNum === "number" && !Number.isNaN(num)) {
      const diff = +(num - prevNum).toFixed(1);
      if (diff > 0) deltaHtml = `<span class="grade-delta up">+${diff}%</span>`;
      else if (diff < 0) deltaHtml = `<span class="grade-delta down">${diff}%</span>`;
    }
    const missingCount = (c.categories || []).reduce(
      (acc, cat) => acc + (cat.assignments || []).filter((a) => /missing|late|incomplete/i.test(`${a.title} ${a.status || ""}`)).length,
      0
    );

    card.innerHTML = `
      <div class="grade-card-top">
        <span class="grade-course"></span>
        <span style="display:flex;align-items:center;"><span class="grade-pill ${gradeClass}"></span>${deltaHtml}</span>
      </div>
      <div class="grade-teacher"></div>
    `;
    card.querySelector(".grade-course").textContent = c.course;
    card.querySelector(".grade-pill").textContent = c.grade || c.letter || "N/A";
    card.querySelector(".grade-teacher").textContent = `${c.teacher || "My Pinecrest"}${missingCount > 0 ? ` • ${missingCount} missing/late` : " • Click for graded assignments"}`;
    card.addEventListener("click", () => openGradeDetailModal(c, gradeClass));
    gradesGrid.appendChild(card);
  }
}

async function openGradeDetailModal(courseObj, gradeClass) {
  const modal = document.getElementById("gradeDetailModal");
  const titleEl = document.getElementById("gdCourseTitle");
  const subEl = document.getElementById("gdCourseSub");
  const pillEl = document.getElementById("gdOverallPill");
  const bodyEl = document.getElementById("gdBody");
  const closeBtn = document.getElementById("closeGradeModal");

  titleEl.textContent = courseObj.course;
  subEl.textContent = courseObj.teacher || "My Pinecrest";
  pillEl.className = `grade-pill ${gradeClass}`;
  pillEl.textContent = courseObj.grade || "--";
  modal.classList.remove("hidden");

  const closeModal = () => modal.classList.add("hidden");
  closeBtn.onclick = closeModal;
  modal.onclick = (e) => { if (e.target === modal) closeModal(); };

  const whatIfBox = document.getElementById("whatIfBox");
  let whatIfAdditions = [];

  function renderWhatIf(categories) {
    if (!whatIfBox) return;
    const validCats = (categories || []).filter((c) => c.possible > 0 || (c.assignments && c.assignments.length > 0));
    if (validCats.length === 0) {
      whatIfBox.classList.add("hidden");
      return;
    }
    whatIfBox.classList.remove("hidden");
    const optionsHtml = validCats.map((c, idx) => `<option value="${idx}">${c.name}</option>`).join("");
    whatIfBox.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <strong style="font-size:13px;">What-If Grade Calculator</strong>
        <span id="whatIfResult" style="font-size:13px;font-weight:700;color:var(--primary);"></span>
      </div>
      <div class="whatif-row">
        <select id="wiCatSelect">${optionsHtml}</select>
        <input type="number" id="wiEarned" placeholder="Earned" step="0.5" />
        <span>/</span>
        <input type="number" id="wiPossible" placeholder="Out of" step="0.5" />
        <button id="wiAddBtn" class="btn btn-primary btn-xs">Test Score</button>
        <button id="wiResetBtn" class="btn btn-ghost btn-xs">Reset</button>
      </div>
    `;

    const updateCalc = () => {
      let weightedSum = 0;
      let totalWeight = 0;
      let rawEarned = 0;
      let rawPossible = 0;

      validCats.forEach((cat, idx) => {
        const extra = whatIfAdditions.filter((w) => w.catIdx === idx);
        const e = (cat.earned || 0) + extra.reduce((s, x) => s + x.earned, 0);
        const p = (cat.possible || 0) + extra.reduce((s, x) => s + x.possible, 0);
        rawEarned += e;
        rawPossible += p;
        if (p > 0) {
          const w = typeof cat.weight === "number" && cat.weight > 0 ? cat.weight : 1;
          weightedSum += (e / p) * 100 * w;
          totalWeight += w;
        }
      });

      const finalPct = totalWeight > 0 ? weightedSum / totalWeight : (rawPossible > 0 ? (rawEarned / rawPossible) * 100 : null);
      const resEl = document.getElementById("whatIfResult");
      if (resEl && finalPct !== null) {
        resEl.textContent = whatIfAdditions.length > 0 ? `Projected: ${finalPct.toFixed(1)}%` : `Current: ${finalPct.toFixed(1)}%`;
      }
    };

    updateCalc();
    document.getElementById("wiAddBtn")?.addEventListener("click", () => {
      const catIdx = Number(document.getElementById("wiCatSelect").value);
      const earned = parseFloat(document.getElementById("wiEarned").value);
      const possible = parseFloat(document.getElementById("wiPossible").value);
      if (Number.isNaN(earned) || Number.isNaN(possible) || possible <= 0) return;
      whatIfAdditions.push({ catIdx, earned, possible });
      updateCalc();
      renderCategories(categories, null, true);
    });
    document.getElementById("wiResetBtn")?.addEventListener("click", () => {
      whatIfAdditions = [];
      updateCalc();
      renderCategories(categories, null, true);
    });
  }

  function renderCategories(categories, debugInfo, skipWhatIfInit) {
    if (!skipWhatIfInit) renderWhatIf(categories);
    bodyEl.innerHTML = "";
    let totalAssigns = 0;
    for (const cat of categories) {
      totalAssigns += (cat.assignments || []).length;
      const catEl = document.createElement("div");
      catEl.className = "gd-category";

      const ptsText =
        cat.earned !== null && cat.possible !== null
          ? `${cat.earned} / ${cat.possible} pts`
          : "";

      const header = document.createElement("div");
      header.className = "gd-cat-header";
      header.innerHTML = `<span class="gd-cat-name"></span><span class="gd-cat-meta"></span>`;
      header.querySelector(".gd-cat-name").textContent = `${cat.name} ${cat.pct ? `(${cat.pct})` : ""}`;
      header.querySelector(".gd-cat-meta").textContent = `${cat.assignments.length} graded${ptsText ? ` • ${ptsText}` : ""}`;
      catEl.appendChild(header);

      if (cat.assignments.length === 0) {
        const emptyP = document.createElement("p");
        emptyP.className = "sidebar-desc";
        emptyP.style.marginBottom = "0";
        emptyP.textContent = "Category summary loaded (no individual assignment rows returned).";
        catEl.appendChild(emptyP);
      } else {
        const list = document.createElement("div");
        list.className = "gd-assign-list";
        for (const a of cat.assignments) {
          const row = document.createElement("div");
          row.className = "gd-assign-row";
          const scoreStr =
            a.earned !== null && a.possible !== null
              ? `${a.earned}/${a.possible}${a.pct ? ` (${a.pct})` : ""}`
              : a.pct || "--";

          row.innerHTML = `<div><div class="gd-assign-title"></div><div class="gd-assign-date"></div></div><div class="gd-assign-score"></div>`;
          row.querySelector(".gd-assign-title").textContent = a.title;
          row.querySelector(".gd-assign-date").textContent = a.date || "";
          row.querySelector(".gd-assign-score").textContent = scoreStr;
          list.appendChild(row);
        }
        catEl.appendChild(list);
      }

      bodyEl.appendChild(catEl);
    }
    if (totalAssigns === 0 && debugInfo) {
      const dbg = document.createElement("div");
      dbg.className = "sidebar-desc";
      dbg.style.marginTop = "10px";
      dbg.style.fontSize = "11px";
      dbg.style.opacity = "0.75";
      dbg.textContent = `Debug: ${debugInfo}`;
      bodyEl.appendChild(dbg);
    }
  }

  if (Array.isArray(courseObj.categories) && courseObj.categories.length > 0) {
    renderCategories(courseObj.categories, courseObj.debugInfo);
    return;
  }

  bodyEl.innerHTML = `<div class="empty-box" style="padding: 24px;"><p>Loading graded assignments by category from Blackbaud...</p></div>`;

  try {
    const customHost = customBlackbaudHost.value.trim();
    const allTabs = await chrome.tabs.query({});
    const bbTabs = allTabs.filter((t) => {
      const u = (t.url || "").toLowerCase();
      if (u.includes("instructure.com")) return false;
      if (customHost && u.includes(customHost.toLowerCase())) return true;
      return u.includes("myschoolapp.com") || u.includes("blackbaud");
    });

    const targetTab =
      bbTabs.find((t) => (t.url || "").toLowerCase().includes("progress")) ||
      bbTabs[0];

    if (!targetTab || !targetTab.id) {
      throw new Error("Open your My Pinecrest Progress tab in Chrome to load individual graded assignments.");
    }

    const [homeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    await chrome.tabs.update(targetTab.id, { active: true });

    await chrome.scripting.executeScript({
      target: { tabId: targetTab.id },
      files: ["blackbaudDetailScanner.js"]
    });

    const results = await chrome.scripting.executeScript({
      target: { tabId: targetTab.id },
      func: (name) => window.__scanBlackbaudCourseDetail(name),
      args: [courseObj.course]
    });

    if (homeTab?.id) {
      await chrome.tabs.update(homeTab.id, { active: true });
    }

    const res = results?.[0]?.result;
    if (!res || !res.ok) {
      throw new Error(res?.error || "Could not load grade details for this course.");
    }

    renderCategories(res.categories, res.debugInfo);
  } catch (err) {
    bodyEl.innerHTML = `<div class="status-banner">${err.message || "Failed to load details."}</div>`;
  }
}

function renderSchedule() {
  if (!scheduleList) return;
  scheduleList.innerHTML = "";
  const items = allSchedule?.items || [];
  if (!allSchedule || items.length === 0) {
    scheduleList.innerHTML = `
      <div class="empty-box">
        <h3>No schedule scanned yet</h3>
        <p>Keep your <strong>My Pinecrest</strong> tab open and click <strong>Scan Schedule</strong> above.</p>
      </div>`;
    return;
  }

  scheduleMeta.textContent = `${allSchedule.dateLabel || "Today"} • Synced from ${allSchedule.site} (${formatTimeAgo(allSchedule.scannedAt)}) • ${items.length} classes`;

  function parseMinutes(tStr) {
    const m = String(tStr || "").match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
    if (!m) return null;
    let h = parseInt(m[1], 10);
    const min = parseInt(m[2], 10);
    const ampm = (m[3] || "").toUpperCase();
    if (ampm === "PM" && h < 12) h += 12;
    if (ampm === "AM" && h === 12) h = 0;
    return h * 60 + min;
  }

  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();

  for (const item of items) {
    const row = document.createElement("div");
    const sMin = parseMinutes(item.start);
    const eMin = parseMinutes(item.end);
    const isNow = sMin !== null && eMin !== null && nowMin >= sMin && nowMin <= eMin;
    row.className = `schedule-row ${isNow ? "is-now" : ""}`;

    const metaParts = [item.block, item.teacher, item.room ? `Room ${item.room}` : ""].filter(Boolean).join(" • ");
    row.innerHTML = `
      <div class="schedule-time"></div>
      <div style="flex:1;">
        <div class="schedule-course"></div>
        <div class="schedule-meta"></div>
      </div>
      ${isNow ? '<span class="badge badge-classwork">Now</span>' : ""}
    `;
    row.querySelector(".schedule-time").textContent = item.time || item.block || "Today";
    row.querySelector(".schedule-course").textContent = item.course;
    row.querySelector(".schedule-meta").textContent = metaParts || "My Pinecrest";
    scheduleList.appendChild(row);
  }
}

function renderAll() {
  renderCourseStrip();
  renderStatsAndSidebar();
  renderTasks();
  renderCalendar();
  renderSchedule();
  renderGrades();
}

async function scanOpenCanvasTab(silent = false) {
  rescanBtn.disabled = true;
  rescanText.textContent = "Scanning...";
  if (!silent) statusBanner.classList.add("hidden");

  try {
    const tabs = await chrome.tabs.query({ url: "*://*.instructure.com/*" });
    const targetTab = tabs.find((t) => t.active) || tabs[0];

    if (!targetTab || !targetTab.id) {
      throw new Error("No open Canvas tab found. Open your Canvas Dashboard in a tab, then click Scan Canvas.");
    }

    const results = await chrome.scripting.executeScript({
      target: { tabId: targetTab.id },
      files: ["scanner.js"]
    });

    const res = results?.[0]?.result;
    if (!res || !res.ok) {
      throw new Error(res?.error || "Could not scan Canvas. Make sure you are logged in.");
    }

    canvasItems = res.items;
    syncAllItems();
    await chrome.storage.local.set({ lastScan: res });
    updateHeaderFromScan(res);
    renderAll();
  } catch (err) {
    if (!silent) {
      statusBanner.textContent = err.message || "Scan failed.";
      statusBanner.classList.remove("hidden");
    }
  } finally {
    rescanBtn.disabled = false;
    rescanText.textContent = "Scan Canvas";
  }
}

async function findBlackbaudTab() {
  const customHost = customBlackbaudHost.value.trim();
  if (customHost) { await chrome.storage.local.set({ customBlackbaudHost: customHost }); }
  const allTabs = await chrome.tabs.query({});
  const bbTabs = allTabs.filter((t) => {
    const u = (t.url || "").toLowerCase();
    if (u.includes("instructure.com")) return false;
    if (customHost && u.includes(customHost.toLowerCase())) return true;
    return u.includes("myschoolapp.com") || u.includes("blackbaud");
  });
  return bbTabs.find((t) => (t.url || "").toLowerCase().includes("progress") || (t.url || "").toLowerCase().includes("studentmyday")) || bbTabs[0];
}

async function scanOpenBlackbaudTab() {
  scanGradesBtn.disabled = true;
  scanGradesText.textContent = "Scanning...";
  gradesBanner.classList.add("hidden");

  try {
    const targetTab = await findBlackbaudTab();
    if (!targetTab || !targetTab.id) {
      throw new Error("No open My Pinecrest / Blackbaud tab found. Open it in a tab first.");
    }

    const [homeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    await chrome.tabs.update(targetTab.id, { active: true });

    const results = await chrome.scripting.executeScript({
      target: { tabId: targetTab.id },
      files: ["blackbaudScanner.js"]
    });

    if (homeTab?.id) {
      await chrome.tabs.update(homeTab.id, { active: true });
    }

    const res = results?.[0]?.result;
    if (!res || !res.ok) {
      throw new Error(res?.error || "Could not read grades from that Blackbaud tab.");
    }

    if (allGrades?.courses) {
      const prevMap = {};
      for (const c of allGrades.courses) {
        const n = parseFloat(String(c.grade || "").replace("%", ""));
        if (!Number.isNaN(n)) prevMap[c.course] = n;
      }
      previousGrades = prevMap;
      await chrome.storage.local.set({ previousGrades });
    }

    allGrades = res;
    await chrome.storage.local.set({ lastGrades: res });
    renderGrades();
    switchView("grades");
    showToast(`Synced ${res.courses.length} classes!`);
  } catch (err) {
    gradesBanner.textContent = err.message || "Could not scan Blackbaud grades.";
    gradesBanner.classList.remove("hidden");
    switchView("grades");
  } finally {
    scanGradesBtn.disabled = false;
    scanGradesText.textContent = "Scan Blackbaud Grades";
  }
}

async function scanOpenBlackbaudSchedule() {
  if (!scanScheduleBtn) return;
  scanScheduleBtn.disabled = true;
  scanScheduleText.textContent = "Scanning...";
  scheduleBanner.classList.add("hidden");

  try {
    const targetTab = await findBlackbaudTab();
    if (!targetTab || !targetTab.id) {
      throw new Error("No open My Pinecrest / Blackbaud tab found. Open it in a tab first.");
    }

    const [homeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    await chrome.tabs.update(targetTab.id, { active: true });

    const results = await chrome.scripting.executeScript({
      target: { tabId: targetTab.id },
      files: ["blackbaudScheduleScanner.js"]
    });

    if (homeTab?.id) {
      await chrome.tabs.update(homeTab.id, { active: true });
    }

    const res = results?.[0]?.result;
    if (!res || !res.ok) {
      throw new Error(res?.error || "Could not read schedule from My Pinecrest.");
    }

    allSchedule = res;
    await chrome.storage.local.set({ lastSchedule: res });
    renderSchedule();
    showToast(`Synced ${res.items.length} schedule blocks!`);
  } catch (err) {
    scheduleBanner.textContent = err.message || "Could not scan schedule.";
    scheduleBanner.classList.remove("hidden");
  } finally {
    scanScheduleBtn.disabled = false;
    scanScheduleText.textContent = "Scan Schedule";
  }
}

function switchView(viewName) {
  document.querySelectorAll(".view-tab").forEach((b) => {
    b.classList.toggle("active", b.dataset.view === viewName);
  });
  tasksView.classList.toggle("hidden", viewName !== "tasks");
  calendarView.classList.toggle("hidden", viewName !== "calendar");
  if (scheduleView) scheduleView.classList.toggle("hidden", viewName !== "schedule");
  gradesView.classList.toggle("hidden", viewName !== "grades");
}

function updateHeaderFromScan(scan) {
  const dateStr = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric"
  });
  subtitleEl.textContent = `${dateStr} • Synced from ${scan.site} (${formatTimeAgo(scan.scannedAt)})`;
  if (scan.origin) {
    openCanvasLink.href = scan.origin;
    openCanvasLink.classList.remove("hidden");
  }
}

// Focus Timer logic
let timerTotalSec = 25 * 60;
let timerLeftSec = 25 * 60;
let timerInterval = null;

function updateTimerDisplay() {
  if (!timerDisplay) return;
  const m = String(Math.floor(timerLeftSec / 60)).padStart(2, "0");
  const s = String(timerLeftSec % 60).padStart(2, "0");
  timerDisplay.textContent = `${m}:${s}`;
}

async function init() {
  setGreeting();
  const data = await chrome.storage.local.get([
    "lastScan",
    "checkedIds",
    "lastGrades",
    "previousGrades",
    "lastSchedule",
    "customTasks",
    "quickNotes",
    "customBlackbaudHost"
  ]);
  if (Array.isArray(data.checkedIds)) checkedIds = new Set(data.checkedIds);
  if (Array.isArray(data.customTasks)) customTasks = data.customTasks;
  if (data.customBlackbaudHost) customBlackbaudHost.value = data.customBlackbaudHost;
  if (data.lastGrades) allGrades = data.lastGrades;
  if (data.previousGrades) previousGrades = data.previousGrades;
  if (data.lastSchedule) allSchedule = data.lastSchedule;
  if (quickNotesInput && typeof data.quickNotes === "string") quickNotesInput.value = data.quickNotes;

  if (data.lastScan && Array.isArray(data.lastScan.items)) {
    canvasItems = data.lastScan.items;
    syncAllItems();
    updateHeaderFromScan(data.lastScan);
    renderAll();
    const ageMs = Date.now() - new Date(data.lastScan.scannedAt || 0).getTime();
    if (ageMs > 15 * 60 * 1000) scanOpenCanvasTab(true);
  } else {
    syncAllItems();
    renderAll();
    scanOpenCanvasTab(true);
  }
}

function showToast(msg) {
  toast.textContent = msg;
  toast.classList.remove("hidden");
  setTimeout(() => toast.classList.add("hidden"), 2000);
}

rescanBtn.addEventListener("click", () => scanOpenCanvasTab(false));
scanGradesBtn.addEventListener("click", scanOpenBlackbaudTab);
scanScheduleBtn?.addEventListener("click", scanOpenBlackbaudSchedule);

toggleCustomTaskBtn?.addEventListener("click", () => {
  customTaskForm?.classList.toggle("hidden");
  if (!customTaskForm?.classList.contains("hidden")) ctTitle?.focus();
});

saveCustomTaskBtn?.addEventListener("click", async () => {
  const title = ctTitle?.value.trim();
  if (!title) return;
  const dueVal = ctDue?.value;
  const dueAt = dueVal ? new Date(`${dueVal}T23:59:00`).toISOString() : null;
  customTasks.unshift({
    id: `custom_${Date.now()}`,
    title,
    courseName: ctCourse?.value.trim() || "Personal",
    category: ctCategory?.value || "hw",
    dueAt,
    dueLabel: dueVal ? "" : "Personal task",
    points: null,
    url: "",
    isCustom: true
  });
  await chrome.storage.local.set({ customTasks });
  if (ctTitle) ctTitle.value = "";
  if (ctCourse) ctCourse.value = "";
  if (ctDue) ctDue.value = "";
  customTaskForm?.classList.add("hidden");
  syncAllItems();
  renderAll();
  showToast("Custom task added!");
});

quickNotesInput?.addEventListener("input", () => {
  if (notesSavedStatus) notesSavedStatus.textContent = "Saving...";
  chrome.storage.local.set({ quickNotes: quickNotesInput.value }).then(() => {
    if (notesSavedStatus) notesSavedStatus.textContent = "Saved";
  });
});

document.querySelectorAll(".timer-preset").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (timerInterval) { clearInterval(timerInterval); timerInterval = null; if (timerStartBtn) timerStartBtn.textContent = "Start"; }
    document.querySelectorAll(".timer-preset").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    timerTotalSec = Number(btn.dataset.mins) * 60;
    timerLeftSec = timerTotalSec;
    updateTimerDisplay();
  });
});

timerStartBtn?.addEventListener("click", () => {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
    timerStartBtn.textContent = "Start";
    return;
  }
  timerStartBtn.textContent = "Pause";
  timerInterval = setInterval(() => {
    timerLeftSec = Math.max(0, timerLeftSec - 1);
    updateTimerDisplay();
    if (timerLeftSec === 0) {
      clearInterval(timerInterval);
      timerInterval = null;
      timerStartBtn.textContent = "Start";
      if (typeof window.launchConfetti === "function") window.launchConfetti(window.innerWidth / 2, window.innerHeight / 3);
      showToast("Focus session complete!");
    }
  }, 1000);
});

timerResetBtn?.addEventListener("click", () => {
  if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
  timerLeftSec = timerTotalSec;
  if (timerStartBtn) timerStartBtn.textContent = "Start";
  updateTimerDisplay();
});

document.querySelectorAll(".cal-mode-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".cal-mode-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    calMode = btn.dataset.calMode;
    renderCalendar();
  });
});

calPrevBtn?.addEventListener("click", () => {
  if (calMode === "day") {
    calDate = new Date(calDate.getFullYear(), calDate.getMonth(), calDate.getDate() - 1);
  } else if (calMode === "week") {
    calDate = new Date(calDate.getFullYear(), calDate.getMonth(), calDate.getDate() - 7);
  } else {
    calDate = new Date(calDate.getFullYear(), calDate.getMonth() - 1, 1);
  }
  renderCalendar();
});

calNextBtn?.addEventListener("click", () => {
  if (calMode === "day") {
    calDate = new Date(calDate.getFullYear(), calDate.getMonth(), calDate.getDate() + 1);
  } else if (calMode === "week") {
    calDate = new Date(calDate.getFullYear(), calDate.getMonth(), calDate.getDate() + 7);
  } else {
    calDate = new Date(calDate.getFullYear(), calDate.getMonth() + 1, 1);
  }
  renderCalendar();
});

calTodayBtn?.addEventListener("click", () => {
  calDate = new Date();
  selectedDayKey = toDateKey(calDate);
  renderCalendar();
});

document.querySelectorAll(".view-tab").forEach((btn) => {
  btn.addEventListener("click", () => switchView(btn.dataset.view));
});

document.querySelectorAll(".pill").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".pill").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    activeFilter = btn.dataset.filter;
    renderTasks();
  });
});

searchInput.addEventListener("input", (e) => {
  searchQuery = e.target.value.trim();
  renderTasks();
});

showDoneToggle.addEventListener("change", (e) => {
  showChecked = e.target.checked;
  renderTasks();
});

copyAllBtn.addEventListener("click", async () => {
  const pending = allItems.filter((item) => !checkedIds.has(item.id));
  if (pending.length === 0) {
    showToast("No pending tasks to copy");
    return;
  }
  const lines = pending.map((item) => {
    const tag = item.category === "classwork" ? "CW" : item.category === "quiz" ? "Test" : "HW";
    return `- [${tag}] ${item.title} (${item.courseName}) — ${formatDueText(item)}`;
  });
  await navigator.clipboard.writeText(lines.join("\n"));
  showToast("Copied to clipboard!");
});

const GH_REPO = "elliotcoop429-cloud/Extension-for-classwork";

function isNewerVersion(remoteVer, localVer) {
  const r = String(remoteVer || "").split(".").map(Number);
  const l = String(localVer || "").split(".").map(Number);
  for (let i = 0; i < Math.max(r.length, l.length); i++) {
    const rv = r[i] || 0;
    const lv = l[i] || 0;
    if (rv > lv) return true;
    if (rv < lv) return false;
  }
  return false;
}

async function checkForExtensionUpdate() {
  try {
    const localVer = chrome.runtime.getManifest().version;
    const manifestUrl = `https://raw.githubusercontent.com/${GH_REPO}/main/manifest.json`;
    const res = await fetch(manifestUrl, { cache: "no-store" });
    if (!res.ok) return;
    const remoteManifest = await res.json();
    if (isNewerVersion(remoteManifest?.version, localVer)) {
      const releaseUrl = `https://github.com/${GH_REPO}/releases/latest`;
      statusBanner.innerHTML = `New update <strong>v${remoteManifest.version}</strong> is available on GitHub (you have v${localVer}). <a href="${releaseUrl}" target="_blank" rel="noopener noreferrer" style="color: inherit; font-weight: 700; text-decoration: underline;">Download latest release</a>`;
      statusBanner.classList.remove("hidden");
    }
  } catch (_) {
    // Ignore offline/network errors
  }
}

init();
checkForExtensionUpdate();
