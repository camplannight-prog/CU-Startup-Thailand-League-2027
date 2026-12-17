import { db } from "./firebase-config.js";
import {
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  limit,
  arrayUnion,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// Initialize Lucide Icons
function refreshIcons() {
  if (window.lucide) {
    window.lucide.createIcons();
  }
}
refreshIcons();

// ==========================================
// 0. Helpers: Modals, Online Status & Activity Log
// ==========================================
function openModal(id) {
  document.getElementById(id)?.classList.remove("hidden");
  refreshIcons();
}

function closeModal(id) {
  document.getElementById(id)?.classList.add("hidden");
}

document.querySelectorAll("[data-close]").forEach((btn) => {
  btn.onclick = () => closeModal(btn.dataset.close);
});

document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
  backdrop.onclick = (e) => {
    if (e.target === backdrop) backdrop.classList.add("hidden");
  };
});

const syncBadge = document.getElementById("syncStatus");
function setOnline() {
  if (!syncBadge) return;
  syncBadge.classList.add("online");
  const textSpan = syncBadge.querySelector("span:last-child");
  if (textSpan) textSpan.textContent = "Cloud Synced";
}

const activitiesCol = collection(db, "activities");
async function logTeamActivity(type, message) {
  try {
    await addDoc(activitiesCol, {
      type,
      message,
      createdAt: serverTimestamp()
    });
  } catch (err) {
    console.error("Activity log error:", err);
  }
}

onSnapshot(query(activitiesCol, orderBy("createdAt", "desc"), limit(30)), (snap) => {
  setOnline();
  const feed = document.getElementById("activityFeed");
  if (!feed) return;
  feed.innerHTML = "";

  if (snap.empty) {
    feed.innerHTML = `<div class="empty-state">ยังไม่มีประวัติความเคลื่อนไหว เมื่อทีมเริ่มเพิ่มงานหรืออัปเดตโน้ต รายการจะแสดงที่นี่</div>`;
    return;
  }

  snap.forEach((docSnap) => {
    const act = docSnap.data();
    const timeStr = act.createdAt?.toDate
      ? act.createdAt.toDate().toLocaleString("th-TH", {
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit"
        })
      : "เมื่อสักครู่";

    const item = document.createElement("div");
    item.className = `act-item type-${act.type || "task"}`;
    item.innerHTML = `
      <div class="act-time">${timeStr} น.</div>
      <div class="act-msg">${act.message}</div>
    `;
    feed.appendChild(item);
  });
});

// ==========================================
// 1. Sidebar Navigation & Mobile Drawer
// ==========================================
const viewMeta = {
  "view-tasks": {
    title: "งานทีม",
    subtitle: "ติดตามสถานะและความคืบหน้าของทีมแบบเรียลไทม์"
  },
  "view-calendar": {
    title: "ปฏิทิน",
    subtitle: "ตารางนัดหมายและเดดไลน์สำคัญตลอดการแข่งขัน"
  },
  "view-notices": {
    title: "ประกาศ & กติกา",
    subtitle: "เงื่อนไขโครงการ CU Startup Thailand League 2027 และประกาศทีม"
  },
  "view-activity": {
    title: "ประวัติการอัปเดต",
    subtitle: "บันทึกความเคลื่อนไหวทั้งหมดของทีมแบบอัตโนมัติ"
  },
  "view-links": {
    title: "ลิงก์ & เอกสาร",
    subtitle: "คลังไฟล์ Drive, Pitch Deck และช่องทางติดต่อโครงการ"
  }
};

const sidebar = document.getElementById("sidebar");
const sidebarOverlay = document.getElementById("sidebarOverlay");

function closeSidebarMobile() {
  sidebar.classList.remove("open");
  sidebarOverlay.classList.add("hidden");
}

document.getElementById("btnOpenSidebar").onclick = () => {
  sidebar.classList.add("open");
  sidebarOverlay.classList.remove("hidden");
};
document.getElementById("btnCloseSidebar").onclick = closeSidebarMobile;
sidebarOverlay.onclick = closeSidebarMobile;

