const scanBtn = document.getElementById("scanBtn");
const scanBtnText = document.getElementById("scanBtnText");
const homeBtn = document.getElementById("homeBtn");
const copyBtn = document.getElementById("copyBtn");
const siteBadge = document.getElementById("siteBadge");
const statsBar = document.getElementById("statsBar");
const controlsBar = document.getElementById("controlsBar");
const emptyState = document.getElementById("emptyState");
const loadingState = document.getElementById("loadingState");
const errorState = document.getElementById("errorState");
const errorMessage = document.getElementById("errorMessage");
const taskList = document.getElementById("taskList");
const searchInput = document.getElementById("searchInput");
const showDoneToggle = document.getElementById("showDoneToggle");
const toast = document.getElementById("toast");

const statTotal = document.getElementById("statTotal");
const statOverdue = document.getElementById("statOverdue");
const statHW = document.getElementById("statHW");
const statCW = document.getElementById("statCW");

let allItems = [];
let checkedIds = new Set();
let activeFilter = "all";
let searchQuery = "";
let showChecked = false;

async function loadState() {
  const data = await chrome.storage.local.get(["lastScan", "checkedIds"]);
  if (Array.isArray(data.checkedIds)) {
    checkedIds = new Set(data.checkedIds);
  }
  if (data.lastScan && Array.isArray(data.lastScan.items)) {
    allItems = data.lastScan.items;
    siteBadge.textContent = `Last scanned: ${data.lastScan.site} (${formatTimeAgo(data.lastScan.scannedAt)})`;
    renderAll();
  }
}

async function saveCheckedIds() {
  await chrome.storage.local.set({ checkedIds: Array.from(checkedIds) });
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

  const dateStr = due.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric"
  });
  const timeStr = due.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit"
  });

  if (diffMs < 0) {
    const overdueStr = absHours < 24 ? `${absHours}h` : `${Math.round(absHours / 24)}d`;
    return `Overdue by ${overdueStr} (${dateStr})`;
  }
  if (absHours < 24) {
    return `Due in ${Math.max(1, absHours)}h (${timeStr})`;
  }
  return `Due ${dateStr} at ${timeStr}`;
}

function updateStats() {
  const pending = allItems.filter((item) => !checkedIds.has(item.id));
  const overdueCount = pending.filter((item) => getDueBucket(item.dueAt) === "overdue").length;
  const hwCount = pending.filter((item) => item.category === "hw").length;
  const cwCount = pending.filter((item) => item.category === "classwork").length;

  statTotal.textContent = pending.length;
  statOverdue.textContent = overdueCount;
  statHW.textContent = hwCount;
  statCW.textContent = cwCount;
}

