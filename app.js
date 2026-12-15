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

// ==========================================
// 0. Helper บันทึกประวัติการอัปเดตของทีม (Activity Log)
// ==========================================
const activitiesCol = collection(db, "activities");

async function logTeamActivity(type, message) {
  try {
    await addDoc(activitiesCol, {
      type,
      message,
      createdAt: serverTimestamp()
    });
  } catch (err) {
    console.error("Log error:", err);
  }
}

onSnapshot(query(activitiesCol, orderBy("createdAt", "desc"), limit(25)), (snap) => {
  const feed = document.getElementById("activityFeed");
  if (!feed) return;
  feed.innerHTML = "";

  if (snap.empty) {
    feed.innerHTML = `<p style="color:#94a3b8;font-size:0.82rem;">ยังไม่มีประวัติการอัปเดต เมื่อทีมเริ่มเพิ่มงานหรืออัปเดตความคืบหน้า รายการจะขึ้นที่นี่อัตโนมัติ</p>`;
    return;
  }

  snap.forEach((d) => {
    const act = d.data();
    const timeStr = act.createdAt?.toDate
      ? act.createdAt.toDate().toLocaleString("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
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
// 1. สถานะเชื่อมต่อ Firebase
// ==========================================
const syncStatus = document.getElementById("syncStatus");
function setOnline() {
  if (!syncStatus) return;
  syncStatus.classList.add("online");
  syncStatus.textContent = "● Cloud Synced";
}

// ==========================================
// 2. ข้อมูลทีม & Elevator Pitch
// ==========================================
const teamDocRef = doc(db, "team_profile", "main");
const teamForm = document.getElementById("teamForm");

onSnapshot(teamDocRef, (snap) => {
  setOnline();
  if (snap.exists()) {
    const d = snap.data();
    document.getElementById("displayTeamName").textContent = `ทีม: ${d.teamName || "ยังไม่ระบุ"}`;
    document.getElementById("displayProjectName").textContent = d.projectName || "ชื่อโปรเจกต์ของทีม";
    document.getElementById("displayPitch").textContent = `“${d.pitch || ""}”`;

    document.getElementById("inputTeamName").value = d.teamName || "";
    document.getElementById("inputProjectName").value = d.projectName || "";
    document.getElementById("inputPitch").value = d.pitch || "";
  }
});

document.getElementById("btnEditTeam").onclick = () => teamForm.classList.toggle("hidden");
document.getElementById("btnCancelTeam").onclick = () => teamForm.classList.add("hidden");

teamForm.onsubmit = async (e) => {
  e.preventDefault();
  const teamName = document.getElementById("inputTeamName").value.trim();
  const projectName = document.getElementById("inputProjectName").value.trim();
  await setDoc(teamDocRef, {
    teamName,
    projectName,
    pitch: document.getElementById("inputPitch").value.trim(),
    updatedAt: serverTimestamp()
  });
  await logTeamActivity("task", `✏️ อัปเดตข้อมูลทีม <strong>${teamName}</strong> (${projectName})`);
  teamForm.classList.add("hidden");
};

// ==========================================
// 3. ป้ายประกาศสไลด์ใหญ่ (2 วินาที) & การ์ดเงื่อนไข
// ==========================================
const defaultAnnouncements = [
  {
    id: "def-1",
    category: "DEADLINE",
    title: "ปิดรับสมัคร & ส่งผลงานรอบคัดเลือก",
    text: "กรอกฟอร์มสมัคร และส่งผลงานแยกผ่าน Submission Form ภายใน 20 ธ.ค. 2026 เวลา 23.00 น."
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

let announcements = [...defaultAnnouncements];
let slideIdx = 0;
let isPaused = false;

function renderCarousel() {
  if (announcements.length === 0) return;
  if (slideIdx >= announcements.length) slideIdx = 0;
  const item = announcements[slideIdx];

  const body = document.getElementById("slideBody");
  body.classList.remove("slide-fade");
  void body.offsetWidth;
  body.classList.add("slide-fade");

  document.getElementById("slideTag").textContent = item.category || "NOTICE";
  document.getElementById("slideTitle").textContent = item.title;
  document.getElementById("slideText").textContent = item.text;

  const dotsWrap = document.getElementById("slideDots");
  dotsWrap.innerHTML = announcements
    .map((_, i) => `<span class="${i === slideIdx ? "active" : ""}" data-i="${i}"></span>`)
    .join("");
  dotsWrap.querySelectorAll("span").forEach((dot) => {
    dot.onclick = () => {
      slideIdx = Number(dot.dataset.i);
      renderCarousel();
    };
  });
}

function renderNoticeCards() {
  const grid = document.getElementById("announceCardsGrid");
  grid.innerHTML = "";
  document.getElementById("kpiNoticeCount").textContent = announcements.length;

  announcements.forEach((item) => {
    const isDef = String(item.id).startsWith("def-");
    const cat = (item.category || "NOTICE").toLowerCase();
    const card = document.createElement("div");
    card.className = `notice-card cat-${cat}`;
    card.innerHTML = `
      <div class="notice-top">
        <span class="badge-cat ${cat}">${item.category || "NOTICE"}</span>
        ${isDef ? `<small style="color:#64748b;font-size:0.74rem;">📌 กติกาหลัก</small>` : `<button class="btn btn-sm btn-danger-soft">ลบ</button>`}
      </div>
      <h4>${item.title}</h4>
      <p>${item.text}</p>
    `;
    if (!isDef) {
      card.querySelector("button").onclick = () => deleteDoc(doc(db, "announcements", item.id));
    }
    grid.appendChild(card);
  });
}

setInterval(() => {
  if (!isPaused && announcements.length > 1) {
    slideIdx = (slideIdx + 1) % announcements.length;
    renderCarousel();
  }
}, 2000);

const carouselBox = document.getElementById("carouselBox");
carouselBox.onmouseenter = () => (isPaused = true);
carouselBox.onmouseleave = () => (isPaused = false);
document.getElementById("prevSlide").onclick = () => {
  slideIdx = (slideIdx - 1 + announcements.length) % announcements.length;
  renderCarousel();
};
document.getElementById("nextSlide").onclick = () => {
  slideIdx = (slideIdx + 1) % announcements.length;
  renderCarousel();
};

const announceCol = collection(db, "announcements");
onSnapshot(query(announceCol, orderBy("createdAt", "desc")), (snap) => {
  const custom = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  announcements = [...custom, ...defaultAnnouncements];
  renderCarousel();
  renderNoticeCards();
});

const announceForm = document.getElementById("announceForm");
document.getElementById("btnQuickAddNotice").onclick = () => announceForm.classList.toggle("hidden");
document.getElementById("btnCancelAnnounce").onclick = () => announceForm.classList.add("hidden");

announceForm.onsubmit = async (e) => {
  e.preventDefault();
  const title = document.getElementById("inputAnnounceTitle").value.trim();
  await addDoc(announceCol, {
    category: document.getElementById("inputAnnounceCategory").value,
    title,
    text: document.getElementById("inputAnnounceText").value.trim(),
    createdAt: serverTimestamp()
  });
  await logTeamActivity("task", `📌 เพิ่มประกาศใหม่: <strong>${title}</strong>`);
  announceForm.reset();
  announceForm.classList.add("hidden");
  slideIdx = 0;
};

// ==========================================
// 4. Countdown
// ==========================================
function updateCountdown() {
  const now = new Date();
  const target = new Date("2026-12-20T23:00:00+07:00");
  const diff = Math.max(0, target - now);

  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hrs = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const mins = Math.floor((diff / 1000 / 60) % 60);
  const secs = Math.floor((diff / 1000) % 60);

  document.getElementById("cdDaysText").textContent = `อีก ${days} วัน`;
  document.getElementById("cdExactTime").textContent = `${String(hrs).padStart(2, "0")} ชม. ${String(mins).padStart(2, "0")} นาที ${String(secs).padStart(2, "0")} วิ`;
}
setInterval(updateCountdown, 1000);
updateCountdown();

// ==========================================
// 5. Real-time Task Board + บันทึกอัปเดตย่อยในแต่ละงาน
// ==========================================
const tasksCol = collection(db, "tasks");
const taskForm = document.getElementById("taskForm");
let allTasks = [];
let currentTaskFilter = "all";
let activeProgressTaskId = null;
let activeProgressTaskTitle = "";

document.getElementById("btnOpenTaskForm").onclick = () => taskForm.classList.toggle("hidden");
document.getElementById("btnCancelTask").onclick = () => taskForm.classList.add("hidden");

taskForm.onsubmit = async (e) => {
  e.preventDefault();
  const title = document.getElementById("inputTaskTitle").value.trim();
  const assignee = document.getElementById("inputTaskAssignee").value.trim();
  await addDoc(tasksCol, {
    title,
    assignee,
    phase: document.getElementById("inputTaskPhase").value,
    status: "todo",
    updates: [],
    createdAt: serverTimestamp()
  });
  await logTeamActivity("task", `➕ เพิ่มงาน <strong>"${title}"</strong> (ผู้รับผิดชอบ: ${assignee})`);
  taskForm.reset();
  taskForm.classList.add("hidden");
};

document.querySelectorAll(".filter-btn").forEach((btn) => {
  btn.onclick = () => {
    document.querySelectorAll(".filter-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    currentTaskFilter = btn.dataset.filter;
    renderTasks();
  };
});

// Modal อัปเดตความคืบหน้างาน
const progressModal = document.getElementById("progressModal");
const progressForm = document.getElementById("progressForm");
document.getElementById("closeProgressModal").onclick = () => progressModal.classList.add("hidden");
document.getElementById("cancelProgressModal").onclick = () => progressModal.classList.add("hidden");

progressForm.onsubmit = async (e) => {
  e.preventDefault();
  if (!activeProgressTaskId) return;
  const by = document.getElementById("inputUpdaterName").value.trim();
  const note = document.getElementById("inputProgressNote").value.trim();
  const at = new Date().toLocaleString("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  await updateDoc(doc(db, "tasks", activeProgressTaskId), {
    updates: arrayUnion({ by, note, at })
  });
  await logTeamActivity("progress", `📝 <strong>${by}</strong> อัปเดตงาน "${activeProgressTaskTitle}": ${note}`);
  progressForm.reset();
  progressModal.classList.add("hidden");
};

function renderTasks() {
  const total = allTasks.length;
  const doneCount = allTasks.filter((t) => t.status === "done").length;
  const pendingCount = total - doneCount;
  const pct = total === 0 ? 0 : Math.round((doneCount / total) * 100);

  document.getElementById("kpiPercent").textContent = `${pct}%`;
  document.getElementById("kpiBar").style.width = `${pct}%`;
  document.getElementById("kpiTotalTasks").textContent = total;
  document.getElementById("kpiDoneSub").textContent = `เสร็จสมบูรณ์ ${doneCount} รายการ`;
  document.getElementById("kpiPendingTasks").textContent = pendingCount;

  const list = document.getElementById("taskList");
  list.innerHTML = "";

  const filtered = allTasks.filter((t) => {
    if (currentTaskFilter === "todo") return t.status !== "done";
    if (currentTaskFilter === "done") return t.status === "done";
    return true;
  });

  if (filtered.length === 0) {
    list.innerHTML = `<div class="white-card" style="text-align:center;color:#64748b;">ยังไม่มีรายการงานในหมวดนี้ กด "+ เพิ่มงานใหม่" ด้านบนได้เลย</div>`;
    return;
  }

  filtered.forEach((task) => {
    const isDone = task.status === "done";
    const updates = Array.isArray(task.updates) ? task.updates : [];

    const row = document.createElement("div");
    row.className = `task-row ${isDone ? "done" : ""}`;
    row.innerHTML = `
      <div class="task-top-line">
        <div>
          <div class="t-title"><strong>${task.title}</strong></div>
          <div class="t-meta">
            <span class="meta-chip">👤 ${task.assignee}</span>
            <span class="meta-chip">🚩 ${task.phase}</span>
            <span class="meta-chip">💬 อัปเดต ${updates.length} ครั้ง</span>
          </div>
        </div>
        <div style="display:flex;gap:0.4rem;flex-wrap:wrap;">
          <button class="btn btn-sm btn-blue-soft" data-act="note">📝 อัปเดตความคืบหน้า</button>
          <button class="btn btn-sm ${isDone ? "btn-light" : "btn-primary"}" data-act="toggle">
            ${isDone ? "↩️ ทำใหม่" : "✅ เสร็จแล้ว"}
          </button>
          <button class="btn btn-sm btn-danger-soft" data-act="del">ลบ</button>
        </div>
      </div>
      ${
        updates.length > 0
          ? `<div class="task-updates-box">
              ${updates
                .map((u) => `<div class="update-entry"><span>${u.by}:</span> ${u.note} <small>(${u.at})</small></div>`)
                .join("")}
            </div>`
          : ""
      }
    `;

    row.querySelector('[data-act="note"]').onclick = () => {
      activeProgressTaskId = task.id;
      activeProgressTaskTitle = task.title;
      document.getElementById("progressTaskName").textContent = `งาน: ${task.title}`;
      progressModal.classList.remove("hidden");
    };

    row.querySelector('[data-act="toggle"]').onclick = async () => {
      const nextStatus = isDone ? "todo" : "done";
      await updateDoc(doc(db, "tasks", task.id), { status: nextStatus });
      if (nextStatus === "done") {
        await logTeamActivity("done", `✅ งาน <strong>"${task.title}"</strong> เสร็จสมบูรณ์แล้ว!`);
      } else {
        await logTeamActivity("task", `↩️ เปิดงาน <strong>"${task.title}"</strong> กลับมาทำต่อ`);
      }
    };

    row.querySelector('[data-act="del"]').onclick = () => deleteDoc(doc(db, "tasks", task.id));
    list.appendChild(row);
  });
}

onSnapshot(query(tasksCol, orderBy("createdAt", "desc")), (snap) => {
  allTasks = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  renderTasks();
});

// ==========================================
// 6. Tabs Switching
// ==========================================
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.onclick = () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.add("hidden"));
    document.getElementById(btn.dataset.tab).classList.remove("hidden");
  };
});

// ==========================================
// 7. Google Calendar Style + Multi-day Events + Click-to-Create
// ==========================================
const thaiMonths = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
];

const coreSchedule = [
  { dateStr: "2026-12-07", endDateStr: "2026-12-20", time: "7–20 ธ.ค. 2569", title: "ช่วงรับสมัครทีม (Application)", note: "กรอกฟอร์มสมัครและเตรียมส่งผลงานรอบแรก", color: "purple" },
  { dateStr: "2026-12-20", endDateStr: "2026-12-20", time: "ปิดรับ 23:00 น.", title: "ปิดรับสมัคร & ส่งผลงาน Submission Form", note: "ต้องส่งผลงานแยกใน Submission Form ภายใน 23.00 น.", color: "pink" },
  { dateStr: "2027-01-07", endDateStr: "2027-01-07", time: "ทั้งวัน", title: "ประกาศผลทีมที่ผ่านเข้ารอบ", note: "Qualified Teams Announcement", color: "blue" },
  { dateStr: "2027-01-16", endDateStr: "2027-01-16", time: "ทั้งวัน", title: "Workshop 1", note: "อบรมพัฒนาไอเดียธุรกิจ", color: "blue" },
  { dateStr: "2027-01-23", endDateStr: "2027-01-23", time: "ทั้งวัน", title: "Workshop 2", note: "อบรมพัฒนาโมเดลธุรกิจ", color: "blue" },
  { dateStr: "2027-01-30", endDateStr: "2027-01-30", time: "ทั้งวัน", title: "Workshop 3", note: "เตรียมความพร้อมก่อน Pitch", color: "blue" },
  { dateStr: "2027-02-07", endDateStr: "2027-02-07", time: "ทั้งวัน", title: "Semi-final Pitch", note: "คัดเลือก 5 ทีมตัวแทนจุฬาฯ", color: "pink" },
  { dateStr: "2027-03-05", endDateStr: "2027-03-26", time: "5–26 มี.ค. 2570", title: "Mentoring Session", note: "ช่วงรับคำปรึกษาจาก Mentor ก่อนรอบชิง", color: "green" },
  { dateStr: "2027-03-28", endDateStr: "2027-03-28", time: "ทั้งวัน", title: "Final Pitch", note: "รอบชิงชนะเลิศ ชิงเงินรางวัลรวมสูงสุด 50,000 บาท", color: "pink" }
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

// Modal เพิ่มนัดหมาย
const eventModal = document.getElementById("eventModal");
const eventForm = document.getElementById("eventForm");

function openCreateEventModal(defaultIsoDate) {
  const iso = defaultIsoDate || new Date().toISOString().slice(0, 10);
  document.getElementById("inputEventDate").value = iso;
  document.getElementById("inputEventEndDate").value = iso;
  eventModal.classList.remove("hidden");
}

document.getElementById("btnOpenEventModal").onclick = () => openCreateEventModal();
document.getElementById("closeEventModal").onclick = () => eventModal.classList.add("hidden");
document.getElementById("cancelEventModal").onclick = () => eventModal.classList.add("hidden");

eventForm.onsubmit = async (e) => {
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

  await logTeamActivity("event", `📅 ลงปฏิทิน: <strong>${title}</strong> (${formatThaiDate(dateStr)})`);
  eventForm.reset();
  eventModal.classList.add("hidden");
};

// Modal ดูรายละเอียดนัดหมาย
const detailModal = document.getElementById("eventDetailModal");
document.getElementById("closeDetailModal").onclick = () => detailModal.classList.add("hidden");
document.getElementById("okDetailModal").onclick = () => detailModal.classList.add("hidden");

function openEventDetail(ev) {
  document.getElementById("detailTitle").textContent = ev.title;
  const dateLabel =
    ev.endDateStr && ev.endDateStr !== ev.dateStr
      ? `${formatThaiDate(ev.dateStr)} – ${formatThaiDate(ev.endDateStr)} • ${ev.time}`
      : `${formatThaiDate(ev.dateStr)} • ${ev.time}`;
  document.getElementById("detailDateTime").textContent = dateLabel;
  document.getElementById("detailNote").textContent = ev.note || "ไม่มีรายละเอียดเพิ่มเติม";
  document.getElementById("detailColorBadge").textContent = ev.id ? "กำหนดการของทีม" : "กำหนดการโครงการ";

  const delBtn = document.getElementById("btnDeleteEvent");
  if (ev.id) {
    delBtn.classList.remove("hidden");
    delBtn.onclick = async () => {
      await deleteDoc(doc(db, "events", ev.id));
      detailModal.classList.add("hidden");
    };
  } else {
    delBtn.classList.add("hidden");
  }
  detailModal.classList.remove("hidden");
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
      pill.className = `gcal-pill ${ev.color || "purple"}`;
      pill.textContent = ev.title;
      pill.onclick = (e) => {
        e.stopPropagation();
        openEventDetail(ev);
      };
      cell.appendChild(pill);
    });

    if (dayEvents.length > 3) {
      const more = document.createElement("small");
      more.style.cssText = "font-size:0.68rem;color:#64748b;padding-left:4px;";
      more.textContent = `+${dayEvents.length - 3} เพิ่มเติม`;
      cell.appendChild(more);
    }

    grid.appendChild(cell);
  }

  // Render Agenda ด้านขวา
  const planner = document.getElementById("plannerList");
  planner.innerHTML = "";
  allEvents.forEach((ev) => {
    const item = document.createElement("div");
    item.className = `planner-item ${ev.color || "purple"}`;
    const dateRange =
      ev.endDateStr && ev.endDateStr !== ev.dateStr
        ? `${formatThaiDate(ev.dateStr)} – ${formatThaiDate(ev.endDateStr)}`
        : formatThaiDate(ev.dateStr);

    item.innerHTML = `
      <div class="pl-date">${dateRange} • ${ev.time}</div>
      <div class="pl-title">${ev.title}</div>
      ${ev.note ? `<div class="pl-note">${ev.note}</div>` : ""}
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
// 8. Quick Link & Doc Hub
// ==========================================
const linksCol = collection(db, "links");
const linkForm = document.getElementById("linkForm");
const defaultLinks = [
  { label: "💬 LINE OA โครงการ (@774zbuxt)", url: "https://line.me/R/ti/p/@774zbuxt" },
  { label: "👥 LINE OpenChat ผู้เข้าแข่งขัน", url: "https://line.me/ti/g2/26avxnY4R6jZSkJVUDoppobuKJGqIHHCEKb8Qg" }
];

document.getElementById("btnToggleLinkForm").onclick = () => linkForm.classList.toggle("hidden");
document.getElementById("btnCancelLink").onclick = () => linkForm.classList.add("hidden");

linkForm.onsubmit = async (e) => {
  e.preventDefault();
  const label = document.getElementById("inputLinkLabel").value.trim();
  await addDoc(linksCol, {
    label,
    url: document.getElementById("inputLinkUrl").value.trim(),
    createdAt: serverTimestamp()
  });
  await logTeamActivity("task", `🔗 เพิ่มลิงก์เอกสาร: <strong>${label}</strong>`);
  linkForm.reset();
  linkForm.classList.add("hidden");
};

onSnapshot(query(linksCol, orderBy("createdAt", "asc")), (snap) => {
  const grid = document.getElementById("linkGrid");
  grid.innerHTML = "";

  defaultLinks.forEach((l) => {
    const div = document.createElement("div");
    div.className = "link-item-card";
    div.innerHTML = `<a href="${l.url}" target="_blank" rel="noopener">${l.label} ↗</a>`;
    grid.appendChild(div);
  });

  snap.forEach((docSnap) => {
    const l = docSnap.data();
    const div = document.createElement("div");
    div.className = "link-item-card";
    div.innerHTML = `
      <a href="${l.url}" target="_blank" rel="noopener">📄 ${l.label} ↗</a>
      <button class="btn btn-sm btn-danger-soft">ลบ</button>
    `;
    div.querySelector("button").onclick = () => deleteDoc(doc(db, "links", docSnap.id));
    grid.appendChild(div);
  });
});