function switchView(viewId) {
  document.querySelectorAll(".nav-item").forEach((n) => {
    n.classList.toggle("active", n.dataset.tab === viewId);
  });
  document.querySelectorAll(".view-panel").forEach((p) => {
    p.classList.toggle("hidden", p.id !== viewId);
  });

  const meta = viewMeta[viewId];
  if (meta) {
    document.getElementById("pageTitle").textContent = meta.title;
    document.getElementById("pageSubtitle").textContent = meta.subtitle;
  }

  closeSidebarMobile();
  refreshIcons();
}

document.querySelectorAll(".nav-item").forEach((btn) => {
  btn.onclick = () => switchView(btn.dataset.tab);
});

document.getElementById("btnGoToNotices").onclick = () => switchView("view-notices");

// ==========================================
// 2. Countdown (Side Footer)
// ==========================================
function updateCountdown() {
  const now = new Date();
  const target = new Date("2026-12-20T23:00:00+07:00");
  const diff = Math.max(0, target - now);

  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hrs = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const el = document.getElementById("cdDaysText");
  if (!el) return;

  if (diff <= 0) {
    el.textContent = "ครบกำหนดส่งแล้ว";
  } else if (days === 0) {
    el.textContent = `อีก ${hrs} ชั่วโมง`;
  } else {
    el.textContent = `อีก ${days} วัน ${hrs} ชม.`;
  }
}
updateCountdown();
setInterval(updateCountdown, 60000);

// ==========================================
// 3. Team Profile & Pitch
// ==========================================
const teamDocRef = doc(db, "team_profile", "main");
const teamForm = document.getElementById("teamForm");

onSnapshot(teamDocRef, (snap) => {
  setOnline();
  if (snap.exists()) {
    const d = snap.data();
    document.getElementById("displayTeamName").textContent = d.teamName || "ยังไม่ได้ตั้งชื่อทีม";
    document.getElementById("displayProjectName").textContent = d.projectName || "คลิกเพื่อตั้งค่าทีม & Pitch";
    document.getElementById("inputTeamName").value = d.teamName || "";
    document.getElementById("inputProjectName").value = d.projectName || "";
    document.getElementById("inputPitch").value = d.pitch || "";
  }
});

document.getElementById("btnEditTeam").onclick = () => openModal("teamModal");

teamForm.onsubmit = async (e) => {
  e.preventDefault();
  const teamName = document.getElementById("inputTeamName").value.trim();
  const projectName = document.getElementById("inputProjectName").value.trim();
  const pitch = document.getElementById("inputPitch").value.trim();

  await setDoc(teamDocRef, {
    teamName,
    projectName,
    pitch,
    updatedAt: serverTimestamp()
  });
  await logTeamActivity("task", `อัปเดตข้อมูลทีม <strong>${teamName}</strong> (${projectName})`);
  closeModal("teamModal");
};

// ==========================================
// 4. Tasks (Working Flow: todo -> doing -> done)
// ==========================================
const tasksCol = collection(db, "tasks");
let allTasks = [];
let currentFilter = "all";
let searchQuery = "";
let activeTaskId = null;

const statusLabels = {
  todo: "ยังไม่เริ่ม",
  doing: "กำลังทำ",
  done: "เสร็จแล้ว"
};

document.getElementById("btnOpenTaskModal").onclick = () => openModal("taskModal");

document.getElementById("taskForm").onsubmit = async (e) => {
  e.preventDefault();
  const title = document.getElementById("inputTaskTitle").value.trim();
  const assignee = document.getElementById("inputTaskAssignee").value.trim();
  const phase = document.getElementById("inputTaskPhase").value;
  const status = document.getElementById("inputTaskStatus").value;

  await addDoc(tasksCol, {
    title,
    assignee,
    phase,
    status,
    updates: [],
    createdAt: serverTimestamp()
  });

  await logTeamActivity("task", `เพิ่มงานใหม่ <strong>"${title}"</strong> (ผู้รับผิดชอบ: ${assignee})`);
  e.target.reset();
  closeModal("taskModal");
};