function renderAll() {
  errorState.classList.add("hidden");
  loadingState.classList.add("hidden");

  if (allItems.length === 0) {
    statsBar.classList.add("hidden");
    controlsBar.classList.add("hidden");
    taskList.classList.add("hidden");
    emptyState.classList.remove("hidden");
    return;
  }

  emptyState.classList.add("hidden");
  statsBar.classList.remove("hidden");
  controlsBar.classList.remove("hidden");
  taskList.classList.remove("hidden");

  updateStats();

  const filtered = allItems.filter((item) => {
    if (!showChecked && checkedIds.has(item.id)) return false;
    if (activeFilter !== "all" && item.category !== activeFilter) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const hay = `${item.title} ${item.courseName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  taskList.innerHTML = "";

  if (filtered.length === 0) {
    taskList.innerHTML = `<div class="empty-state"><p class="empty-title">No matching tasks</p><p class="empty-sub">Try changing the filter or search term.</p></div>`;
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
    const groupItems = filtered.filter((item) => getDueBucket(item.dueAt) === group.key);
    if (groupItems.length === 0) continue;

    const header = document.createElement("div");
    header.className = `group-header ${group.key === "overdue" ? "overdue" : ""}`;
    header.innerHTML = `<span>${group.label}</span><span>${groupItems.length}</span>`;
    taskList.appendChild(header);

    for (const item of groupItems) {
      const card = document.createElement("div");
      const isDone = checkedIds.has(item.id);
      card.className = `task-card ${isDone ? "is-done" : ""}`;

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

      const body = document.createElement("div");
      body.className = "task-body";

      const badgeLabel =
        item.category === "classwork"
          ? "Classwork"
          : item.category === "quiz"
          ? "Quiz/Test"
          : "HW";

      const bucket = getDueBucket(item.dueAt);
      const dueClass = bucket === "overdue" ? "due-overdue" : bucket === "today" ? "due-soon" : "";

      const metaTop = document.createElement("div");
      metaTop.className = "task-meta-top";
      metaTop.innerHTML = `<span class="badge badge-${item.category}">${badgeLabel}</span><span class="course-name"></span>`;
      metaTop.querySelector(".course-name").textContent = item.courseName;

      const link = document.createElement("a");
      link.className = "task-title";
      link.href = item.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = item.title;

      const footer = document.createElement("div");
      footer.className = "task-footer";
      const dueSpan = document.createElement("span");
      dueSpan.className = dueClass;
      dueSpan.textContent = formatDueText(item);
      footer.appendChild(dueSpan);

      if (item.points !== null && item.points !== undefined) {
        const ptsSpan = document.createElement("span");
        ptsSpan.textContent = `${item.points} pts`;
        footer.appendChild(ptsSpan);
      }

      body.appendChild(metaTop);
      body.appendChild(link);
      body.appendChild(footer);

      card.appendChild(checkbox);
      card.appendChild(body);
      taskList.appendChild(card);
    }
  }
}

async function runScan() {
  scanBtn.disabled = true;
  scanBtnText.textContent = "Scanning...";
  emptyState.classList.add("hidden");
  errorState.classList.add("hidden");
  taskList.classList.add("hidden");
  loadingState.classList.remove("hidden");

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) {
      throw new Error("No active browser tab found.");
    }

    const tabUrl = tab.url || "";
    const isBlackbaud = tabUrl.includes("myschoolapp.com") || tabUrl.includes("blackbaud");

    if (isBlackbaud) {
      const bbResults = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["blackbaudScanner.js"]
      });
      const bbRes = bbResults?.[0]?.result;
      if (!bbRes || !bbRes.ok) {
        throw new Error(bbRes?.error || "Could not scan Blackbaud grades on this page.");
      }
      await chrome.storage.local.set({ lastGrades: bbRes });
      loadingState.classList.add("hidden");
      siteBadge.textContent = `Scanned ${bbRes.courses.length} grades from ${bbRes.site}`;
      showToast(`Saved ${bbRes.courses.length} grades! Click Home ↗ to view.`);
      return;
    }

    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["scanner.js"]
    });

    const res = results?.[0]?.result;
    if (!res || !res.ok) {
      throw new Error(res?.error || "Could not scan this page. Make sure you are logged into Canvas.");
    }

    allItems = res.items;
    await chrome.storage.local.set({ lastScan: res });
    siteBadge.textContent = `Scanned ${res.site} • ${res.items.length} pending items`;
    renderAll();
  } catch (err) {
    loadingState.classList.add("hidden");
    errorState.classList.remove("hidden");
    errorMessage.textContent = err.message || "Failed to scan page.";
  } finally {
    scanBtn.disabled = false;
    scanBtnText.textContent = "Scan Page";
  }
}

function showToast(msg) {
  toast.textContent = msg;
  toast.classList.remove("hidden");
  setTimeout(() => toast.classList.add("hidden"), 1800);
}

scanBtn.addEventListener("click", runScan);

homeBtn.addEventListener("click", async () => {
  const url = chrome.runtime.getURL("dashboard.html");
  const existing = await chrome.tabs.query({ url });
  if (existing.length > 0 && existing[0].id) {
    await chrome.tabs.update(existing[0].id, { active: true });
  } else {
    await chrome.tabs.create({ url });
  }
});

document.querySelectorAll(".filter-tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".filter-tab").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    activeFilter = btn.dataset.filter;
    renderAll();
  });
});

searchInput.addEventListener("input", (e) => {
  searchQuery = e.target.value.trim();
  renderAll();
});

showDoneToggle.addEventListener("change", (e) => {
  showChecked = e.target.checked;
  renderAll();
});

copyBtn.addEventListener("click", async () => {
  const pending = allItems.filter((item) => !checkedIds.has(item.id));
  if (pending.length === 0) {
    showToast("No pending tasks to copy");
    return;
  }
  const lines = pending.map((item) => {
    const tag = item.category === "classwork" ? "CW" : item.category === "quiz" ? "Quiz/Test" : "HW";
    return `- [${tag}] ${item.title} (${item.courseName}) — ${formatDueText(item)}`;
  });
  await navigator.clipboard.writeText(lines.join("\n"));
  showToast("Copied to clipboard!");
});

loadState();
