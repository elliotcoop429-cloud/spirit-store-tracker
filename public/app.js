const CATALOG_ITEMS = [
  { name: 'Spirit Hoodie', price: 35.0, emoji: '🧥', category: 'Apparel' },
  { name: 'Varsity T-Shirt', price: 18.0, emoji: '👕', category: 'Apparel' },
  { name: 'Water Bottle', price: 14.0, emoji: '🧴', category: 'Gear' },
  { name: 'Beanie / Cap', price: 20.0, emoji: '🧢', category: 'Apparel' },
  { name: 'Spirit Lanyard', price: 6.0, emoji: '🪪', category: 'Accessories' },
  { name: 'Tote Bag', price: 15.0, emoji: '🛍️', category: 'Gear' },
  { name: 'Pom-Poms', price: 8.0, emoji: '📣', category: 'Spirit' },
  { name: 'Stickers & Pins', price: 4.0, emoji: '⭐', category: 'Accessories' }
];

const LOCAL_STORAGE_KEY = 'spirit_store_tracker_state_v3';
const ROLE_STORAGE_KEY = 'spirit_store_role_v2';
const UNLOCKED_STORAGE_KEY = 'spirit_store_parent_unlocked_v1';
const LINKED_STUDENTS_KEY = 'spirit_store_linked_students_v1';
const MY_STUDENTS_KEY = 'spirit_store_my_students_v1';
const ACTIVE_STUDENT_KEY = 'spirit_store_active_student_v1';
const SETUP_DONE_KEY = 'spirit_store_setup_done_v1';
const WELCOME_ROLE_KEY = 'spirit_store_welcome_role_v1';

const CLIENT_ID = 'client-' + Math.random().toString(36).slice(2, 10);
const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('spirit-store-sync') : null;

const DEFAULT_FALLBACK_STATE = {
  parentCode: '',
  devCode: '',
  storeCode: '',
  activeStudentId: null,
  updatedAt: Date.now(),
  students: {},
  suggestions: []
};

// Allow ?role=student in URL to reset back to student mode for testing
if (new URLSearchParams(window.location.search).get('role') === 'student') {
  localStorage.setItem(ROLE_STORAGE_KEY, 'student');
  localStorage.setItem(UNLOCKED_STORAGE_KEY, 'false');
  window.history.replaceState({}, '', window.location.pathname);
}

let appState = null;
let setupDone = localStorage.getItem(SETUP_DONE_KEY) === 'true';
let welcomeRole = localStorage.getItem(WELCOME_ROLE_KEY) || localStorage.getItem(ROLE_STORAGE_KEY) || 'student';
let pendingWelcomeRole = localStorage.getItem(ROLE_STORAGE_KEY) || 'student';
let currentRole = localStorage.getItem(ROLE_STORAGE_KEY) || 'student';
let parentUnlocked = localStorage.getItem(UNLOCKED_STORAGE_KEY) === 'true';
let linkedStudentIds = (() => {
  try {
    return JSON.parse(localStorage.getItem(LINKED_STUDENTS_KEY) || '[]');
  } catch {
    return [];
  }
})();
let myStudentIds = (() => {
  try {
    return JSON.parse(localStorage.getItem(MY_STUDENTS_KEY) || '[]');
  } catch {
    return [];
  }
})();
let myActiveStudentId = localStorage.getItem(ACTIVE_STUDENT_KEY) || null;
let selectedParentStudentId = null;
let serverAvailable = false;
let lastNotifiedLevel = {};

// 10-second Unhide Code timer state
let codeRevealTimer = null;
let codeRevealSecondsLeft = 0;

// Calendar & history filter state
let studentCalYear = new Date().getFullYear();
let studentCalMonth = new Date().getMonth();
let selectedCalendarDayKey = null;
let parentCalYear = new Date().getFullYear();
let parentCalMonth = new Date().getMonth();
let selectedParentCalendarDayKey = null;
let historySearchQuery = '';
let historyRangeFilter = 'all';

// DOM elements
const settingsOpenBtn = document.getElementById('settings-open-btn');
const settingsCloseBtn = document.getElementById('settings-close-btn');
const settingsBackdrop = document.getElementById('settings-backdrop');
const settingsSidebar = document.getElementById('settings-sidebar');
const sidebarBgBtn = document.getElementById('sidebar-bg-btn');
const sidebarRoleStudentBtn = document.getElementById('sidebar-role-student-btn');
const sidebarRoleParentBtn = document.getElementById('sidebar-role-parent-btn');
const sidebarPasswordStatus = document.getElementById('sidebar-password-status');
const sidebarChangeCodeBtn = document.getElementById('sidebar-change-code-btn');
const sidebarRerunSetupBtn = document.getElementById('sidebar-rerun-setup-btn');
const sidebarClearStorageBtn = document.getElementById('sidebar-clear-storage-btn');
const sidebarStoreBtn = document.getElementById('sidebar-store-btn');
const sidebarDevBtn = document.getElementById('sidebar-dev-btn');
const welcomeSetupScreen = document.getElementById('welcome-setup-screen');
const welcomeRoleKidBtn = document.getElementById('welcome-role-kid');
const welcomeRoleParentBtn = document.getElementById('welcome-role-parent');
const welcomeContinueBtn = document.getElementById('welcome-continue-btn');
const roleSwitchWrap = document.getElementById('role-switch-wrap');
const roleStudentBtn = document.getElementById('role-student-btn');
const roleParentBtn = document.getElementById('role-parent-btn');
const studentView = document.getElementById('student-view');
const parentView = document.getElementById('parent-view');
const devView = document.getElementById('dev-view');
const devLockScreen = document.getElementById('dev-lock-screen');
const devLockTitle = document.getElementById('dev-lock-title');
const devLockDesc = document.getElementById('dev-lock-desc');
const devLockSubmitBtn = document.getElementById('dev-lock-submit-btn');
const devUnlockForm = document.getElementById('dev-unlock-form');
const devCodeInput = document.getElementById('dev-code-input');
const devCodeError = document.getElementById('dev-code-error');
const devLockBackBtn = document.getElementById('dev-lock-back-btn');
const devDashboard = document.getElementById('dev-dashboard');
const devChangeCodeBtn = document.getElementById('dev-change-code-btn');
const devExitBtn = document.getElementById('dev-exit-btn');
const devSuggestionCount = document.getElementById('dev-suggestion-count');
const devSuggestionList = document.getElementById('dev-suggestion-list');
const studentSuggestionForm = document.getElementById('student-suggestion-form');
const studentSuggestionInput = document.getElementById('student-suggestion-input');
const studentSuggestionCount = document.getElementById('student-suggestion-count');
const parentSuggestionForm = document.getElementById('parent-suggestion-form');
const parentSuggestionInput = document.getElementById('parent-suggestion-input');
const parentSuggestionCount = document.getElementById('parent-suggestion-count');

const storeView = document.getElementById('store-view');
const storeLockScreen = document.getElementById('store-lock-screen');
const storeLockTitle = document.getElementById('store-lock-title');
const storeLockDesc = document.getElementById('store-lock-desc');
const storeLockSubmitBtn = document.getElementById('store-lock-submit-btn');
const storeUnlockForm = document.getElementById('store-unlock-form');
const storeCodeInput = document.getElementById('store-code-input');
const storeCodeError = document.getElementById('store-code-error');
const storeLockBackBtn = document.getElementById('store-lock-back-btn');
const storeDashboard = document.getElementById('store-dashboard');
const storeChangeCodeBtn = document.getElementById('store-change-code-btn');
const storeExitBtn = document.getElementById('store-exit-btn');
const storeStudentCount = document.getElementById('store-student-count');
const storeSearchInput = document.getElementById('store-search-input');
const storeStudentsGrid = document.getElementById('store-students-grid');
const storeCheckoutCard = document.getElementById('store-checkout-card');
const storeSelectedName = document.getElementById('store-selected-name');
const storeSelectedStatus = document.getElementById('store-selected-status');
const storeSelectedBudgets = document.getElementById('store-selected-budgets');
const storeCatalogGrid = document.getElementById('store-catalog-grid');
const storeCustomForm = document.getElementById('store-custom-form');
const storeCustomName = document.getElementById('store-custom-name');
const storeCustomPrice = document.getElementById('store-custom-price');
const storeCustomAddBtn = document.getElementById('store-custom-add-btn');
const storeHistoryCount = document.getElementById('store-history-count');
const storeHistoryList = document.getElementById('store-history-list');

let devModeActive = false;
let devUnlocked = sessionStorage.getItem('spirit_store_dev_unlocked_v1') === 'true';
let storeModeActive = false;
let storeUnlocked = localStorage.getItem('spirit_store_lady_unlocked_v1') === 'true';
let selectedStoreStudentId = null;
let storeSearchQuery = '';

function openSettingsSidebar() {
  settingsSidebar.classList.remove('hidden');
  settingsBackdrop.classList.remove('hidden');
}

function closeSettingsSidebar() {
  settingsSidebar.classList.add('hidden');
  settingsBackdrop.classList.add('hidden');
}

settingsOpenBtn.addEventListener('click', openSettingsSidebar);
settingsCloseBtn.addEventListener('click', closeSettingsSidebar);
settingsBackdrop.addEventListener('click', closeSettingsSidebar);



// Topbar date label & pill nav
const topbarDateLabel = document.getElementById('topbar-date-label');
if (topbarDateLabel) {
  topbarDateLabel.textContent = new Date().toLocaleDateString([], {
    weekday: 'long',
    month: 'short',
    day: 'numeric'
  });
}
const topbarStoreBtn = document.getElementById('topbar-store-btn');
if (topbarStoreBtn) {
  topbarStoreBtn.addEventListener('click', () => {
    storeModeActive = !storeModeActive;
    devModeActive = false;
    render();
  });
}

// Custom Background & Blur Modal
const CUSTOM_BG_STORAGE_KEY = 'spirit_store_custom_bg_v1';
const BG_BLUR_STORAGE_KEY = 'spirit_store_bg_blur_v1';
const customBgLayer = document.getElementById('custom-bg-layer');
const bgOpenBtn = document.getElementById('bg-open-btn');
const bgModalBackdrop = document.getElementById('bg-modal-backdrop');
const bgModalCloseBtn = document.getElementById('bg-modal-close-btn');
const bgFileInput = document.getElementById('bg-file-input');
const bgUrlInput = document.getElementById('bg-url-input');
const bgUrlApplyBtn = document.getElementById('bg-url-apply-btn');
const bgBlurSlider = document.getElementById('bg-blur-slider');
const bgBlurValue = document.getElementById('bg-blur-value');
const bgResetBtn = document.getElementById('bg-reset-btn');

