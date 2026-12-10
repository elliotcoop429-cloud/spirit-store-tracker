// blackbaudDetailScanner.js — Fetches category breakdown & graded assignments for a specific course
// from an open My Pinecrest / Blackbaud tab (via Blackbaud API or See grade details modal DOM).

window.__scanBlackbaudCourseDetail = async function scanBlackbaudCourseDetail(targetCourseName) {
  const origin = window.location.origin;

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function clean(str) {
    return (str || "").replace(/\s+/g, " ").trim();
  }

  function cleanupBackdrops() {
    document.querySelectorAll(".modal-backdrop").forEach((el) => el.remove());
    document.body.classList.remove("modal-open");
    document.body.style.overflow = "";
    document.body.style.paddingRight = "";
  }

  // 1. Try Blackbaud's JSON APIs first
  try {
    const ctxRes = await fetch(`${origin}/api/webapp/context`, {
      credentials: "include",
      headers: { Accept: "application/json" }
    });
    if (ctxRes.ok) {
      const ctx = await ctxRes.json();
      const userId = ctx?.UserInfo?.UserId;
      const schoolYear = ctx?.CurrentSchoolYear?.SchoolYearLabel || "";
      if (userId) {
        const params = new URLSearchParams({
          userId: String(userId),
          schoolYearLabel: schoolYear,
          memberLevel: "3",
          persona: "2"
        });
        const coursesRes = await fetch(
          `${origin}/api/datadirect/ParentStudentUserCoursesGet?${params.toString()}`,
          { credentials: "include", headers: { Accept: "application/json" } }
        );
        if (coursesRes.ok) {
          const courses = await coursesRes.json();
          const targetLower = clean(targetCourseName).toLowerCase();
          const matched = (Array.isArray(courses) ? courses : []).find((c) => {
            const t = clean(c.coursetitle || c.sectionidentifier || c.CourseTitle || "").toLowerCase();
            return t && (t === targetLower || t.includes(targetLower) || targetLower.includes(t));
          });

          if (matched) {
            const sectionId = matched.leadsectionid || matched.sectionid || matched.SectionId;
            const mpId = matched.markingperiodid || matched.MarkingPeriodId || "";
            if (sectionId) {
              const assignUrl = `${origin}/api/datadirect/GradeBookPerformanceAssignmentStudentList/?sectionId=${encodeURIComponent(sectionId)}&markingPeriodId=${encodeURIComponent(mpId)}&studentUserId=${encodeURIComponent(userId)}`;
              const aRes = await fetch(assignUrl, {
                credentials: "include",
                headers: { Accept: "application/json" }
              });
              if (aRes.ok) {
                const rawList = await aRes.json();
                if (Array.isArray(rawList) && rawList.length > 0) {
                  const catMap = new Map();
                  for (const item of rawList) {
                    const catName = clean(item.AssignmentType || item.assignment_type || item.Category || "Assignments");
                    if (!catMap.has(catName)) {
                      catMap.set(catName, { name: catName, pct: "", earned: 0, possible: 0, assignments: [] });
                    }
                    const cat = catMap.get(catName);
                    const earned = parseFloat(item.Points ?? item.points ?? item.PointsEarned);
                    const possible = parseFloat(item.MaxPoints ?? item.max_points ?? item.PointsPossible);
                    if (!Number.isNaN(earned)) cat.earned += earned;
                    if (!Number.isNaN(possible)) cat.possible += possible;

                    const pct = !Number.isNaN(earned) && !Number.isNaN(possible) && possible > 0
                      ? `${Math.round((earned / possible) * 100)}%`
                      : clean(item.Grade || "");

                    cat.assignments.push({
                      title: clean(item.ShortDescription || item.AssignmentName || item.Title || "Assignment"),
                      date: clean(item.DateDue || item.DateAssigned || ""),
                      earned: Number.isNaN(earned) ? null : earned,
                      possible: Number.isNaN(possible) ? null : possible,
                      pct
                    });
                  }

                  const categories = Array.from(catMap.values()).map((c) => ({
                    ...c,
                    pct: c.possible > 0 ? `${Math.round((c.earned / c.possible) * 100)}%` : ""
                  }));
                  return { ok: true, source: "api", categories };
                }
              }
            }
          }
        }
      }
    }
  } catch (_) {
    // Fall back to DOM modal automation
  }

  // 2. DOM Automation Fallback: click "See grade details" on the matching course row
  cleanupBackdrops();

  const buttons = Array.from(document.querySelectorAll("a, button")).filter((el) => {
    const t = clean(el.textContent).toLowerCase();
    return t === "see grade details" || t === "see course details";
  });

  const targetLower = clean(targetCourseName).toLowerCase();
  let targetBtn = null;

  for (const btn of buttons) {
    let row = btn.parentElement;
    while (row && row !== document.body) {
      const txt = clean(row.textContent).toLowerCase();
      if (txt.includes("read course description") || txt.includes("assignments")) {
        if (txt.includes(targetLower)) {
          targetBtn = btn;
        }
        break;
      }
      row = row.parentElement;
    }
    if (targetBtn) break;
  }

  if (!targetBtn) {
    return {
      ok: false,
      error: `Could not find "${targetCourseName}" on the open Blackbaud Progress page.`
    };
  }

  targetBtn.scrollIntoView({ block: "center" });
  targetBtn.click();

  function getSearchDocs() {
    const docs = [document];
    for (const ifr of document.querySelectorAll("iframe")) {
      try {
        if (ifr.contentDocument) docs.push(ifr.contentDocument);
      } catch (_) {}
    }
    return docs;
  }

  function isElVisible(el) {
    if (!el) return false;
    const st = window.getComputedStyle(el);
    if (st.display === "none" || st.visibility === "hidden" || st.opacity === "0") return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 50 && rect.height > 50;
  }

  function findVisibleModal() {
    for (const doc of getSearchDocs()) {
      const known = Array.from(doc.querySelectorAll(".modal, [role='dialog'], .bb-dialog, .sky-modal, .modal-dialog, .modal-content"));
      for (const d of known) {
        if (!isElVisible(d)) continue;
        const txt = clean(d.textContent).toLowerCase();
        if (txt.includes("grade detail") || txt.includes("assignment type breakdown")) {
          return d;
        }
      }
      let best = null;
      for (const d of doc.querySelectorAll("div, section, article, main")) {
        if (!isElVisible(d)) continue;
        const txt = clean(d.textContent).toLowerCase();
        if (txt.includes("assignment type breakdown") && txt.includes("grade detail") && txt.length < 50000) {
          if (!best || d.textContent.length < best.textContent.length) {
            best = d;
          }
        }
      }
      if (best) return best;
    }
    return null;
  }

  let modal = null;
  for (let i = 0; i < 25; i++) {
    await sleep(150);
    modal = findVisibleModal();
    if (modal) break;
  }

  if (!modal) {
    const bodyTxt = clean(document.body.textContent).toLowerCase();
    const modalCount = document.querySelectorAll(".modal, [role='dialog']").length;
    const iframeCount = document.querySelectorAll("iframe").length;
    return {
      ok: false,
      error: `Blackbaud grade detail modal did not open (modals:${modalCount}, iframes:${iframeCount}, hasText:${bodyTxt.includes("grade detail")}).`
    };
  }

  await sleep(250);

  const CATEGORY_WORDS = ["assessment", "classwork", "homework", "participation"];
  const catNames = [];
  const catLinks = Array.from(modal.querySelectorAll("*")).filter((el) => {
    const t = clean(el.textContent);
    const lower = t.toLowerCase();
    if (t.length < 4 || t.length > 65) return false;
    if (lower.includes("total points") || lower.includes("breakdown") || t.includes("@") || t.includes("%")) return false;
    const hasSameChild = Array.from(el.children).some((ch) => clean(ch.textContent) === t);
    if (hasSameChild) return false;
    return CATEGORY_WORDS.some((w) => lower.includes(w));
  });

  for (const link of catLinks) {
    const catName = clean(link.textContent);
    if (catNames.some((c) => c.name === catName)) continue;

    let row = link.parentElement;
    let rowTxt = "";
    while (row && row !== modal) {
      const txt = clean(row.textContent || "");
      if (txt.includes("%") || /points earned/i.test(txt)) {
        rowTxt = txt;
        break;
      }
      row = row.parentElement;
    }

    const pctMatch = rowTxt.match(/(\d{1,3}(?:\.\d+)?)\s*%/);
    const weightMatch = rowTxt.match(/Weight\s*([\d.]+)\s*%/i);
    const ptsMatch = rowTxt.match(/Points earned\s*([\d.]+).*?Points possible\s*([\d.]+)/i);

    catNames.push({
      name: catName,
      pct: pctMatch ? `${pctMatch[1]}%` : "",
      weight: weightMatch ? parseFloat(weightMatch[1]) : null,
      earned: ptsMatch ? parseFloat(ptsMatch[1]) : null,
      possible: ptsMatch ? parseFloat(ptsMatch[2]) : null,
      assignments: []
    });
  }

  function triggerClick(el) {
    if (!el) return;
    el.scrollIntoView({ block: "center" });
    el.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    el.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true }));
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    if (typeof el.click === "function") el.click();
  }

  function isBadAssignmentTitle(title) {
    if (!title || title.length < 3) return true;
    const t = title.trim();
    if (/^[\d.,/%:\s-]+$/.test(t)) return true;
    if (/^\d+\s*total$/i.test(t)) return true;
    if (/^(this year|grade detail|assignment|total|weight|points|status|back|close|current marking period)/i.test(t)) return true;
    return false;
  }

  function parseAssignmentRows(container, catName) {
    const found = [];
    const modalRows = Array.from(container.querySelectorAll("tbody tr, table tr, [role='row'], .assignment-row, [class*='assignment-row']"));
    for (const mr of modalRows) {
      if (mr.closest("thead")) continue;
      const mTxt = clean(mr.textContent);
      if (
        !mTxt ||
        mTxt.length < 6 ||
        mTxt.length > 350 ||
        mTxt.includes("Assignment type breakdown") ||
        mTxt.includes("Current marking period") ||
        mTxt.includes("Status count") ||
        mTxt.includes("Grade detail for") ||
        mTxt.includes("Points earned") ||
        mTxt.includes(catName)
      ) {
        continue;
      }

      const scoreMatch = mTxt.match(/([\d.]+)\s*\/\s*([\d.]+)/);
      const itemPct = mTxt.match(/(\d{1,3}(?:\.\d+)?)\s*%/);
      const dateMatch = mTxt.match(/\b(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\b/);

      const noDateTxt = mTxt.replace(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g, " ");
      const nums = Array.from(noDateTxt.matchAll(/(?:^|\s)(\d{1,4}(?:\.\d{1,2})?)(?=\s|$)/g)).map((m) => parseFloat(m[1]));

      let earned = scoreMatch ? parseFloat(scoreMatch[1]) : null;
      let possible = scoreMatch ? parseFloat(scoreMatch[2]) : null;
      if (earned === null && nums.length >= 2) {
        const a = nums[nums.length - 2];
        const b = nums[nums.length - 1];
        if (b > 0 && a <= b * 1.5) {
          earned = a;
          possible = b;
        }
      }

      const hasStatus = /\b(graded|collected|missing|late|exempt|incomplete)\b/i.test(mTxt);
      if (!scoreMatch && !itemPct && earned === null && !(dateMatch && hasStatus)) continue;

      const cells = Array.from(mr.querySelectorAll("td, [role='cell']"));
      let title = "";
      if (cells.length > 0) {
        for (const c of cells) {
          const ct = clean(c.textContent);
          if (!isBadAssignmentTitle(ct) && !/^\d{1,2}\/\d{1,2}/.test(ct)) {
            title = ct;
            break;
          }
        }
      } else {
        const parts = Array.from(mr.querySelectorAll("a, strong, span, div")).filter((el) => el.children.length === 0);
        for (const p of parts) {
          const pt = clean(p.textContent);
          if (
            !isBadAssignmentTitle(pt) &&
            !/^(points|points earned|points possible|weight|due|assigned|status|grade|assignment)$/i.test(pt) &&
            !/^\d{1,2}\/\d{1,2}/.test(pt)
          ) {
            title = pt;
            break;
          }
        }
      }

      if (isBadAssignmentTitle(title)) continue;

      if (!found.some((a) => a.title === title)) {
        const pctStr = itemPct
          ? `${itemPct[1]}%`
          : earned !== null && possible !== null && possible > 0
            ? `${Math.round((earned / possible) * 100)}%`
            : "";
        found.push({
          title,
          date: dateMatch ? dateMatch[1] : "",
          earned,
          possible,
          pct: pctStr
        });
      }
    }
    return found;
  }

  let clickedCount = 0;
  let domChangedCount = 0;
  let sampleAfterClick = "";

  for (const catObj of catNames) {
    modal = findVisibleModal();
    if (!modal) break;

    const targetLink = Array.from(modal.querySelectorAll("*")).find(
      (el) => clean(el.textContent) === catObj.name && !Array.from(el.children).some((ch) => clean(ch.textContent) === catObj.name)
    );
    if (!targetLink) continue;

    const beforeTxt = clean(modal.textContent);
    clickedCount++;

    triggerClick(targetLink);
    const interactiveAncestor = targetLink.closest("a, button, [role='button'], [tabindex]");
    if (interactiveAncestor && interactiveAncestor !== targetLink) {
      triggerClick(interactiveAncestor);
    }

    let changed = false;
    for (let w = 0; w < 6; w++) {
      await sleep(120);
      modal = findVisibleModal() || document.body;
      if (clean(modal.textContent) !== beforeTxt) {
        changed = true;
        break;
      }
    }

    if (!changed) {
      let rowEl = targetLink.parentElement;
      while (rowEl && rowEl !== modal) {
        if (clean(rowEl.textContent).includes("%") || /points earned/i.test(rowEl.textContent || "")) {
          triggerClick(rowEl);
          break;
        }
        rowEl = rowEl.parentElement;
      }
      for (let w = 0; w < 8; w++) {
        await sleep(140);
        modal = findVisibleModal() || document.body;
        if (clean(modal.textContent) !== beforeTxt) {
          changed = true;
          break;
        }
      }
    }

    if (changed) {
      domChangedCount++;
      await sleep(250);
    }

    modal = findVisibleModal() || document.body;
    if (!sampleAfterClick) {
      sampleAfterClick = clean(modal.textContent).slice(0, 140);
    }

    catObj.assignments = parseAssignmentRows(modal, catObj.name);

    const backBtn = Array.from(modal.querySelectorAll("div, span, a, button")).find((el) => {
      const t = clean(el.textContent).toLowerCase();
      return (t === "back" || t.startsWith("‹ back") || t.startsWith("←") || t.includes("back to")) && el.children.length === 0;
    });
    if (backBtn) {
      triggerClick(backBtn);
      await sleep(350);
    }
  }

  modal = findVisibleModal();
  if (modal) {
    const closeBtn = Array.from(modal.querySelectorAll("button, a")).find(
      (el) => clean(el.textContent).toLowerCase() === "close" || el.getAttribute("aria-label") === "Close"
    );
    if (closeBtn) closeBtn.click();
    await sleep(150);
  }
  cleanupBackdrops();

  if (catNames.length === 0) {
    return {
      ok: false,
      error: "Could not read category breakdown from the Blackbaud modal."
    };
  }

  return {
    ok: true,
    source: "dom",
    categories: catNames,
    debugInfo: `cats:${catNames.length}, clicked:${clickedCount}, changed:${domChangedCount}, sample:"${sampleAfterClick}"`
  };
};