document.getElementById("inputSearchTask").oninput = (e) => {
  searchQuery = e.target.value.trim().toLowerCase();
  renderTasks();
};

document.querySelectorAll(".filter-chip").forEach((chip) => {
  chip.onclick = () => {
    document.querySelectorAll(".filter-chip").forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
    currentFilter = chip.dataset.filter;
    renderTasks();
  };
});

function renderTasks() {
  const total = allTasks.length;
  const doingCount = allTasks.filter((t) => t.status === "doing").length;
  const doneCount = allTasks.filter((t) => t.status === "done").length;
  const pct = total === 0 ? 0 : Math.round((doneCount / total) * 100);

  document.getElementById("kpiPercent").textContent = `${pct}%`;
  document.getElementById("kpiBar").style.width = `${pct}%`;
  document.getElementById("kpiTotalTasks").textContent = total;
  document.getElementById("kpiDoingTasks").textContent = doingCount;
  document.getElementById("kpiDoneTasks").textContent = doneCount;
  document.getElementById("navTaskCount").textContent = total - doneCount;

  const list = document.getElementById("taskList");
  list.innerHTML = "";

  const filtered = allTasks.filter((t) => {
    const st = t.status || "todo";
    const matchFilter = currentFilter === "all" || st === currentFilter;
    const matchSearch =
      !searchQuery ||
      (t.title || "").toLowerCase().includes(searchQuery) ||
      (t.assignee || "").toLowerCase().includes(searchQuery);
    return matchFilter && matchSearch;
  });

  if (filtered.length === 0) {
    list.innerHTML = `<div class="empty-state">ไม่พบรายการงานในหมวดนี้ กดปุ่ม <strong>+ เพิ่มงานใหม่</strong> มุมขวาบนเพื่อเริ่มต้นได้เลย</div>`;
    return;
  }

  filtered.forEach((task) => {
    const st = task.status || "todo";
    const updates = Array.isArray(task.updates) ? task.updates : [];

    const row = document.createElement("div");
    row.className = `task-row ${st}`;
    row.innerHTML = `
      <div class="task-title-cell">
        <strong>${task.title}</strong>
        <span class="task-sub-meta">อัปเดต ${updates.length} รายการ</span>
      </div>
      <div>${task.assignee || "-"}</div>
      <div><span class="phase-tag">${task.phase || "ทั่วไป"}</span></div>
      <div><span class="status-pill ${st}">${statusLabels[st] || st}</span></div>
      <div class="text-right">
        <button class="btn btn-outline btn-sm" type="button">รายละเอียด</button>
      </div>
    `;
    row.onclick = () => openTaskDetail(task);
    list.appendChild(row);
  });
}

function openTaskDetail(task) {
  activeTaskId = task.id;
  document.getElementById("tdPhase").textContent = task.phase || "ทั่วไป";
  document.getElementById("tdTitle").textContent = task.title;
  document.getElementById("tdAssignee").textContent = task.assignee || "-";
  document.getElementById("tdStatusSelect").value = task.status || "todo";

  const updatesList = document.getElementById("tdUpdatesList");
  const updates = Array.isArray(task.updates) ? task.updates : [];
  if (updates.length === 0) {
    updatesList.innerHTML = `<div class="muted">ยังไม่มีโน้ตอัปเดตความคืบหน้าสำหรับงานนี้</div>`;
  } else {
    updatesList.innerHTML = updates
      .map(
        (u) => `<div class="td-update-item"><strong>${u.by}:</strong> ${u.note}<small>(${u.at})</small></div>`
      )
      .join("");
  }

  openModal("taskDetailModal");
}

