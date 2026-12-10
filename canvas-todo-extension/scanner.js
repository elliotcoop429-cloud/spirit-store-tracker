// scanner.js — Runs inside the active Canvas tab via chrome.scripting.executeScript
// Uses Canvas's same-origin REST API (authenticated via the user's browser session)
// and falls back to DOM scraping if API endpoints are restricted.

(async function scanCanvasPage() {
  const origin = window.location.origin;
  const pathname = window.location.pathname;
  const now = new Date();

  const CLASSWORK_KEYWORDS = [
    "classwork", "class work", "in-class", "in class",
    "bell ringer", "warm-up", "warmup", "exit ticket", "activity",
    "worksheet", "participation", "attendance", "group work",
    "discussion", "notes", "lecture", "do now"
  ];

  const QUIZ_KEYWORDS = [
    "quiz", "exam", "test", "midterm", "final", "assessment"
  ];

  function categorizeItem(title = "", groupName = "", type = "") {
    const text = `${title} ${groupName}`.toLowerCase().trim();

    if (/^cw[\s:_-]/.test(text) || /\bcw\b/.test(text) || CLASSWORK_KEYWORDS.some((kw) => text.includes(kw))) {
      return "classwork";
    }
    if (type === "quiz" || QUIZ_KEYWORDS.some((kw) => text.includes(kw))) {
      return "quiz";
    }
    return "hw";
  }

  function isCanvasPage() {
    const html = document.documentElement.innerHTML;
    return (
      origin.includes("instructure.com") ||
      Boolean(document.querySelector("#application.ic-app")) ||
      Boolean(document.querySelector("meta[name='apple-itunes-app'][content*='480883488']")) ||
      html.includes("ENV =") ||
      html.includes("instructure")
    );
  }

  if (!isCanvasPage()) {
    return {
      ok: false,
      error: "This tab does not appear to be a Canvas LMS page. Open Canvas and try again."
    };
  }

  async function apiGet(path) {
    const res = await fetch(`${origin}${path}`, {
      credentials: "include",
      headers: { Accept: "application/json" }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  const itemsMap = new Map();

  function addItem(item) {
    if (!item || !item.id || !item.title) return;
    if (item.submitted) return;
    const existing = itemsMap.get(item.id);
    if (!existing) {
      itemsMap.set(item.id, item);
    } else if (!existing.dueAt && item.dueAt) {
      itemsMap.set(item.id, { ...existing, ...item });
    }
  }

  // 1. Fetch active courses map for clean course names
  const courseMap = new Map();
  try {
    const courses = await apiGet("/api/v1/courses?enrollment_state=active&per_page=50");
    if (Array.isArray(courses)) {
      for (const c of courses) {
        courseMap.set(String(c.id), c.name || c.course_code || `Course ${c.id}`);
      }
    }
  } catch (_) {
    // Ignore if courses endpoint is blocked
  }

  // 2. Canvas Planner API (best source for all pending HW, classwork, discussions, quizzes)
  let apiSucceeded = false;
  try {
    const start = new Date(now.getTime() - 21 * 86400000).toISOString();
    const end = new Date(now.getTime() + 45 * 86400000).toISOString();
    const planner = await apiGet(
      `/api/v1/planner/items?start_date=${encodeURIComponent(start)}&end_date=${encodeURIComponent(end)}&per_page=100`
    );

    if (Array.isArray(planner)) {
      apiSucceeded = true;
      for (const p of planner) {
        if (!["assignment", "quiz", "discussion_topic"].includes(p.plannable_type)) {
          continue;
        }
        const sub = p.submissions;
        const isSubmitted =
          sub &&
          (sub.submitted === true ||
            sub.graded === true ||
            sub.excused === true);
        if (isSubmitted) continue;

        const plannable = p.plannable || {};
        const title = plannable.title || "Untitled";
        const dueAt = plannable.due_at || p.plannable_date || null;
        const courseName =
          p.context_name ||
          courseMap.get(String(p.course_id)) ||
          "Course";
        const url = p.html_url
          ? p.html_url.startsWith("http")
            ? p.html_url
            : `${origin}${p.html_url}`
          : origin;

        addItem({
          id: `${p.plannable_type}_${p.plannable_id}`,
          title,
          courseName,
          dueAt,
          points: plannable.points_possible ?? null,
          category: categorizeItem(title, "", p.plannable_type),
          url,
          submitted: false
        });
      }
    }
  } catch (_) {
    // Fall through to To-Do / Course endpoints
  }

  // 3. Canvas To-Do API (catches anything in the official To-Do sidebar)
  try {
    const todos = await apiGet("/api/v1/users/self/todo?per_page=50");
    if (Array.isArray(todos)) {
      apiSucceeded = true;
      for (const t of todos) {
        const a = t.assignment;
        if (!a) continue;
        addItem({
          id: `assignment_${a.id}`,
          title: a.name || "Untitled",
          courseName: t.context_name || courseMap.get(String(a.course_id)) || "Course",
          dueAt: a.due_at || null,
          points: a.points_possible ?? null,
          category: categorizeItem(a.name, "", a.is_quiz_assignment ? "quiz" : "assignment"),
          url: t.html_url || a.html_url || origin,
          submitted: false
        });
      }
    }
  } catch (_) {
    // Ignore
  }

  // 4. If user is currently viewing a specific course (/courses/:id), scan its unsubmitted & upcoming assignments
  const courseMatch = pathname.match(/\/courses\/(\d+)/);
  if (courseMatch) {
    const courseId = courseMatch[1];
    try {
      const [unsubmitted, upcoming] = await Promise.all([
        apiGet(`/api/v1/courses/${courseId}/assignments?bucket=unsubmitted&per_page=50`).catch(() => []),
        apiGet(`/api/v1/courses/${courseId}/assignments?bucket=upcoming&per_page=50`).catch(() => [])
      ]);

      const combined = [...(Array.isArray(unsubmitted) ? unsubmitted : []), ...(Array.isArray(upcoming) ? upcoming : [])];
      if (combined.length > 0) apiSucceeded = true;

      for (const a of combined) {
        if (a.has_submitted_submissions) continue;
        addItem({
          id: `assignment_${a.id}`,
          title: a.name || "Untitled",
          courseName: courseMap.get(courseId) || `Course ${courseId}`,
          dueAt: a.due_at || null,
          points: a.points_possible ?? null,
          category: categorizeItem(a.name, "", a.is_quiz_assignment ? "quiz" : "assignment"),
          url: a.html_url || `${origin}/courses/${courseId}/assignments/${a.id}`,
          submitted: false
        });
      }
    } catch (_) {
      // Ignore
    }
  }

  // 5. DOM Scraping Fallback (if API returned nothing or is restricted)
  if (!apiSucceeded || itemsMap.size === 0) {
    document.querySelectorAll(".todo-list-item, .ToDoSidebarItem, .PlannerItem-styles__root").forEach((el) => {
      const link = el.querySelector("a");
      const title = link?.innerText?.trim() || el.querySelector(".todo-details__title, [class*='title']")?.innerText?.trim();
      if (!title) return;
      const course = el.querySelector(".todo-details__context, [class*='context']")?.innerText?.trim() || "Canvas";
      const dueText = el.querySelector(".todo-details__due, [class*='due'], time")?.innerText?.trim() || null;
      const stableId = `dom_todo_${course.slice(0, 15)}_${title.slice(0, 30)}`.replace(/\s+/g, "_");
      addItem({
        id: stableId,
        title,
        courseName: course,
        dueAt: dueText && Date.parse(dueText) ? new Date(dueText).toISOString() : null,
        dueLabel: dueText,
        points: null,
        category: categorizeItem(title, course, ""),
        url: link?.href || window.location.href,
        submitted: false
      });
    });

    document.querySelectorAll(".assignment .ig-row").forEach((row) => {
      const link = row.querySelector("a.ig-title");
      const title = link?.innerText?.trim();
      if (!title) return;
      const course = document.querySelector("#breadcrumbs li:nth-child(2)")?.innerText?.trim() || "Course";
      const dueText = row.querySelector(".assignment-date-due span[data-tooltip], .assignment-date-due")?.innerText?.trim() || null;
      const stableId = `dom_assign_${course.slice(0, 15)}_${title.slice(0, 30)}`.replace(/\s+/g, "_");
      addItem({
        id: stableId,
        title,
        courseName: course,
        dueAt: dueText && Date.parse(dueText) ? new Date(dueText).toISOString() : null,
        dueLabel: dueText,
        points: null,
        category: categorizeItem(title, "", ""),
        url: link?.href || window.location.href,
        submitted: false
      });
    });
  }

  const items = Array.from(itemsMap.values()).sort((a, b) => {
    if (!a.dueAt && !b.dueAt) return 0;
    if (!a.dueAt) return 1;
    if (!b.dueAt) return -1;
    return new Date(a.dueAt) - new Date(b.dueAt);
  });

  return {
    ok: true,
    site: window.location.hostname,
    origin,
    scannedAt: now.toISOString(),
    items
  };
})();