function applyBgBlur(px) {
  const val = Math.max(0, Math.min(24, Number(px) || 0));
  document.documentElement.style.setProperty('--bg-blur', `${val}px`);
  if (bgBlurSlider) bgBlurSlider.value = String(val);
  if (bgBlurValue) bgBlurValue.textContent = `${val}px`;
  localStorage.setItem(BG_BLUR_STORAGE_KEY, String(val));
}

function renderCustomBg(bgData) {
  if (!customBgLayer) return;
  customBgLayer.innerHTML = '';
  if (!bgData || !bgData.url) {
    customBgLayer.classList.add('hidden');
    return;
  }
  customBgLayer.classList.remove('hidden');
  if (bgData.isVideo) {
    const video = document.createElement('video');
    video.className = 'bg-media';
    video.src = bgData.url;
    video.autoplay = true;
    video.loop = true;
    video.muted = true;
    video.playsInline = true;
    customBgLayer.appendChild(video);
  } else {
    const img = document.createElement('img');
    img.className = 'bg-media';
    img.src = bgData.url;
    img.alt = 'Custom background';
    customBgLayer.appendChild(img);
  }
}

function saveCustomBg(url, isVideo) {
  const data = { url, isVideo: Boolean(isVideo) };
  try {
    localStorage.setItem(CUSTOM_BG_STORAGE_KEY, JSON.stringify(data));
  } catch (_) {
    showToast('File Too Large', 'Could not save large file permanently, showing for this session.', 'warn');
  }
  renderCustomBg(data);
}

if (bgOpenBtn && bgModalBackdrop) {
  bgOpenBtn.addEventListener('click', () => bgModalBackdrop.classList.remove('hidden'));
  if (sidebarBgBtn) {
    sidebarBgBtn.addEventListener('click', () => {
      closeSettingsSidebar();
      bgModalBackdrop.classList.remove('hidden');
    });
  }
  bgModalCloseBtn.addEventListener('click', () => bgModalBackdrop.classList.add('hidden'));
  bgModalBackdrop.addEventListener('click', (e) => {
    if (e.target === bgModalBackdrop) bgModalBackdrop.classList.add('hidden');
  });
}

if (bgBlurSlider) {
  bgBlurSlider.addEventListener('input', (e) => applyBgBlur(e.target.value));
}

if (bgUrlApplyBtn && bgUrlInput) {
  bgUrlApplyBtn.addEventListener('click', () => {
    const url = bgUrlInput.value.trim();
    if (!url) return;
    const isVideo = /\.(mp4|webm|mov|ogg)(\?|$)/i.test(url) || url.startsWith('data:video/');
    saveCustomBg(url, isVideo);
    showToast('Background Updated', 'Custom background applied.', 'success');
  });
}

if (bgFileInput) {
  bgFileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isVideo = file.type.startsWith('video/');
    if (isVideo) {
      const objUrl = URL.createObjectURL(file);
      renderCustomBg({ url: objUrl, isVideo: true });
      showToast('Video Background Applied', 'Active for this session.', 'success');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        saveCustomBg(reader.result, false);
        showToast('Background Updated', 'Custom image background applied.', 'success');
      }
    };
    reader.readAsDataURL(file);
  });
}

if (bgResetBtn) {
  bgResetBtn.addEventListener('click', () => {
    localStorage.removeItem(CUSTOM_BG_STORAGE_KEY);
    if (bgUrlInput) bgUrlInput.value = '';
    renderCustomBg(null);
    applyBgBlur(6);
    showToast('Background Reset', 'Restored default Liquid Glass background.', 'success');
  });
}

applyBgBlur(localStorage.getItem(BG_BLUR_STORAGE_KEY) ?? '6');
try {
  const savedBg = JSON.parse(localStorage.getItem(CUSTOM_BG_STORAGE_KEY) || 'null');
  if (savedBg) renderCustomBg(savedBg);
} catch (_) {}

const notifBtn = document.getElementById('notif-btn');
const notifText = document.getElementById('notif-text');
const liveDot = document.getElementById('live-dot');
const liveLabel = document.getElementById('live-label');

// Student Empty & Dashboard
const studentEmptyOnboarding = document.getElementById('student-empty-onboarding');
const studentOnboardingForm = document.getElementById('student-onboarding-form');
const onboardName = document.getElementById('onboard-name');
const onboardGrade = document.getElementById('onboard-grade');
const studentDashboard = document.getElementById('student-dashboard');

const studentActiveSelect = document.getElementById('student-active-select');
const studentNewProfileBtn = document.getElementById('student-new-profile-btn');
const studentShareCodeEl = document.getElementById('student-share-code');
const unhideCodeBtn = document.getElementById('unhide-code-btn');
const unhideCountdownWrap = document.getElementById('unhide-countdown-wrap');
const unhideCountdownBar = document.getElementById('unhide-countdown-bar');
const unhideCountdownText = document.getElementById('unhide-countdown-text');

const studentStatusPill = document.getElementById('student-status-pill');
const alertBanner = document.getElementById('alert-banner');
const alertBannerIcon = document.getElementById('alert-banner-icon');
const alertBannerTitle = document.getElementById('alert-banner-title');
const alertBannerMsg = document.getElementById('alert-banner-msg');

// Daily & Monthly Student DOM
const studentDailyRemaining = document.getElementById('student-daily-remaining');
const studentDailySpent = document.getElementById('student-daily-spent');
const studentDailyLimit = document.getElementById('student-daily-limit');
const studentDailyBar = document.getElementById('student-daily-bar');
const dailyRingProgress = document.getElementById('daily-ring-progress');
const dailyRingPct = document.getElementById('daily-ring-pct');

const studentMonthlyRemaining = document.getElementById('student-monthly-remaining');
const studentMonthlySpent = document.getElementById('student-monthly-spent');
const studentMonthlyLimit = document.getElementById('student-monthly-limit');
const studentMonthlyBar = document.getElementById('student-monthly-bar');
const monthlyRingProgress = document.getElementById('monthly-ring-progress');
const monthlyRingPct = document.getElementById('monthly-ring-pct');

const studentWarnAtEl = document.getElementById('student-warn-at');
const catalogGrid = document.getElementById('catalog-grid');
const customPurchaseForm = document.getElementById('custom-purchase-form');
const customItemName = document.getElementById('custom-item-name');
const customItemPrice = document.getElementById('custom-item-price');
const customAddBtn = document.getElementById('custom-add-btn');
const studentTotalSpentBadge = document.getElementById('student-total-spent-badge');
const categoryBarEl = document.getElementById('category-bar');
const categoryLegendEl = document.getElementById('category-legend');
const calendarPrevBtn = document.getElementById('calendar-prev-btn');
const calendarNextBtn = document.getElementById('calendar-next-btn');
const calendarMonthLabel = document.getElementById('calendar-month-label');
const calendarClearDayBtn = document.getElementById('calendar-clear-day-btn');
const studentCalendarGrid = document.getElementById('student-calendar-grid');
const studentCalDayDetails = document.getElementById('student-cal-day-details');
const historySearchInput = document.getElementById('history-search-input');
const historyRangeSelect = document.getElementById('history-range-select');
const exportCsvBtn = document.getElementById('export-csv-btn');
const studentPurchaseCount = document.getElementById('student-purchase-count');
const studentHistoryList = document.getElementById('student-history-list');

// Parent DOM
const parentLockScreen = document.getElementById('parent-lock-screen');
const parentLockTitle = document.getElementById('parent-lock-title');
const parentLockDesc = document.getElementById('parent-lock-desc');
const parentLockSubmitBtn = document.getElementById('parent-lock-submit-btn');
const parentDashboard = document.getElementById('parent-dashboard');
const parentActiveCodeDisplay = document.getElementById('parent-active-code-display');
const parentUnlockForm = document.getElementById('parent-unlock-form');
const parentCodeInput = document.getElementById('parent-code-input');
const parentCodeError = document.getElementById('parent-code-error');
const lockBackKidBtn = document.getElementById('lock-back-kid-btn');
const parentLockBtn = document.getElementById('parent-lock-btn');
const changeCodeBtn = document.getElementById('change-code-btn');

const parentLinkForm = document.getElementById('parent-link-form');
const parentLinkCodeInput = document.getElementById('parent-link-code-input');
const parentLinkError = document.getElementById('parent-link-error');
const parentNoStudents = document.getElementById('parent-no-students');

const parentStudentsGrid = document.getElementById('parent-students-grid');
const parentEditorCard = document.getElementById('parent-editor-card');
const editorStudentName = document.getElementById('editor-student-name');
const editorFreezeBtn = document.getElementById('editor-freeze-btn');
const editorUnlinkBtn = document.getElementById('editor-unlink-btn');
const parentEditForm = document.getElementById('parent-edit-form');
const editDailyBudgetInput = document.getElementById('edit-daily-budget');
const editMonthlyBudgetInput = document.getElementById('edit-monthly-budget');
const editThresholdInput = document.getElementById('edit-threshold');
const parentBonusBtn = document.getElementById('parent-bonus-btn');
const parentCalendarPrevBtn = document.getElementById('parent-calendar-prev-btn');
const parentCalendarNextBtn = document.getElementById('parent-calendar-next-btn');
const parentCalendarClearDayBtn = document.getElementById('parent-calendar-clear-day-btn');
const parentCalendarMonthLabel = document.getElementById('parent-calendar-month-label');
const parentCalendarGrid = document.getElementById('parent-calendar-grid');
const parentCalDayDetails = document.getElementById('parent-cal-day-details');
const parentPurchaseCount = document.getElementById('parent-purchase-count');
const parentHistoryList = document.getElementById('parent-history-list');

// Modal DOM
const modalBackdrop = document.getElementById('modal-backdrop');
const modalTitle = document.getElementById('modal-title');
const modalBody = document.getElementById('modal-body');
const modalForm = document.getElementById('modal-form');
const modalCloseBtn = document.getElementById('modal-close-btn');
const modalCancelBtn = document.getElementById('modal-cancel-btn');
let modalSubmitHandler = null;

// Helpers
function fmtMoney(num) {
  const val = Number(num) || 0;
  const sign = val < 0 ? '-' : '';
  return `${sign}$${Math.abs(val).toFixed(2)}`;
}