document.getElementById("tdStatusSelect").onchange = async (e) => {
  if (!activeTaskId) return;
  const newStatus = e.target.value;
  const task = allTasks.find((t) => t.id === activeTaskId);
  await updateDoc(doc(db, "tasks", activeTaskId), { status: newStatus });
  if (task) {
    const logType = newStatus === "done" ? "done" : "progress";
    await logTeamActivity(
      logType,
      `เปลี่ยนสถานะงาน <strong>"${task.title}"</strong> เป็น ${statusLabels[newStatus]}`
    );
  }
};

document.getElementById("btnDeleteTask").onclick = async () => {
  if (!activeTaskId) return;
  const task = allTasks.find((t) => t.id === activeTaskId);
  await deleteDoc(doc(db, "tasks", activeTaskId));
  if (task) {
    await logTeamActivity("task", `ลบงาน <strong>"${task.title}"</strong>`);
  }
  activeTaskId = null;
  closeModal("taskDetailModal");
};

document.getElementById("progressForm").onsubmit = async (e) => {
  e.preventDefault();
  if (!activeTaskId) return;
  const by = document.getElementById("inputUpdaterName").value.trim();
  const note = document.getElementById("inputProgressNote").value.trim();
  const at = new Date().toLocaleString("th-TH", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  });
  const task = allTasks.find((t) => t.id === activeTaskId);

  await updateDoc(doc(db, "tasks", activeTaskId), {
    updates: arrayUnion({ by, note, at })
  });

  if (task) {
    await logTeamActivity("progress", `<strong>${by}</strong> อัปเดตงาน "${task.title}": ${note}`);
  }

  e.target.reset();
  closeModal("taskDetailModal");
};

onSnapshot(query(tasksCol, orderBy("createdAt", "desc")), (snap) => {
  setOnline();
  allTasks = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  renderTasks();
});

// ==========================================
// 5. Announcements & Rules
// ==========================================
const defaultAnnouncements = [
  {
    id: "def-1",
    category: "DEADLINE",
    title: "ปิดรับสมัคร & ส่งผลงานรอบคัดเลือก",
    text: "กรอกฟอร์มสมัคร และส่งผลงานแยกผ่าน Submission Form ภายใน 20 ธ.ค. 2026 เวลา 23:00 น."
  },
  {
    id: "def-2",
    category: "RULE",
    title: "เงื่อนไขสมาชิกทีม (4–5 คน)",
    text: "ต้องมีนิสิตจุฬาฯ อย่างน้อย 1 คนในทีม และผู้เข้าแข่งขัน 1 คนสังกัดได้เพียง 1 ทีมเท่านั้น"
  },
  {
    id: "def-3",
    category: "NOTICE",
    title: "Qualifying Round Booklet",
    text: "ทีมงานจะส่ง Booklet ให้หัวหน้าทีมทางอีเมลภายในวันที่สมัคร หากไม่ได้รับให้ติดต่อ LINE OA (@774zbuxt)"
  }
];

const announceCol = collection(db, "announcements");
document.getElementById("btnOpenNoticeModal").onclick = () => openModal("noticeModal");

document.getElementById("announceForm").onsubmit = async (e) => {
  e.preventDefault();
  const title = document.getElementById("inputAnnounceTitle").value.trim();
  await addDoc(announceCol, {
    category: document.getElementById("inputAnnounceCategory").value,
    title,
    text: document.getElementById("inputAnnounceText").value.trim(),
    createdAt: serverTimestamp()
  });
  await logTeamActivity("task", `โพสต์ประกาศใหม่: <strong>${title}</strong>`);
  e.target.reset();
  closeModal("noticeModal");
};

