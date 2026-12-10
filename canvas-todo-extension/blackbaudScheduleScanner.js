// blackbaudScheduleScanner.js — Scans My Pinecrest / Blackbaud Student: My Day -> Schedule
(async function scanBlackbaudSchedule() {
  const origin = window.location.origin;
  const host = window.location.hostname;

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function clean(str) {
    return (str || "").replace(/\s+/g, " ").trim();
  }

  function isBlackbaudPage() {
    const html = document.documentElement.innerHTML;
    return (
      host.includes("myschoolapp.com") ||
      host.includes("blackbaud") ||
      html.includes("Blackbaud") ||
      html.includes("myschoolapp") ||
      Boolean(document.querySelector("#site-nav, .bb-page-content, [data-bb-app]"))
    );
  }

  if (!isBlackbaudPage()) {
    return {
      ok: false,
      error: "No open My Pinecrest / Blackbaud tab found."
    };
  }

  // 1. Navigate to #studentmyday/schedule if not already there
  if (!window.location.hash.toLowerCase().includes("schedule")) {
    const schedTab = Array.from(document.querySelectorAll("a, button, li")).find((el) => {
      const t = clean(el.textContent).toLowerCase();
      const href = (el.getAttribute("href") || "").toLowerCase();
      return t === "schedule" || href.includes("studentmyday/schedule");
    });
    if (schedTab) {
      schedTab.click();
    } else {
      window.location.hash = "#studentmyday/schedule";
    }
    for (let i = 0; i < 24; i++) {
      await sleep(180);
      const txt = clean(document.body.textContent).toLowerCase();
      if (
        txt.includes("my day") &&
        (document.querySelector("table tr, .schedule-list, [class*='schedule'], [data-bb-schedule]") ||
          /\d{1,2}:\d{2}\s*(am|pm)/i.test(txt))
      ) {
        break;
      }
    }
    await sleep(400);
  }

  // 2. Try Blackbaud's MyDay schedule API first
  const items = [];
  try {
    const today = new Date();
    const mm = today.getMonth() + 1;
    const dd = today.getDate();
    const yyyy = today.getFullYear();
    const dateParam = `${mm}/${dd}/${yyyy}`;
    const apiUrl = `${origin}/api/schedule/MyDayCalendarStudentList/?scheduleDate=${encodeURIComponent(dateParam)}&personaId=2`;
    const res = await fetch(apiUrl, { credentials: "include", headers: { Accept: "application/json" } });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        for (const row of data) {
          const course = clean(row.CourseTitle || row.Title || row.GroupName || "");
          if (!course) continue;
          const start = clean(row.MyDayStartTime || row.StartTime || "");
          const end = clean(row.MyDayEndTime || row.EndTime || "");
          const timeStr = start && end ? `${start} - ${end}` : start || clean(row.Block || "");
          const teacher = clean(row.Contact || row.FacultyName || row.Teacher || "");
          const room = clean(row.RoomNumber || row.Room || row.Location || "");
          const block = clean(row.Block || row.Period || "");
          items.push({
            time: timeStr,
            start,
            end,
            block,
            course,
            teacher,
            room
          });
        }
      }
    }
  } catch (_) {
    // Fall back to DOM scraping
  }

  // 3. DOM scraping fallback from #studentmyday/schedule
  if (items.length === 0) {
    const rows = Array.from(document.querySelectorAll("table tr, [role='row'], .schedule-row, [class*='schedule'] li, [class*='schedule'] .row, .list-group-item"));
    for (const row of rows) {
      const txt = clean(row.textContent);
      if (!txt || txt.length < 6 || txt.length > 320) continue;
      if (/^(time|block|course|teacher|room|schedule)/i.test(txt) && txt.length < 60) continue;

      const timeMatch = txt.match(/(\d{1,2}:\d{2}\s*(?:AM|PM)?\s*[-–]\s*\d{1,2}:\d{2}\s*(?:AM|PM)?|\d{1,2}:\d{2}\s*(?:AM|PM))/i);
      if (!timeMatch) continue;

      const cells = Array.from(row.querySelectorAll("td, [role='cell'], div, span")).filter((el) => el.children.length === 0);
      const parts = cells.map((c) => clean(c.textContent)).filter(Boolean);

      const timeStr = timeMatch[1];
      const timeParts = timeStr.split(/[-–]/).map((s) => s.trim());
      const start = timeParts[0] || "";
      const end = timeParts[1] || "";

      let course = "";
      let teacher = "";
      let room = "";
      let block = "";

      for (const p of parts) {
        if (p === timeStr || timeStr.includes(p)) continue;
        if (/^(block|period|per\.?)\s*\w+$/i.test(p) || /^\d{1,2}$/.test(p)) {
          if (!block) block = p;
          continue;
        }
        if (/^(rm|room)\b/i.test(p) || (/^[A-Z]?\d{2,4}[A-Z]?$/.test(p) && p.length <= 6)) {
          if (!room) room = p;
          continue;
        }
        if (!course) {
          course = p;
        } else if (!teacher && !p.includes("%")) {
          teacher = p;
        } else if (!room) {
          room = p;
        }
      }

      if (!course) {
        course = clean(txt.replace(timeStr, "").split(/\s{2,}|\|/)[0]);
      }

      if (course && !items.some((i) => i.course === course && i.time === timeStr)) {
        items.push({ time: timeStr, start, end, block, course, teacher, room });
      }
    }
  }

  return {
    ok: true,
    site: host,
    scannedAt: new Date().toISOString(),
    dateLabel: new Date().toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" }),
    items
  };
})();