function fmtTime(ts) {
  const d = new Date(ts);
  return d.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function generateShareCode() {
  const existingCodes = new Set(Object.values(appState?.students || {}).map((s) => s.shareCode));
  let code = '';
  do {
    code = String(Math.floor(100000 + Math.random() * 900000));
  } while (existingCodes.has(code));
  return code;
}

function isSameDay(ts, ref = new Date()) {
  const d = new Date(ts);
  return (
    d.getFullYear() === ref.getFullYear() &&
    d.getMonth() === ref.getMonth() &&
    d.getDate() === ref.getDate()
  );
}

function isSameMonth(ts, ref = new Date()) {
  const d = new Date(ts);
  return d.getFullYear() === ref.getFullYear() && d.getMonth() === ref.getMonth();
}

function normalizeStudent(s) {
  return {
    ...s,
    shareCode: s.shareCode || generateShareCode(),
    dailyBudget: s.dailyBudget !== undefined ? Number(s.dailyBudget) : 0,
    monthlyBudget: s.monthlyBudget !== undefined ? Number(s.monthlyBudget) : 0
  };
}

function getStudentStats(rawStudent) {
  const student = normalizeStudent(rawStudent);
  const now = new Date();
  const purchases = student.purchases || [];

  const dailySpent = purchases
    .filter((p) => isSameDay(p.timestamp, now))
    .reduce((sum, p) => sum + Number(p.price || 0), 0);

  const monthlySpent = purchases
    .filter((p) => isSameMonth(p.timestamp, now))
    .reduce((sum, p) => sum + Number(p.price || 0), 0);

  const dailyBudget = Number(student.dailyBudget || 0);
  const monthlyBudget = Number(student.monthlyBudget || 0);
  const needsBudget = dailyBudget <= 0 && monthlyBudget <= 0;
  const warnPct = Number(student.warnThresholdPct || 80);

  const dailyRemaining = dailyBudget - dailySpent;
  const monthlyRemaining = monthlyBudget - monthlySpent;

  const dailyPct = dailyBudget > 0 ? Math.round((dailySpent / dailyBudget) * 100) : (dailySpent > 0 ? 100 : 0);
  const monthlyPct = monthlyBudget > 0 ? Math.round((monthlySpent / monthlyBudget) * 100) : (monthlySpent > 0 ? 100 : 0);

  const getLevel = (rem, pct) => {
    if (student.frozen) return 'frozen';
    if (needsBudget) return 'safe';
    if (rem < 0 || pct >= 100) return 'over';
    if (pct >= warnPct) return 'warn';
    return 'safe';
  };

  const dailyLevel = getLevel(dailyRemaining, dailyPct);
  const monthlyLevel = getLevel(monthlyRemaining, monthlyPct);

  const rank = { safe: 0, warn: 1, over: 2, frozen: 3 };
  const overallLevel = rank[dailyLevel] >= rank[monthlyLevel] ? dailyLevel : monthlyLevel;

  return {
    daily: { spent: dailySpent, limit: dailyBudget, remaining: dailyRemaining, pct: dailyPct, level: dailyLevel },
    monthly: { spent: monthlySpent, limit: monthlyBudget, remaining: monthlyRemaining, pct: monthlyPct, level: monthlyLevel },
    needsBudget,
    warnPct,
    level: overallLevel
  };
}

// 10-Second Unhide Countdown Logic
function hideShareCode() {
  if (codeRevealTimer) {
    clearInterval(codeRevealTimer);
    codeRevealTimer = null;
  }
  codeRevealSecondsLeft = 0;
  studentShareCodeEl.textContent = '••••••';
  studentShareCodeEl.classList.add('masked');
  unhideCodeBtn.disabled = false;
  unhideCodeBtn.textContent = '👁️ Unhide (10s)';
  unhideCountdownWrap.classList.add('hidden');
  unhideCountdownBar.style.width = '100%';
}

function getActiveStudent() {
  return myActiveStudentId ? appState?.students?.[myActiveStudentId] || null : null;
}

function revealShareCodeFor10s() {
  const student = getActiveStudent();
  if (!student) return;

  if (codeRevealTimer) {
    clearInterval(codeRevealTimer);
  }

  codeRevealSecondsLeft = 10;
  studentShareCodeEl.textContent = student.shareCode;
  studentShareCodeEl.classList.remove('masked');
  unhideCodeBtn.disabled = true;
  unhideCodeBtn.textContent = '👁️ Visible';
  unhideCountdownWrap.classList.remove('hidden');
  unhideCountdownBar.style.width = '100%';
  unhideCountdownText.textContent = 'Hiding in 10s';

  codeRevealTimer = setInterval(() => {
    codeRevealSecondsLeft -= 1;
    if (codeRevealSecondsLeft <= 0) {
      hideShareCode();
    } else {
      unhideCountdownText.textContent = `Hiding in ${codeRevealSecondsLeft}s`;
      unhideCountdownBar.style.width = `${(codeRevealSecondsLeft / 10) * 100}%`;
    }
  }, 1000);
}

unhideCodeBtn.addEventListener('click', revealShareCodeFor10s);

// Toast & Notifications
function showToast(title, message, variant = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${variant}`;
  const icon = variant === 'over' ? '🚨' : variant === 'warn' ? '⚠️' : variant === 'success' ? '✅' : '💬';
  toast.innerHTML = `
    <span style="font-size:1.15rem">${icon}</span>
    <div>
      <strong style="display:block">${escapeHtml(title)}</strong>
      <span style="opacity:0.9">${escapeHtml(message)}</span>
    </div>
  `;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(20px)';
    toast.style.transition = 'all 0.25s ease';
    setTimeout(() => toast.remove(), 260);
  }, 4500);
}

function playAlertChime(isOver = false) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isOver ? 520 : 660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(isOver ? 380 : 880, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
  } catch (_) {}
}

function sendBudgetNotification(student, stats) {
  const key = student.id;
  const prev = lastNotifiedLevel[key];

  if (stats.level === 'safe' || stats.level === 'frozen') {
    lastNotifiedLevel[key] = stats.level;
    return;
  }

  const isOver = stats.level === 'over';
  const triggers = [];
  if (stats.daily.level === 'over' || stats.daily.level === 'warn') {
    triggers.push(`Daily: ${fmtMoney(stats.daily.remaining)} left (${stats.daily.pct}%)`);
  }
  if (stats.monthly.level === 'over' || stats.monthly.level === 'warn') {
    triggers.push(`Monthly: ${fmtMoney(stats.monthly.remaining)} left (${stats.monthly.pct}%)`);
  }

  const title = isOver
    ? `Over Spirit Store Budget! (${student.name})`
    : `Close to Spirit Store Budget! (${student.name})`;
  const body = triggers.join(' • ');

  if (prev !== stats.level || currentRole === 'student') {
    showToast(title, body, isOver ? 'over' : 'warn');
    playAlertChime(isOver);

    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(title, { body });
    }
  }
  lastNotifiedLevel[key] = stats.level;
}

function updateNotifButton() {
  if (!('Notification' in window)) {
    notifText.textContent = 'In-App Alerts On';
    notifBtn.disabled = true;
    return;
  }
  if (Notification.permission === 'granted') {
    notifText.textContent = 'Alerts Active';
  } else if (Notification.permission === 'denied') {
    notifText.textContent = 'Alerts Blocked';
  } else {
    notifText.textContent = 'Enable Alerts';
  }
}

notifBtn.addEventListener('click', async () => {
  if (!('Notification' in window)) return;
  const perm = await Notification.requestPermission();
  updateNotifButton();
  if (perm === 'granted') {
    showToast('Notifications Enabled', 'You will get alerts when close to going over daily or monthly budget.', 'success');
    new Notification('Spirit Store Alerts Ready', {
      body: 'We will notify you when you get close to your daily or monthly budget.'
    });
  } else {
    showToast('Using In-App Alerts', 'Browser notifications are off, so alerts will appear right here.', 'warn');
  }
});

// Sync & Persistence
async function pushState(nextState, reset = false) {
  appState = { ...nextState, updatedAt: Date.now() };
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(appState));
  if (bc) {
    bc.postMessage({ type: 'state', state: appState, clientId: CLIENT_ID });
  }
  render();

  if (serverAvailable) {
    try {
      await fetch('/api/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state: appState, clientId: CLIENT_ID, reset })
      });
    } catch (err) {
      console.warn('Server sync failed, saved locally:', err);
    }
  }
}

function handleIncomingState(incoming, sourceClientId, viaLabel) {
  if (!incoming || !incoming.students) return;
  if (sourceClientId === CLIENT_ID) return;

  const prevStudent = getActiveStudent();
  appState = incoming;
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(appState));
  render();

  if (currentRole === 'student') {
    const active = getActiveStudent();
    if (active && prevStudent) {
      if (active.dailyBudget !== prevStudent.dailyBudget || active.monthlyBudget !== prevStudent.monthlyBudget) {
        showToast(
          'Budgets Updated Live',
          `Daily: ${fmtMoney(active.dailyBudget)} • Monthly: ${fmtMoney(active.monthlyBudget)}`,
          'success'
        );
      } else if (active.frozen !== prevStudent.frozen) {
        showToast(
          active.frozen ? 'Spending Paused' : 'Spending Unpaused',
          active.frozen ? 'Parent temporarily froze Spirit Store purchases.' : 'You can shop at the Spirit Store again!',
          active.frozen ? 'warn' : 'success'
        );
      }
      const stats = getStudentStats(active);
      if (stats.level === 'warn' || stats.level === 'over') {
        sendBudgetNotification(active, stats);
      }
    }
  }
  if (viaLabel) {
    liveDot.classList.remove('offline');
    liveLabel.textContent = viaLabel;
  }
}

function initSync() {
  try {
    const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
    appState = saved ? JSON.parse(saved) : JSON.parse(JSON.stringify(DEFAULT_FALLBACK_STATE));
  } catch {
    appState = JSON.parse(JSON.stringify(DEFAULT_FALLBACK_STATE));
  }

  Object.keys(appState.students || {}).forEach((id) => {
    appState.students[id] = normalizeStudent(appState.students[id]);
  });

  if (bc) {
    bc.onmessage = (e) => {
      if (e.data?.type === 'state') {
        handleIncomingState(e.data.state, e.data.clientId);
      }
    };
  }
  window.addEventListener('storage', (e) => {
    if (e.key === LOCAL_STORAGE_KEY && e.newValue) {
      try {
        handleIncomingState(JSON.parse(e.newValue), null);
      } catch (_) {}
    }
  });

  if (window.location.protocol.startsWith('http')) {
    try {
      const evtSource = new EventSource('/api/events');
      evtSource.addEventListener('state', (e) => {
        serverAvailable = true;
        const data = JSON.parse(e.data);
        handleIncomingState(data.state, data.sourceClientId, 'Live Sync Connected');
      });
      evtSource.onerror = () => {
        serverAvailable = false;
        liveDot.classList.add('offline');
        liveLabel.textContent = 'Local Tab Sync';
      };
    } catch {
      liveDot.classList.add('offline');
      liveLabel.textContent = 'Local Tab Sync';
    }
  } else {
    liveDot.classList.add('offline');
    liveLabel.textContent = 'Local Tab Sync';
  }
}

// Role Switching (Adult -> Kid is free; Kid -> Adult requires parent password)
function updateWelcomeRoleUI() {
  welcomeRoleKidBtn.classList.toggle('active', pendingWelcomeRole === 'student');
  welcomeRoleParentBtn.classList.toggle('active', pendingWelcomeRole === 'parent');
}

welcomeRoleKidBtn.addEventListener('click', () => {
  pendingWelcomeRole = 'student';
  updateWelcomeRoleUI();
});

welcomeRoleParentBtn.addEventListener('click', () => {
  pendingWelcomeRole = 'parent';
  updateWelcomeRoleUI();
});

welcomeContinueBtn.addEventListener('click', () => {
  setupDone = true;
  welcomeRole = pendingWelcomeRole;
  localStorage.setItem(SETUP_DONE_KEY, 'true');
  localStorage.setItem(WELCOME_ROLE_KEY, welcomeRole);
  if (welcomeRole === 'student') {
    parentUnlocked = false;
    localStorage.setItem(UNLOCKED_STORAGE_KEY, 'false');
  }
  setRole(pendingWelcomeRole, true);
});

sidebarRerunSetupBtn.addEventListener('click', () => {
  setupDone = false;
  localStorage.setItem(SETUP_DONE_KEY, 'false');
  pendingWelcomeRole = currentRole;
  updateWelcomeRoleUI();
  closeSettingsSidebar();
  render();
});

sidebarClearStorageBtn.addEventListener('click', () => {
  closeSettingsSidebar();
  openModal(
    'Clear Storage & Reset App?',
    `<p class="muted-text">This will erase all saved students, purchases, suggestions, and your parent password so you can start completely fresh.</p>`,
    () => {
      localStorage.removeItem(LOCAL_STORAGE_KEY);
      localStorage.removeItem(ROLE_STORAGE_KEY);
      localStorage.removeItem(UNLOCKED_STORAGE_KEY);
      localStorage.removeItem(LINKED_STUDENTS_KEY);
      localStorage.removeItem(MY_STUDENTS_KEY);
      localStorage.removeItem(ACTIVE_STUDENT_KEY);
      localStorage.removeItem(SETUP_DONE_KEY);
      localStorage.removeItem(WELCOME_ROLE_KEY);
      localStorage.removeItem(CUSTOM_BG_STORAGE_KEY);
      localStorage.removeItem(BG_BLUR_STORAGE_KEY);
      renderCustomBg(null);
      applyBgBlur(6);
      setupDone = false;
      welcomeRole = 'student';
      pendingWelcomeRole = 'student';
      currentRole = 'student';
      parentUnlocked = false;
      linkedStudentIds = [];
      myStudentIds = [];
      myActiveStudentId = null;
      selectedParentStudentId = null;
      selectedCalendarDayKey = null;
      pushState(JSON.parse(JSON.stringify(DEFAULT_FALLBACK_STATE)), true);
      showToast('Storage Cleared', 'App reset to a fresh start.', 'success');
    }
  );
});

sidebarStoreBtn.addEventListener('click', () => {
  storeModeActive = true;
  devModeActive = false;
  closeSettingsSidebar();
  render();
});

storeLockBackBtn.addEventListener('click', () => {
  storeModeActive = false;
  render();
});

storeExitBtn.addEventListener('click', () => {
  storeModeActive = false;
  render();
});

storeUnlockForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const entered = storeCodeInput.value.trim();
  if (!appState.storeCode) {
    if (entered.length < 3) {
      storeCodeError.textContent = 'Password must be at least 3 characters.';
      storeCodeError.classList.remove('hidden');
      return;
    }
    storeUnlocked = true;
    localStorage.setItem('spirit_store_lady_unlocked_v1', 'true');
    storeCodeInput.value = '';
    storeCodeError.classList.add('hidden');
    pushState({ ...appState, storeCode: entered });
    showToast('👩‍🏫 Store Password Set!', 'Spirit Store Lady mode unlocked.', 'success');
    return;
  }
  if (entered === String(appState.storeCode)) {
    storeUnlocked = true;
    localStorage.setItem('spirit_store_lady_unlocked_v1', 'true');
    storeCodeInput.value = '';
    storeCodeError.classList.add('hidden');
    render();
  } else {
    storeCodeError.textContent = 'Incorrect password. Try again.';
    storeCodeError.classList.remove('hidden');
  }
});

storeChangeCodeBtn.addEventListener('click', () => {
  openModal(
    'Change Spirit Store Password',
    `
      <div class="field">
        <label for="new-store-code">New Store Password</label>
        <input id="new-store-code" type="text" value="${escapeHtml(appState.storeCode || '')}" required minlength="3" maxlength="24" />
      </div>
    `,
    () => {
      const code = document.getElementById('new-store-code').value.trim();
      if (!code) return;
      pushState({ ...appState, storeCode: code });
      showToast('Store Password Updated', 'New store password saved.', 'success');
    }
  );
});

storeSearchInput.addEventListener('input', () => {
  storeSearchQuery = storeSearchInput.value;
  renderStoreView();
});

storeCustomForm.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!selectedStoreStudentId) return;
  addPurchaseForStudent(selectedStoreStudentId, storeCustomName.value, storeCustomPrice.value, 'Custom');
  storeCustomName.value = '';
  storeCustomPrice.value = '';
});

sidebarDevBtn.addEventListener('click', () => {
  devModeActive = true;
  storeModeActive = false;
  closeSettingsSidebar();
  render();
});

devLockBackBtn.addEventListener('click', () => {
  devModeActive = false;
  render();
});

devExitBtn.addEventListener('click', () => {
  devModeActive = false;
  render();
});

devUnlockForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const entered = devCodeInput.value.trim();
  if (!appState.devCode) {
    if (entered.length < 3) {
      devCodeError.textContent = 'Dev password must be at least 3 characters.';
      devCodeError.classList.remove('hidden');
      return;
    }
    devUnlocked = true;
    sessionStorage.setItem('spirit_store_dev_unlocked_v1', 'true');
    devCodeInput.value = '';
    devCodeError.classList.add('hidden');
    pushState({ ...appState, devCode: entered });
    showToast('🛠️ Dev Password Set!', 'Developer Mode unlocked.', 'success');
    return;
  }
  if (entered === String(appState.devCode)) {
    devUnlocked = true;
    sessionStorage.setItem('spirit_store_dev_unlocked_v1', 'true');
    devCodeInput.value = '';
    devCodeError.classList.add('hidden');
    render();
  } else {
    devCodeError.textContent = 'Incorrect dev password. Try again.';
    devCodeError.classList.remove('hidden');
  }
});

devChangeCodeBtn.addEventListener('click', () => {
  openModal(
    'Change Dev Password',
    `
      <div class="field">
        <label for="new-dev-code">New Dev Password</label>
        <input id="new-dev-code" type="text" value="${escapeHtml(appState.devCode || '')}" required minlength="3" maxlength="24" />
      </div>
    `,
    () => {
      const code = document.getElementById('new-dev-code').value.trim();
      if (!code) return;
      pushState({ ...appState, devCode: code });
      showToast('Dev Password Updated', 'New dev password saved.', 'success');
    }
  );
});

function setRole(role, persist = true) {
  currentRole = role === 'parent' ? 'parent' : 'student';
  if (persist) {
    localStorage.setItem(ROLE_STORAGE_KEY, currentRole);
  }
  const isParent = currentRole === 'parent';
  roleStudentBtn.classList.toggle('active', !isParent);
  roleParentBtn.classList.toggle('active', isParent);
  sidebarRoleStudentBtn.classList.toggle('active', !isParent);
  sidebarRoleParentBtn.classList.toggle('active', isParent);
  render();
}

roleStudentBtn.addEventListener('click', () => setRole('student'));
roleParentBtn.addEventListener('click', () => setRole('parent'));
sidebarRoleStudentBtn.addEventListener('click', () => {
  setRole('student');
  closeSettingsSidebar();
});
sidebarRoleParentBtn.addEventListener('click', () => {
  setRole('parent');
  closeSettingsSidebar();
});
lockBackKidBtn.addEventListener('click', () => setRole('student'));

// Student Creation & Actions
function createStudentProfile(name, grade) {
  const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + Date.now().toString(36).slice(-4);
  const shareCode = generateShareCode();
  const newStudent = {
    id,
    name: name.trim(),
    grade: grade.trim() || 'Student',
    shareCode,
    dailyBudget: 0,
    monthlyBudget: 0,
    warnThresholdPct: 80,
    frozen: false,
    purchases: []
  };

  if (!myStudentIds.includes(id)) {
    myStudentIds.push(id);
    localStorage.setItem(MY_STUDENTS_KEY, JSON.stringify(myStudentIds));
  }
  myActiveStudentId = id;
  localStorage.setItem(ACTIVE_STUDENT_KEY, id);

  pushState({
    ...appState,
    students: {
      ...appState.students,
      [id]: newStudent
    }
  });
  hideShareCode();
  showToast('Profile Created!', 'Share your 6-digit link code with a parent so they can set your budget.', 'success');
}

studentOnboardingForm.addEventListener('submit', (e) => {
  e.preventDefault();
  createStudentProfile(onboardName.value, onboardGrade.value);
  studentOnboardingForm.reset();
});

studentNewProfileBtn.addEventListener('click', () => {
  openModal(
    'Create Another Student',
    `
      <p class="muted-text" style="margin-bottom:12px;font-size:0.86rem">A parent will set this student's daily &amp; monthly budgets using their link code.</p>
      <div class="field">
        <label for="new-stu-name">Student Name</label>
        <input id="new-stu-name" type="text" placeholder="e.g. Jordan" required maxlength="30" />
      </div>
      <div class="field">
        <label for="new-stu-grade">Grade / Group</label>
        <input id="new-stu-grade" type="text" placeholder="e.g. 6th Grade" maxlength="25" />
      </div>
    `,
    () => {
      const name = document.getElementById('new-stu-name').value.trim();
      const grade = document.getElementById('new-stu-grade').value.trim() || 'Student';
      if (!name) return;
      createStudentProfile(name, grade);
    }
  );
});

studentActiveSelect.addEventListener('change', () => {
  hideShareCode();
  myActiveStudentId = studentActiveSelect.value;
  localStorage.setItem(ACTIVE_STUDENT_KEY, myActiveStudentId);
  renderStudentView();
});

function addPurchaseForStudent(studentId, name, price, category = 'Custom') {
  const student = appState?.students?.[studentId];
  if (!student) return;
  if (student.frozen) {
    showToast('Spending Frozen', `${student.name}'s spending is paused by a parent.`, 'warn');
    return;
  }
  const cleanPrice = Math.round(Number(price) * 100) / 100;
  if (!name.trim() || isNaN(cleanPrice) || cleanPrice <= 0) return;

  const updatedStudent = {
    ...student,
    purchases: [
      {
        id: 'p-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        item: name.trim(),
        price: cleanPrice,
        category,
        timestamp: Date.now()
      },
      ...(student.purchases || [])
    ]
  };

  pushState({
    ...appState,
    students: {
      ...appState.students,
      [student.id]: updatedStudent
    }
  });

  const stats = getStudentStats(updatedStudent);
  if (stats.level === 'warn' || stats.level === 'over') {
    sendBudgetNotification(updatedStudent, stats);
  } else {
    showToast('Added Purchase', `${name.trim()} (${fmtMoney(cleanPrice)}) for ${student.name}`, 'success');
  }
}