onSnapshot(query(announceCol, orderBy("createdAt", "desc")), (snap) => {
  const custom = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const allNotices = [...custom, ...defaultAnnouncements];
  document.getElementById("navNoticeCount").textContent = allNotices.length;

  const grid = document.getElementById("announceCardsGrid");
  grid.innerHTML = "";

  allNotices.forEach((item) => {
    const isDef = String(item.id).startsWith("def-");
    const card = document.createElement("div");
    card.className = "notice-card";
    card.innerHTML = `
      <div class="notice-top">
        <span class="phase-tag">${item.category || "NOTICE"}</span>
        ${
          isDef
            ? `<span class="muted" style="font-size:11px;">กติกาหลัก</span>`
            : `<button class="btn btn-danger-ghost btn-sm" type="button">ลบ</button>`
        }
      </div>
      <h4>${item.title}</h4>
      <p>${item.text}</p>
    `;
    if (!isDef) {
      card.querySelector("button").onclick = () => deleteDoc(doc(db, "announcements", item.id));
    }
    grid.appendChild(card);
  });
});

// ==========================================
// 6. Google Calendar Style (7-column symmetric)
// ==========================================
const thaiMonths = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
];

const coreSchedule = [
  { dateStr: "2026-12-07", endDateStr: "2026-12-20", time: "7–20 ธ.ค. 2569", title: "ช่วงรับสมัครทีม", note: "กรอกฟอร์มสมัครและเตรียมส่งผลงานรอบแรก", color: "neutral" },
  { dateStr: "2026-12-20", endDateStr: "2026-12-20", time: "23:00 น.", title: "ปิดรับสมัคร & ส่งผลงาน", note: "ส่งผลงานแยกใน Submission Form ภายใน 23:00 น.", color: "rose" },
  { dateStr: "2027-01-07", endDateStr: "2027-01-07", time: "ทั้งวัน", title: "ประกาศผลทีมเข้ารอบ", note: "Qualified Teams Announcement", color: "blue" },
  { dateStr: "2027-01-16", endDateStr: "2027-01-16", time: "ทั้งวัน", title: "Workshop 1", note: "อบรมพัฒนาไอเดียธุรกิจ", color: "blue" },
  { dateStr: "2027-01-23", endDateStr: "2027-01-23", time: "ทั้งวัน", title: "Workshop 2", note: "อบรมพัฒนาโมเดลธุรกิจ", color: "blue" },
  { dateStr: "2027-01-30", endDateStr: "2027-01-30", time: "ทั้งวัน", title: "Workshop 3", note: "เตรียมความพร้อมก่อน Pitch", color: "blue" },
  { dateStr: "2027-02-07", endDateStr: "2027-02-07", time: "ทั้งวัน", title: "Semi-final Pitch", note: "คัดเลือก 5 ทีมตัวแทนจุฬาฯ", color: "rose" },
  { dateStr: "2027-03-05", endDateStr: "2027-03-26", time: "5–26 มี.ค. 2570", title: "Mentoring Session", note: "ช่วงรับคำปรึกษาจาก Mentor ก่อนรอบชิง", color: "emerald" },
  { dateStr: "2027-03-28", endDateStr: "2027-03-28", time: "ทั้งวัน", title: "Final Pitch", note: "รอบชิงชนะเลิศ ชิงเงินรางวัลรวมสูงสุด 50,000 บาท", color: "rose" }
];

const todayObj = new Date();
let calYear = todayObj.getFullYear();
let calMonth = todayObj.getMonth();
let customEvents = [];

const monthSel = document.getElementById("calMonthSelect");
const yearSel = document.getElementById("calYearSelect");

thaiMonths.forEach((m, idx) => {
  const opt = document.createElement("option");
  opt.value = idx;
  opt.textContent = m;
  monthSel.appendChild(opt);
});
[2026, 2027].forEach((y) => {
  const opt = document.createElement("option");
  opt.value = y;
  opt.textContent = `พ.ศ. ${y + 543}`;
  yearSel.appendChild(opt);
});