function addPurchase(name, price, category = 'Custom') {
  const student = getActiveStudent();
  if (!student) return;
  if (Number(student.dailyBudget || 0) <= 0 && Number(student.monthlyBudget || 0) <= 0) {
    showToast('Waiting for Parent Budget', 'Ask a parent to enter your link code and set your budget first.', 'warn');
    return;
  }
  addPurchaseForStudent(student.id, name, price, category);
}

function removePurchase(studentId, purchaseId) {
  const student = appState.students[studentId];
  if (!student) return;
  pushState({
    ...appState,
    students: {
      ...appState.students,
      [studentId]: {
        ...student,
        purchases: (student.purchases || []).filter((p) => p.id !== purchaseId)
      }
    }
  });
}

customPurchaseForm.addEventListener('submit', (e) => {
  e.preventDefault();
  addPurchase(customItemName.value, customItemPrice.value, 'Custom');
  customItemName.value = '';
  customItemPrice.value = '';
});

// Parent Actions
parentUnlockForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const entered = parentCodeInput.value.trim();
  if (!appState.parentCode) {
    if (entered.length < 3) {
      parentCodeError.textContent = 'Password must be at least 3 characters.';
      parentCodeError.classList.remove('hidden');
      return;
    }
    parentUnlocked = true;
    localStorage.setItem(UNLOCKED_STORAGE_KEY, 'true');
    localStorage.setItem(ROLE_STORAGE_KEY, 'parent');
    parentCodeInput.value = '';
    parentCodeError.classList.add('hidden');
    pushState({ ...appState, parentCode: entered });
    showToast('Parent Password Set!', 'Adult Mode unlocked. Keep this password safe!', 'success');
    return;
  }
  if (entered === String(appState.parentCode)) {
    parentUnlocked = true;
    localStorage.setItem(UNLOCKED_STORAGE_KEY, 'true');
    localStorage.setItem(ROLE_STORAGE_KEY, 'parent');
    parentCodeInput.value = '';
    parentCodeError.classList.add('hidden');
    showToast('Adult Mode Unlocked', 'Enter a student code to connect live.', 'success');
    render();
  } else {
    parentCodeError.textContent = 'Incorrect password. Try again.';
    parentCodeError.classList.remove('hidden');
  }
});

parentLockBtn.addEventListener('click', () => {
  parentUnlocked = false;
  localStorage.setItem(UNLOCKED_STORAGE_KEY, 'false');
  render();
});

parentLinkForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const code = parentLinkCodeInput.value.trim();
  const match = Object.values(appState.students || {}).find((s) => String(s.shareCode) === code);

  if (!match) {
    parentLinkError.classList.remove('hidden');
    return;
  }

  parentLinkError.classList.add('hidden');
  parentLinkCodeInput.value = '';

  if (!linkedStudentIds.includes(match.id)) {
    linkedStudentIds.push(match.id);
    localStorage.setItem(LINKED_STUDENTS_KEY, JSON.stringify(linkedStudentIds));
  }
  selectedParentStudentId = match.id;
  showToast('Student Linked Live!', `Now managing ${match.name}'s Spirit Store budgets.`, 'success');
  renderParentView();
});

parentEditForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const student = appState.students[selectedParentStudentId];
  if (!student) return;
  const dailyBudget = Math.max(0, Math.round(Number(editDailyBudgetInput.value) * 100) / 100);
  const monthlyBudget = Math.max(0, Math.round(Number(editMonthlyBudgetInput.value) * 100) / 100);
  const newThresh = Math.min(99, Math.max(10, Math.round(Number(editThresholdInput.value))));

  pushState({
    ...appState,
    students: {
      ...appState.students,
      [student.id]: {
        ...student,
        dailyBudget,
        monthlyBudget,
        warnThresholdPct: newThresh
      }
    }
  });
  showToast('Updated Live', `${student.name}: ${fmtMoney(dailyBudget)}/day • ${fmtMoney(monthlyBudget)}/mo`, 'success');
});

document.querySelectorAll('.adjust-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const student = appState.students[selectedParentStudentId];
    if (!student) return;
    const delta = Number(btn.dataset.delta);
    const target = btn.dataset.target;
    const field = target === 'daily' ? 'dailyBudget' : 'monthlyBudget';
    const nextVal = Math.max(0, Math.round((Number(student[field]) + delta) * 100) / 100);

    pushState({
      ...appState,
      students: {
        ...appState.students,
        [student.id]: { ...student, [field]: nextVal }
      }
    });
    showToast('Budget Adjusted', `${student.name}'s ${target} budget is now ${fmtMoney(nextVal)}.`, 'success');
  });
});

editorFreezeBtn.addEventListener('click', () => {
  const student = appState.students[selectedParentStudentId];
  if (!student) return;
  const frozen = !student.frozen;
  pushState({
    ...appState,
    students: {
      ...appState.students,
      [student.id]: { ...student, frozen }
    }
  });
  showToast(
    frozen ? 'Spending Frozen' : 'Spending Unfrozen',
    `${student.name} ${frozen ? 'cannot' : 'can now'} add purchases.`,
    frozen ? 'warn' : 'success'
  );
});

document.querySelectorAll('.preset-budget-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const student = appState.students[selectedParentStudentId];
    if (!student) return;
    const dailyBudget = Number(btn.dataset.daily);
    const monthlyBudget = Number(btn.dataset.monthly);
    pushState({
      ...appState,
      students: {
        ...appState.students,
        [student.id]: { ...student, dailyBudget, monthlyBudget }
      }
    });
    showToast('Budget Preset Applied', `${student.name}: ${fmtMoney(dailyBudget)}/day • ${fmtMoney(monthlyBudget)}/mo`, 'success');
  });
});

if (editorUnlinkBtn) {
  editorUnlinkBtn.addEventListener('click', () => {
    const student = appState.students[selectedParentStudentId];
    if (!student) return;
    linkedStudentIds = linkedStudentIds.filter((id) => id !== student.id);
    localStorage.setItem(LINKED_STUDENTS_KEY, JSON.stringify(linkedStudentIds));
    selectedParentStudentId = linkedStudentIds[0] || null;
    showToast('Student Unlinked', `Removed ${student.name} from this parent device.`, 'info');
    renderParentView();
  });
}

document.querySelectorAll('[data-student-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.studentTab;
    document.querySelectorAll('[data-student-tab]').forEach((b) => {
      const active = b.dataset.studentTab === target;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', String(active));
    });
    ['history', 'calendar', 'breakdown', 'suggest'].forEach((name) => {
      const panel = document.getElementById(`student-tab-${name}`);
      if (panel) panel.classList.toggle('active', name === target);
    });
  });
});

document.querySelectorAll('[data-parent-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.parentTab;
    document.querySelectorAll('[data-parent-tab]').forEach((b) => {
      const active = b.dataset.parentTab === target;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', String(active));
    });
    ['purchases', 'calendar'].forEach((name) => {
      const panel = document.getElementById(`parent-tab-${name}`);
      if (panel) panel.classList.toggle('active', name === target);
    });
  });
});

parentBonusBtn.addEventListener('click', () => {
  const student = appState.students[selectedParentStudentId];
  if (!student) return;
  openModal(
    `Send Bonus to ${student.name}`,
    `
      <p class="muted-text" style="margin-bottom:12px">Adds bonus spending money to both daily and monthly budgets right away.</p>
      <div class="field">
        <label for="bonus-amount">Bonus Amount ($)</label>
        <input id="bonus-amount" type="number" step="0.50" min="0.50" value="5.00" required />
      </div>
    `,
    () => {
      const bonus = Math.round(Number(document.getElementById('bonus-amount').value) * 100) / 100;
      if (isNaN(bonus) || bonus <= 0) return;
      const nextDaily = Math.round((Number(student.dailyBudget || 0) + bonus) * 100) / 100;
      const nextMonthly = Math.round((Number(student.monthlyBudget || 0) + bonus) * 100) / 100;
      pushState({
        ...appState,
        students: {
          ...appState.students,
          [student.id]: {
            ...student,
            dailyBudget: nextDaily,
            monthlyBudget: nextMonthly
          }
        }
      });
      showToast('🎁 Bonus Sent!', `Added ${fmtMoney(bonus)} to ${student.name}'s budgets.`, 'success');
    }
  );
});

parentCalendarClearDayBtn.addEventListener('click', () => {
  selectedParentCalendarDayKey = null;
  renderParentView();
});

// Calendar navigation & history filter listeners
calendarPrevBtn.addEventListener('click', () => {
  studentCalMonth -= 1;
  if (studentCalMonth < 0) {
    studentCalMonth = 11;
    studentCalYear -= 1;
  }
  renderStudentView();
});

calendarNextBtn.addEventListener('click', () => {
  studentCalMonth += 1;
  if (studentCalMonth > 11) {
    studentCalMonth = 0;
    studentCalYear += 1;
  }
  renderStudentView();
});

calendarClearDayBtn.addEventListener('click', () => {
  selectedCalendarDayKey = null;
  renderStudentView();
});

parentCalendarPrevBtn.addEventListener('click', () => {
  parentCalMonth -= 1;
  if (parentCalMonth < 0) {
    parentCalMonth = 11;
    parentCalYear -= 1;
  }
  renderParentView();
});

parentCalendarNextBtn.addEventListener('click', () => {
  parentCalMonth += 1;
  if (parentCalMonth > 11) {
    parentCalMonth = 0;
    parentCalYear += 1;
  }
  renderParentView();
});

historySearchInput.addEventListener('input', () => {
  historySearchQuery = historySearchInput.value;
  renderStudentView();
});

historyRangeSelect.addEventListener('change', () => {
  historyRangeFilter = historyRangeSelect.value;
  renderStudentView();
});