monthSel.onchange = () => { calMonth = Number(monthSel.value); renderCalendar(); };
yearSel.onchange = () => { calYear = Number(yearSel.value); renderCalendar(); };
document.getElementById("calPrevMonth").onclick = () => {
  calMonth--;
  if (calMonth < 0) { calMonth = 11; calYear--; }
  renderCalendar();
};
document.getElementById("calNextMonth").onclick = () => {
  calMonth++;
  if (calMonth > 11) { calMonth = 0; calYear++; }
  renderCalendar();
};
document.getElementById("calJumpToday").onclick = () => {
  const now = new Date();
  calYear = now.getFullYear();
  calMonth = now.getMonth();
  renderCalendar();
};

function formatThaiDate(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return `${d} ${thaiMonths[m - 1]} ${y + 543}`;
}

function openCreateEventModal(defaultIso) {
  const iso = defaultIso || new Date().toISOString().slice(0, 10);
  document.getElementById("inputEventDate").value = iso;
  document.getElementById("inputEventEndDate").value = iso;
  openModal("eventModal");
}

document.getElementById("btnOpenEventModal").onclick = () => openCreateEventModal();

document.getElementById("eventForm").onsubmit = async (e) => {
  e.preventDefault();
  const title = document.getElementById("inputEventTitle").value.trim();
  const dateStr = document.getElementById("inputEventDate").value;
  const endDateStr = document.getElementById("inputEventEndDate").value || dateStr;

  await addDoc(collection(db, "events"), {
    title,
    dateStr,
    endDateStr: endDateStr < dateStr ? dateStr : endDateStr,
    time: document.getElementById("inputEventTime").value.trim() || "ทั้งวัน",
    color: document.getElementById("inputEventColor").value,
    note: document.getElementById("inputEventNote").value.trim(),
    createdAt: serverTimestamp()
  });

  await logTeamActivity("event", `เพิ่มนัดหมายในปฏิทิน: <strong>${title}</strong> (${formatThaiDate(dateStr)})`);
  e.target.reset();
  closeModal("eventModal");
};

function openEventDetail(ev) {
  document.getElementById("detailTitle").textContent = ev.title;
  const dateLabel =
    ev.endDateStr && ev.endDateStr !== ev.dateStr
      ? `${formatThaiDate(ev.dateStr)} – ${formatThaiDate(ev.endDateStr)} • ${ev.time}`
      : `${formatThaiDate(ev.dateStr)} • ${ev.time}`;
  document.getElementById("detailDateTime").textContent = dateLabel;
  document.getElementById("detailNote").textContent = ev.note || "ไม่มีรายละเอียดเพิ่มเติม";
  document.getElementById("detailColorBadge").textContent = ev.id ? "กำหนดการทีม" : "กำหนดการโครงการ";

  const delBtn = document.getElementById("btnDeleteEvent");
  if (ev.id) {
    delBtn.classList.remove("hidden");
    delBtn.onclick = async () => {
      await deleteDoc(doc(db, "events", ev.id));
      closeModal("eventDetailModal");
    };
  } else {
    delBtn.classList.add("hidden");
  }
  openModal("eventDetailModal");
}