exportCsvBtn.addEventListener('click', () => {
  const student = getActiveStudent();
  if (!student) return;
  const purchases = student.purchases || [];
  if (purchases.length === 0) {
    showToast('Nothing to Export', 'Add a purchase first before downloading a CSV receipt.', 'warn');
    return;
  }
  const rows = [['Date', 'Item', 'Category', 'Price']];
  purchases.forEach((p) => {
    const d = new Date(p.timestamp).toLocaleString();
    rows.push([
      `"${d.replace(/"/g, '""')}"`,
      `"${String(p.item).replace(/"/g, '""')}"`,
      `"${String(p.category || 'Custom').replace(/"/g, '""')}"`,
      Number(p.price).toFixed(2)
    ]);
  });
  const csv = rows.map((r) => r.join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `spirit-store-${student.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast('CSV Downloaded', `Saved receipt for ${student.name}.`, 'success');
});

// Modal helpers
function openModal(title, bodyHtml, onSubmit) {
  modalTitle.textContent = title;
  modalBody.innerHTML = bodyHtml;
  modalSubmitHandler = onSubmit;
  modalBackdrop.classList.remove('hidden');
}

function closeModal() {
  modalBackdrop.classList.add('hidden');
  modalSubmitHandler = null;
}

modalCloseBtn.addEventListener('click', closeModal);
modalCancelBtn.addEventListener('click', closeModal);
modalBackdrop.addEventListener('click', (e) => {
  if (e.target === modalBackdrop) closeModal();
});

modalForm.addEventListener('submit', (e) => {
  e.preventDefault();
  if (modalSubmitHandler) modalSubmitHandler();
  closeModal();
});

function openChangePasswordModal() {
  openModal(
    'Set Parent Password',
    `
      <div class="field">
        <label for="new-parent-code">New Parent Password</label>
        <input id="new-parent-code" type="text" value="${escapeHtml(appState.parentCode)}" required minlength="3" maxlength="24" />
      </div>
    `,
    () => {
      const code = document.getElementById('new-parent-code').value.trim();
      if (!code) return;
      pushState({ ...appState, parentCode: code });
      showToast('Parent Password Updated', 'New password saved.', 'success');
    }
  );
}

changeCodeBtn.addEventListener('click', openChangePasswordModal);
sidebarChangeCodeBtn.addEventListener('click', () => {
  closeSettingsSidebar();
  openChangePasswordModal();
});

// Rendering
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderCatalog(frozen) {
  catalogGrid.innerHTML = '';
  CATALOG_ITEMS.forEach((item) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'catalog-item';
    btn.disabled = frozen;
    btn.innerHTML = `
      <span class="catalog-emoji">${item.emoji}</span>
      <span class="catalog-name">${escapeHtml(item.name)}</span>
      <span class="catalog-price">${fmtMoney(item.price)}</span>
    `;
    btn.addEventListener('click', () => addPurchase(item.name, item.price, item.category));
    catalogGrid.appendChild(btn);
  });
}

function toDayKey(tsOrDate) {
  const d = tsOrDate instanceof Date ? tsOrDate : new Date(tsOrDate);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const CATEGORY_COLORS = {
  Apparel: '#8b5cf6',
  Gear: '#06b6d4',
  Accessories: '#f59e0b',
  Spirit: '#ec4899',
  Custom: '#10b981'
};

function renderCategoryBreakdown(student) {
  const purchases = student.purchases || [];
  const totals = {};
  let grandTotal = 0;
  purchases.forEach((p) => {
    const cat = p.category || 'Custom';
    const price = Number(p.price || 0);
    totals[cat] = (totals[cat] || 0) + price;
    grandTotal += price;
  });

  studentTotalSpentBadge.textContent = `${fmtMoney(grandTotal)} total`;
  categoryBarEl.innerHTML = '';
  categoryLegendEl.innerHTML = '';

  if (grandTotal <= 0) {
    categoryLegendEl.innerHTML = `<span class="muted-text">Add purchases to see your category breakdown.</span>`;
    return;
  }

  Object.entries(totals)
    .sort((a, b) => b[1] - a[1])
    .forEach(([cat, amt]) => {
      const pct = (amt / grandTotal) * 100;
      const color = CATEGORY_COLORS[cat] || '#64748b';

      const seg = document.createElement('div');
      seg.className = 'category-segment';
      seg.style.width = `${pct}%`;
      seg.style.backgroundColor = color;
      seg.title = `${cat}: ${fmtMoney(amt)} (${Math.round(pct)}%)`;
      categoryBarEl.appendChild(seg);

      const item = document.createElement('div');
      item.className = 'category-legend-item';
      item.innerHTML = `
        <span class="category-dot" style="background:${color}"></span>
        <span>${escapeHtml(cat)} ${fmtMoney(amt)}</span>
      `;
      categoryLegendEl.appendChild(item);
    });
}

function renderSpendingCalendar(gridEl, monthLabelEl, year, month, student, options = {}) {
  const purchases = student.purchases || [];
  const dayTotals = {};
  purchases.forEach((p) => {
    const k = toDayKey(p.timestamp);
    dayTotals[k] = (dayTotals[k] || 0) + Number(p.price || 0);
  });

  const monthDate = new Date(year, month, 1);
  monthLabelEl.textContent = monthDate.toLocaleString([], { month: 'long', year: 'numeric' });

  const firstDayOfWeek = monthDate.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayKey = toDayKey(new Date());
  const dailyLimit = Number(student.dailyBudget || 0);
  const warnPct = Number(student.warnThresholdPct || 80);

  gridEl.innerHTML = '';
  for (let i = 0; i < firstDayOfWeek; i++) {
    const emptyCell = document.createElement('div');
    emptyCell.className = 'cal-day cal-empty';
    gridEl.appendChild(emptyCell);
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const spent = dayTotals[key] || 0;
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'cal-day';

    if (spent > 0) {
      if (dailyLimit > 0 && spent > dailyLimit) {
        cell.classList.add('cal-over');
      } else if (dailyLimit > 0 && (spent / dailyLimit) * 100 >= warnPct) {
        cell.classList.add('cal-warn');
      } else {
        cell.classList.add('cal-has-spend');
      }
    }
    if (key === todayKey) cell.classList.add('cal-today');
    if (options.selectedDayKey === key) cell.classList.add('cal-selected');

    const amtLabel = spent > 0 ? `$${spent % 1 === 0 ? spent.toFixed(0) : spent.toFixed(2)}` : '—';
    cell.innerHTML = `
      <span class="cal-day-num">${d}</span>
      <span class="cal-day-amt">${amtLabel}</span>
    `;
    cell.title = spent > 0 ? `${key}: ${fmtMoney(spent)} spent` : `${key}: $0.00`;

    if (options.onSelectDay) {
      cell.addEventListener('click', () => options.onSelectDay(key));
    } else {
      cell.style.cursor = 'default';
    }
    gridEl.appendChild(cell);
  }
}

function renderHistoryList(ulEl, student, canDelete, customList = null) {
  const purchases = customList !== null ? customList : (student.purchases || []);
  if (purchases.length === 0) {
    ulEl.innerHTML = `<li class="empty-state">${customList !== null ? 'No matching purchases.' : 'No spirit store purchases yet.'}</li>`;
    return;
  }
  ulEl.innerHTML = '';
  purchases.forEach((p) => {
    const li = document.createElement('li');
    li.className = 'history-item';
    li.innerHTML = `
      <div class="history-info">
        <span class="history-name">${escapeHtml(p.item)}</span>
        <span class="history-meta">${escapeHtml(p.category || 'Item')} • ${fmtTime(p.timestamp)}</span>
      </div>
      <div class="history-right">
        <span class="history-price">${fmtMoney(p.price)}</span>
        ${canDelete ? `<button class="icon-btn" title="Remove purchase" aria-label="Remove">✕</button>` : ''}
      </div>
    `;
    if (canDelete) {
      li.querySelector('.icon-btn').addEventListener('click', () => removePurchase(student.id, p.id));
    }
    ulEl.appendChild(li);
  });
}

function updateGauge(remEl, spentEl, limitEl, barEl, ringEl, pctEl, bucket) {
  const colorMap = {
    safe: 'var(--green)',
    warn: 'var(--amber)',
    over: 'var(--red)',
    frozen: '#3b82f6'
  };
  const clampedPct = Math.min(100, Math.max(0, bucket.pct));
  const activeColor = colorMap[bucket.level];

  remEl.textContent = fmtMoney(bucket.remaining);
  remEl.classList.toggle('over', bucket.remaining < 0);
  spentEl.textContent = fmtMoney(bucket.spent);
  limitEl.textContent = fmtMoney(bucket.limit);
  pctEl.textContent = `${bucket.pct}%`;

  barEl.style.width = `${clampedPct}%`;
  barEl.style.backgroundColor = activeColor;

  const circumference = 263.89;
  ringEl.style.strokeDashoffset = circumference - (clampedPct / 100) * circumference;
  ringEl.style.stroke = activeColor;
}

function renderStudentView() {
  myStudentIds = myStudentIds.filter((id) => Boolean(appState.students?.[id]));
  localStorage.setItem(MY_STUDENTS_KEY, JSON.stringify(myStudentIds));
  const students = myStudentIds.map((id) => appState.students[id]).filter(Boolean);
  const hasStudents = students.length > 0;

  studentEmptyOnboarding.classList.toggle('hidden', hasStudents);
  studentDashboard.classList.toggle('hidden', !hasStudents);
  if (!hasStudents) return;

  if (!myActiveStudentId || !myStudentIds.includes(myActiveStudentId) || !appState.students[myActiveStudentId]) {
    myActiveStudentId = students[0].id;
    localStorage.setItem(ACTIVE_STUDENT_KEY, myActiveStudentId);
  }

  studentActiveSelect.innerHTML = '';
  students.forEach((s) => {
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.textContent = `${s.name} (${s.grade})`;
    if (s.id === myActiveStudentId) opt.selected = true;
    studentActiveSelect.appendChild(opt);
  });

  const student = getActiveStudent();
  if (!student) return;

  if (codeRevealSecondsLeft > 0) {
    studentShareCodeEl.textContent = student.shareCode;
    studentShareCodeEl.classList.remove('masked');
  } else {
    studentShareCodeEl.textContent = '••••••';
    studentShareCodeEl.classList.add('masked');
  }

  const stats = getStudentStats(student);

  updateGauge(
    studentDailyRemaining,
    studentDailySpent,
    studentDailyLimit,
    studentDailyBar,
    dailyRingProgress,
    dailyRingPct,
    stats.daily
  );

  updateGauge(
    studentMonthlyRemaining,
    studentMonthlySpent,
    studentMonthlyLimit,
    studentMonthlyBar,
    monthlyRingProgress,
    monthlyRingPct,
    stats.monthly
  );

  studentWarnAtEl.textContent = `${stats.warnPct}%`;

  studentStatusPill.className = `status-pill status-${stats.needsBudget && !student.frozen ? 'warn' : stats.level}`;
  studentStatusPill.textContent =
    stats.level === 'frozen'
      ? '❄️ Spending Frozen'
      : stats.needsBudget
      ? '⏳ Waiting for Parent'
      : stats.level === 'over'
      ? '🚨 Over Budget'
      : stats.level === 'warn'
      ? '⚠️ Getting Close'
      : '✅ On Track';

  if (stats.level === 'frozen') {
    alertBanner.className = 'alert-banner frozen';
    alertBannerIcon.textContent = '❄️';
    alertBannerTitle.textContent = 'Spending paused by Parent';
    alertBannerMsg.textContent = 'Your parent temporarily froze Spirit Store purchases.';
  } else if (stats.needsBudget) {
    alertBanner.className = 'alert-banner warn';
    alertBannerIcon.textContent = '⏳';
    alertBannerTitle.textContent = 'Waiting for Parent Budget';
    alertBannerMsg.textContent = 'Click Unhide (10s) above and share your 6-digit code with a parent so they can set your budgets.';
  } else if (stats.level === 'over') {
    const overParts = [];
    if (stats.daily.level === 'over') overParts.push(`Daily (${fmtMoney(Math.abs(stats.daily.remaining))} over)`);
    if (stats.monthly.level === 'over') overParts.push(`Monthly (${fmtMoney(Math.abs(stats.monthly.remaining))} over)`);
    alertBanner.className = 'alert-banner over';
    alertBannerIcon.textContent = '🚨';
    alertBannerTitle.textContent = 'You went over your Spirit Store budget!';
    alertBannerMsg.textContent = overParts.join(' • ');
  } else if (stats.level === 'warn') {
    const warnParts = [];
    if (stats.daily.level === 'warn') warnParts.push(`Daily: ${fmtMoney(stats.daily.remaining)} left (${stats.daily.pct}%)`);
    if (stats.monthly.level === 'warn') warnParts.push(`Monthly: ${fmtMoney(stats.monthly.remaining)} left (${stats.monthly.pct}%)`);
    alertBanner.className = 'alert-banner warn';
    alertBannerIcon.textContent = '⚠️';
    alertBannerTitle.textContent = 'Heads up — you are close to your budget!';
    alertBannerMsg.textContent = warnParts.join(' • ');
  } else {
    alertBanner.className = 'alert-banner hidden';
  }

  const purchaseBlocked = Boolean(student.frozen || stats.needsBudget);
  customAddBtn.disabled = purchaseBlocked;
  renderCatalog(purchaseBlocked);
  renderCategoryBreakdown(student);

  calendarClearDayBtn.classList.toggle('hidden', !selectedCalendarDayKey);
  renderSpendingCalendar(studentCalendarGrid, calendarMonthLabel, studentCalYear, studentCalMonth, student, {
    selectedDayKey: selectedCalendarDayKey,
    onSelectDay: (dayKey) => {
      selectedCalendarDayKey = selectedCalendarDayKey === dayKey ? null : dayKey;
      renderStudentView();
    }
  });
  renderCalendarDayDetails(studentCalDayDetails, student, selectedCalendarDayKey);

  const allPurchases = student.purchases || [];
  const q = historySearchQuery.trim().toLowerCase();
  const filteredPurchases = allPurchases.filter((p) => {
    if (selectedCalendarDayKey && toDayKey(p.timestamp) !== selectedCalendarDayKey) return false;
    if (!selectedCalendarDayKey) {
      if (historyRangeFilter === 'today' && !isSameDay(p.timestamp)) return false;
      if (historyRangeFilter === 'month' && !isSameMonth(p.timestamp)) return false;
    }
    if (q && !String(p.item).toLowerCase().includes(q) && !String(p.category || '').toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });

  studentPurchaseCount.textContent = selectedCalendarDayKey
    ? `${filteredPurchases.length} on ${selectedCalendarDayKey}`
    : `${filteredPurchases.length} items`;
  renderHistoryList(studentHistoryList, student, false, filteredPurchases);
}

function renderCalendarDayDetails(containerEl, student, dayKey) {
  if (!dayKey) {
    containerEl.innerHTML = `<span class="muted-text">Tap any date to see what was bought that day.</span>`;
    return;
  }
  const items = (student.purchases || []).filter((p) => toDayKey(p.timestamp) === dayKey);
  const total = items.reduce((sum, p) => sum + Number(p.price || 0), 0);
  const [y, m, d] = dayKey.split('-').map(Number);
  const prettyDate = new Date(y, m - 1, d).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
  if (items.length === 0) {
    containerEl.innerHTML = `<div class="cal-day-details-title"><span>${prettyDate}</span><span>$0.00</span></div><div class="muted-text">Nothing bought on this date.</div>`;
    return;
  }
  containerEl.innerHTML = `
    <div class="cal-day-details-title">
      <span>${prettyDate} (${items.length} ${items.length === 1 ? 'item' : 'items'})</span>
      <span>${fmtMoney(total)}</span>
    </div>
    <ul class="cal-day-details-list">
      ${items.map((p) => `<li class="cal-day-details-item"><span>${escapeHtml(p.item)}</span><span>${fmtMoney(p.price)}</span></li>`).join('')}
    </ul>
  `;
}

function renderParentView() {
  const hasPassword = Boolean(appState.parentCode && String(appState.parentCode).trim());
  parentActiveCodeDisplay.textContent = hasPassword ? appState.parentCode : 'Not Set';

  if (!parentUnlocked) {
    if (!hasPassword) {
      parentLockTitle.textContent = 'Create Your Parent Password';
      parentLockDesc.textContent = 'Set a password now so only you can switch from Kid Mode back into Adult / Parent Mode.';
      parentCodeInput.placeholder = 'Create password (min 3 chars)';
      parentLockSubmitBtn.textContent = 'Set Password & Enter Adult Mode';
    } else {
      parentLockTitle.textContent = 'Adult / Parent Password Required';
      parentLockDesc.textContent = 'Enter the password set by your parent to switch into Adult / Parent Mode.';
      parentCodeInput.placeholder = 'Enter parent password';
      parentLockSubmitBtn.textContent = 'Unlock Adult Mode';
    }
  }

  parentLockScreen.classList.toggle('hidden', parentUnlocked);
  parentDashboard.classList.toggle('hidden', !parentUnlocked);
  if (!parentUnlocked) return;

  // Clean up any linked IDs that no longer exist
  linkedStudentIds = linkedStudentIds.filter((id) => Boolean(appState.students?.[id]));
  localStorage.setItem(LINKED_STUDENTS_KEY, JSON.stringify(linkedStudentIds));

  const linkedStudents = linkedStudentIds.map((id) => appState.students[id]).filter(Boolean);
  parentNoStudents.classList.toggle('hidden', linkedStudents.length > 0);
  parentStudentsGrid.classList.toggle('hidden', linkedStudents.length === 0);

  if (linkedStudents.length === 0) {
    parentEditorCard.classList.add('hidden');
    return;
  }

  if (!selectedParentStudentId || !linkedStudentIds.includes(selectedParentStudentId)) {
    selectedParentStudentId = linkedStudents[0].id;
  }

  const colorFor = (lvl) =>
    lvl === 'over' ? 'var(--red)' : lvl === 'warn' ? 'var(--amber)' : lvl === 'frozen' ? '#3b82f6' : 'var(--green)';

  parentStudentsGrid.innerHTML = '';
  linkedStudents.forEach((s) => {
    const stats = getStudentStats(s);
    const dPct = Math.min(100, Math.max(0, stats.daily.pct));
    const mPct = Math.min(100, Math.max(0, stats.monthly.pct));

    const card = document.createElement('button');
    card.type = 'button';
    card.className = `student-mini-card ${s.id === selectedParentStudentId ? 'selected' : ''}`;
    card.innerHTML = `
      <div class="mini-card-top">
        <div>
          <div class="mini-card-name">${escapeHtml(s.name)}</div>
          <div class="mini-card-grade">${escapeHtml(s.grade)}</div>
        </div>
        <span class="status-pill status-${stats.level}" style="font-size:0.72rem;padding:3px 9px">
          ${stats.level === 'frozen' ? 'Frozen' : stats.level === 'over' ? 'Over' : stats.level === 'warn' ? 'Close' : 'OK'}
        </span>
      </div>
      <div class="mini-budget-row">
        <div class="mini-card-amounts">Daily: ${fmtMoney(stats.daily.spent)} / ${fmtMoney(stats.daily.limit)}</div>
        <div class="mini-progress-track">
          <div class="mini-progress-fill" style="width:${dPct}%;background:${colorFor(stats.daily.level)}"></div>
        </div>
      </div>
      <div class="mini-budget-row">
        <div class="mini-card-amounts">Monthly: ${fmtMoney(stats.monthly.spent)} / ${fmtMoney(stats.monthly.limit)}</div>
        <div class="mini-progress-track">
          <div class="mini-progress-fill" style="width:${mPct}%;background:${colorFor(stats.monthly.level)}"></div>
        </div>
      </div>
    `;
    card.addEventListener('click', () => {
      selectedParentStudentId = s.id;
      renderParentView();
    });
    parentStudentsGrid.appendChild(card);
  });

  const selected = normalizeStudent(appState.students[selectedParentStudentId]);
  parentEditorCard.classList.toggle('hidden', !selected);
  if (!selected) return;

  editorStudentName.textContent = `Editing ${selected.name}'s Budgets`;
  editDailyBudgetInput.value = Number(selected.dailyBudget).toFixed(2);
  editMonthlyBudgetInput.value = Number(selected.monthlyBudget).toFixed(2);
  editThresholdInput.value = selected.warnThresholdPct;

  editorFreezeBtn.classList.toggle('frozen', !!selected.frozen);
  editorFreezeBtn.textContent = selected.frozen ? '☀️ Unfreeze Spending' : '❄️ Freeze Spending';

  parentCalendarClearDayBtn.classList.toggle('hidden', !selectedParentCalendarDayKey);
  renderSpendingCalendar(parentCalendarGrid, parentCalendarMonthLabel, parentCalYear, parentCalMonth, selected, {
    selectedDayKey: selectedParentCalendarDayKey,
    onSelectDay: (dayKey) => {
      selectedParentCalendarDayKey = selectedParentCalendarDayKey === dayKey ? null : dayKey;
      renderParentView();
    }
  });
  renderCalendarDayDetails(parentCalDayDetails, selected, selectedParentCalendarDayKey);

  const parentPurchases = selected.purchases || [];
  const filteredParentPurchases = selectedParentCalendarDayKey
    ? parentPurchases.filter((p) => toDayKey(p.timestamp) === selectedParentCalendarDayKey)
    : parentPurchases;
  parentPurchaseCount.textContent = selectedParentCalendarDayKey
    ? `${filteredParentPurchases.length} on ${selectedParentCalendarDayKey}`
    : `${filteredParentPurchases.length} items`;
  renderHistoryList(parentHistoryList, selected, true, filteredParentPurchases);
}

function addSuggestion(text, authorLabel) {
  const clean = String(text || '').trim();
  if (!clean) return;
  const next = [
    {
      id: 'sug-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      text: clean,
      author: authorLabel,
      timestamp: Date.now()
    },
    ...(appState.suggestions || [])
  ];
  pushState({ ...appState, suggestions: next });
  showToast('💡 Suggestion Sent!', 'Thanks for sharing your idea.', 'success');
}

function removeSuggestion(id) {
  pushState({
    ...appState,
    suggestions: (appState.suggestions || []).filter((s) => s.id !== id)
  });
}

studentSuggestionForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const activeStu = getActiveStudent();
  const author = activeStu ? `${activeStu.name} (Kid)` : 'Kid / Student';
  addSuggestion(studentSuggestionInput.value, author);
  studentSuggestionInput.value = '';
});

parentSuggestionForm.addEventListener('submit', (e) => {
  e.preventDefault();
  addSuggestion(parentSuggestionInput.value, 'Parent / Adult');
  parentSuggestionInput.value = '';
});

function renderDevView() {
  const hasDevPass = Boolean(appState.devCode && String(appState.devCode).trim());
  if (!devUnlocked) {
    if (!hasDevPass) {
      devLockTitle.textContent = 'Set Developer Password';
      devLockDesc.textContent = 'Create a private password so only you can view all submitted suggestions.';
      devCodeInput.placeholder = 'Create dev password (min 3 chars)';
      devLockSubmitBtn.textContent = 'Set Password & Open Dev Mode';
    } else {
      devLockTitle.textContent = 'Developer Mode';
      devLockDesc.textContent = 'Enter your developer password to view all submitted suggestions.';
      devCodeInput.placeholder = 'Enter dev password';
      devLockSubmitBtn.textContent = 'Unlock Dev Mode';
    }
  }
  devLockScreen.classList.toggle('hidden', devUnlocked);
  devDashboard.classList.toggle('hidden', !devUnlocked);
  if (!devUnlocked) return;

  const list = appState.suggestions || [];
  devSuggestionCount.textContent = `${list.length} ${list.length === 1 ? 'idea' : 'ideas'}`;
  if (list.length === 0) {
    devSuggestionList.innerHTML = `<li class="empty-state">No suggestions submitted yet.</li>`;
    return;
  }
  devSuggestionList.innerHTML = '';
  list.forEach((s) => {
    const li = document.createElement('li');
    li.className = 'history-item';
    li.innerHTML = `
      <div class="history-info">
        <span class="history-name">${escapeHtml(s.text)}</span>
        <span class="history-meta">${escapeHtml(s.author || 'User')} • ${fmtTime(s.timestamp)}</span>
      </div>
      <button class="icon-btn" title="Remove suggestion" aria-label="Remove">✕</button>
    `;
    li.querySelector('.icon-btn').addEventListener('click', () => removeSuggestion(s.id));
    devSuggestionList.appendChild(li);
  });
}