function renderCalendar() {
  monthSel.value = calMonth;
  yearSel.value = calYear;
  document.getElementById("gcalMonthTitle").textContent = `${thaiMonths[calMonth]} ${calYear + 543}`;

  const allEvents = [...coreSchedule, ...customEvents].sort((a, b) => a.dateStr.localeCompare(b.dateStr));
  const firstDay = new Date(calYear, calMonth, 1).getDay();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const todayIso = `${todayObj.getFullYear()}-${String(todayObj.getMonth() + 1).padStart(2, "0")}-${String(todayObj.getDate()).padStart(2, "0")}`;

  const grid = document.getElementById("calDaysGrid");
  grid.innerHTML = "";

  for (let i = 0; i < firstDay; i++) {
    const empty = document.createElement("div");
    empty.className = "gcal-cell other-month";
    grid.appendChild(empty);
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${calYear}-${String(calMonth + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const dayEvents = allEvents.filter((ev) => {
      const end = ev.endDateStr || ev.dateStr;
      return iso >= ev.dateStr && iso <= end;
    });

    const cell = document.createElement("div");
    cell.className = "gcal-cell";
    cell.onclick = () => openCreateEventModal(iso);

    const top = document.createElement("div");
    top.className = "gcal-date-top";
    top.innerHTML = `<span class="gcal-num ${iso === todayIso ? "today" : ""}">${d}</span>`;
    cell.appendChild(top);

    dayEvents.slice(0, 3).forEach((ev) => {
      const pill = document.createElement("button");
      pill.type = "button";
      pill.className = `gcal-pill ${ev.color || "neutral"}`;
      pill.textContent = ev.title;
      pill.onclick = (e) => {
        e.stopPropagation();
        openEventDetail(ev);
      };
      cell.appendChild(pill);
    });

    if (dayEvents.length > 3) {
      const more = document.createElement("small");
      more.className = "muted";
      more.style.cssText = "font-size:10px;padding-left:3px;";
      more.textContent = `+${dayEvents.length - 3} เพิ่มเติม`;
      cell.appendChild(more);
    }

    grid.appendChild(cell);
  }

  const planner = document.getElementById("plannerList");
  planner.innerHTML = "";
  allEvents.forEach((ev) => {
    const item = document.createElement("div");
    item.className = `agenda-item ${ev.color || "neutral"}`;
    const dateRange =
      ev.endDateStr && ev.endDateStr !== ev.dateStr
        ? `${formatThaiDate(ev.dateStr)} – ${formatThaiDate(ev.endDateStr)}`
        : formatThaiDate(ev.dateStr);

    item.innerHTML = `
      <div class="agenda-date">${dateRange} • ${ev.time}</div>
      <div class="agenda-title">${ev.title}</div>
      ${ev.note ? `<div class="muted" style="font-size:12px;">${ev.note}</div>` : ""}
    `;
    item.onclick = () => openEventDetail(ev);
    planner.appendChild(item);
  });
}

onSnapshot(query(collection(db, "events"), orderBy("dateStr", "asc")), (snap) => {
  customEvents = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  renderCalendar();
});

renderCalendar();

// ==========================================
// 7. Quick Links & Doc Hub
// ==========================================
const linksCol = collection(db, "links");
const defaultLinks = [
  { label: "LINE OA โครงการ (@774zbuxt)", url: "https://line.me/R/ti/p/@774zbuxt" },
  { label: "LINE OpenChat ผู้เข้าแข่งขัน", url: "https://line.me/ti/g2/26avxnY4R6jZSkJVUDoppobuKJGqIHHCEKb8Qg" }
];

document.getElementById("btnOpenLinkModal").onclick = () => openModal("linkModal");

document.getElementById("linkForm").onsubmit = async (e) => {
  e.preventDefault();
  const label = document.getElementById("inputLinkLabel").value.trim();
  await addDoc(linksCol, {
    label,
    url: document.getElementById("inputLinkUrl").value.trim(),
    createdAt: serverTimestamp()
  });
  await logTeamActivity("task", `เพิ่มลิงก์เอกสาร: <strong>${label}</strong>`);
  e.target.reset();
  closeModal("linkModal");
};

onSnapshot(query(linksCol, orderBy("createdAt", "asc")), (snap) => {
  const grid = document.getElementById("linkGrid");
  grid.innerHTML = "";

  defaultLinks.forEach((l) => {
    const div = document.createElement("div");
    div.className = "link-card";
    div.innerHTML = `<a href="${l.url}" target="_blank" rel="noopener">${l.label} ↗</a>`;
    grid.appendChild(div);
  });

  snap.forEach((docSnap) => {
    const l = docSnap.data();
    const div = document.createElement("div");
    div.className = "link-card";
    div.innerHTML = `
      <a href="${l.url}" target="_blank" rel="noopener">${l.label} ↗</a>
      <button class="btn btn-danger-ghost btn-sm" type="button">ลบ</button>
    `;
    div.querySelector("button").onclick = () => deleteDoc(doc(db, "links", docSnap.id));
    grid.appendChild(div);
  });
});