function renderStoreView() {
  const hasStorePass = Boolean(appState.storeCode && String(appState.storeCode).trim());
  if (!storeUnlocked) {
    if (!hasStorePass) {
      storeLockTitle.textContent = 'Set Spirit Store Password';
      storeLockDesc.textContent = 'Create a staff password so the Spirit Store Lady can access every kid\'s account.';
      storeCodeInput.placeholder = 'Create store password (min 3 chars)';
      storeLockSubmitBtn.textContent = 'Set Password & Enter Store Mode';
    } else {
      storeLockTitle.textContent = 'Spirit Store Lady Mode';
      storeLockDesc.textContent = 'Enter the Spirit Store staff password to add items to any kid\'s account.';
      storeCodeInput.placeholder = 'Enter store password';
      storeLockSubmitBtn.textContent = 'Unlock Store Mode';
    }
  }
  storeLockScreen.classList.toggle('hidden', storeUnlocked);
  storeDashboard.classList.toggle('hidden', !storeUnlocked);
  if (!storeUnlocked) return;

  const allStudents = Object.values(appState.students || {}).map(normalizeStudent);
  const q = storeSearchQuery.trim().toLowerCase();
  const matching = q
    ? allStudents.filter((s) => s.name.toLowerCase().includes(q) || (s.grade || '').toLowerCase().includes(q))
    : allStudents;

  storeStudentCount.textContent = `${allStudents.length} ${allStudents.length === 1 ? 'kid' : 'kids'}`;
  storeStudentsGrid.innerHTML = '';

  if (matching.length === 0) {
    storeStudentsGrid.innerHTML = `<div class="muted-text" style="padding:12px">No matching students found.</div>`;
    storeCheckoutCard.classList.add('hidden');
    return;
  }

  if (!selectedStoreStudentId || !appState.students?.[selectedStoreStudentId]) {
    selectedStoreStudentId = matching[0].id;
  }

  const colorFor = (lvl) =>
    lvl === 'over' ? 'var(--red)' : lvl === 'warn' ? 'var(--amber)' : lvl === 'frozen' ? '#3b82f6' : 'var(--green)';

  matching.forEach((s) => {
    const stats = getStudentStats(s);
    const dPct = Math.min(100, Math.max(0, stats.daily.pct));
    const mPct = Math.min(100, Math.max(0, stats.monthly.pct));
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `student-mini-card ${s.id === selectedStoreStudentId ? 'selected' : ''}`;
    card.innerHTML = `
      <div class="mini-card-top">
        <div>
          <div class="mini-card-name">${escapeHtml(s.name)}</div>
          <div class="mini-card-grade">${escapeHtml(s.grade)}</div>
        </div>
        <span class="status-pill status-${stats.level}" style="font-size:0.72rem;padding:3px 9px">
          ${stats.level === 'frozen' ? 'Frozen' : stats.level === 'over' ? 'Over' : stats.level === 'warn' ? 'Close' : 'OK'}
        </span>
      </div>
      <div class="mini-budget-row">
        <div class="mini-card-amounts">Daily: ${fmtMoney(stats.daily.spent)} / ${fmtMoney(stats.daily.limit)}</div>
        <div class="mini-progress-track">
          <div class="mini-progress-fill" style="width:${dPct}%;background:${colorFor(stats.daily.level)}"></div>
        </div>
      </div>
      <div class="mini-budget-row">
        <div class="mini-card-amounts">Monthly: ${fmtMoney(stats.monthly.spent)} / ${fmtMoney(stats.monthly.limit)}</div>
        <div class="mini-progress-track">
          <div class="mini-progress-fill" style="width:${mPct}%;background:${colorFor(stats.monthly.level)}"></div>
        </div>
      </div>
    `;
    card.addEventListener('click', () => {
      selectedStoreStudentId = s.id;
      renderStoreView();
    });
    storeStudentsGrid.appendChild(card);
  });

  const selected = normalizeStudent(appState.students[selectedStoreStudentId]);
  storeCheckoutCard.classList.toggle('hidden', !selected);
  if (!selected) return;

  const sStats = getStudentStats(selected);
  storeSelectedName.textContent = `${selected.name} (${selected.grade})`;
  storeSelectedStatus.className = `status-pill status-${sStats.level}`;
  storeSelectedStatus.textContent = sStats.level === 'frozen' ? '❄️ Frozen' : sStats.level === 'over' ? '🚨 Over' : sStats.level === 'warn' ? '⚠️ Close' : '✅ OK';
  storeSelectedBudgets.textContent = `Daily Left: ${fmtMoney(sStats.daily.remaining)} (of ${fmtMoney(sStats.daily.limit)}) • Monthly Left: ${fmtMoney(sStats.monthly.remaining)} (of ${fmtMoney(sStats.monthly.limit)})`;

  storeCustomAddBtn.disabled = !!selected.frozen;
  storeCatalogGrid.innerHTML = '';
  CATALOG_ITEMS.forEach((item) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'catalog-item';
    btn.disabled = !!selected.frozen;
    btn.innerHTML = `
      <span class="catalog-emoji">${item.emoji}</span>
      <span class="catalog-name">${escapeHtml(item.name)}</span>
      <span class="catalog-price">${fmtMoney(item.price)}</span>
    `;
    btn.addEventListener('click', () => addPurchaseForStudent(selected.id, item.name, item.price, item.category));
    storeCatalogGrid.appendChild(btn);
  });

  const purchases = selected.purchases || [];
  storeHistoryCount.textContent = `${purchases.length} items`;
  renderHistoryList(storeHistoryList, selected, false, purchases);
}

function render() {
  if (!appState) return;
  const unlockedAdult = currentRole === 'parent' && parentUnlocked;
  sidebarChangeCodeBtn.classList.toggle('hidden', !unlockedAdult);
  sidebarPasswordStatus.textContent = unlockedAdult
    ? 'You are in Adult Mode. You can update the parent password below.'
    : 'Required when switching from Kid Mode to Adult Mode.';

  const isKidDevice = setupDone && welcomeRole === 'student';
  roleSwitchWrap.classList.toggle('hidden', devModeActive || storeModeActive || !setupDone || isKidDevice);
  sidebarRoleParentBtn.classList.toggle('hidden', isKidDevice);
  if (topbarStoreBtn) {
    topbarStoreBtn.classList.toggle('active', storeModeActive);
  }
  roleStudentBtn.classList.toggle('active', !storeModeActive && !devModeActive && currentRole === 'student');
  roleParentBtn.classList.toggle('active', !storeModeActive && !devModeActive && currentRole === 'parent');

  if (storeModeActive) {
    welcomeSetupScreen.classList.add('hidden');
    welcomeSetupScreen.classList.remove('active');
    studentView.classList.remove('active');
    parentView.classList.remove('active');
    devView.classList.remove('active');
    storeView.classList.add('active');
    renderStoreView();
    return;
  }
  storeView.classList.remove('active');

  if (devModeActive) {
    welcomeSetupScreen.classList.add('hidden');
    welcomeSetupScreen.classList.remove('active');
    studentView.classList.remove('active');
    parentView.classList.remove('active');
    devView.classList.add('active');
    renderDevView();
    return;
  }
  devView.classList.remove('active');

  if (!setupDone) {
    welcomeSetupScreen.classList.remove('hidden');
    welcomeSetupScreen.classList.add('active');
    studentView.classList.remove('active');
    parentView.classList.remove('active');
    updateWelcomeRoleUI();
    return;
  }

  welcomeSetupScreen.classList.add('hidden');
  welcomeSetupScreen.classList.remove('active');
  const isParent = currentRole === 'parent';
  studentView.classList.toggle('active', !isParent);
  parentView.classList.toggle('active', isParent);

  const sugCount = (appState.suggestions || []).length;
  studentSuggestionCount.textContent = `${sugCount} sent`;
  parentSuggestionCount.textContent = `${sugCount} sent`;

  if (currentRole === 'student') {
    renderStudentView();
  } else {
    renderParentView();
  }
}

// Init
updateNotifButton();
initSync();
setRole(currentRole, false);
