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
// 0. Core Utilities (Security, Date, Icons, Storage, Toast)
// ==========================================
const STORAGE_KEYS = {
  activeMember: "custl_active_member",
  notifyEnabled: "custl_notify_enabled",
  notifiedMilestone: "custl_notified_milestone",
  showLongEvents: "custl_show_long_events",
  showTaskDueDates: "custl_show_task_due_dates"
};

function storageGet(key, fallback = "") {
  try {
    const val = localStorage.getItem(key);
    return val === null ? fallback : val;
  } catch {
    return fallback;
  }
}

function storageSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage errors (e.g. private browsing restrictions)
  }
}

function refreshIcons() {
  if (window.lucide) {
    window.lucide.createIcons();
  }
}

function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function isSafeUrl(url) {
  try {
    const parsed = new URL(url, window.location.origin);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function stripEmojis(str) {
  return String(str ?? "")
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

// อนุญาตเฉพาะแท็ก <strong> จาก Log เก่า และ escape โค้ดอันตรายอื่นๆ ทั้งหมด
function formatSafeLogMessage(raw) {
  const cleaned = stripEmojis(raw);
  return escapeHtml(cleaned)
    .replaceAll("&lt;strong&gt;", "<strong>")
    .replaceAll("&lt;/strong&gt;", "</strong>");
}

function getThaiInitial(name) {
  const clean = String(name ?? "").trim();
  if (!clean) return "?";
  const m = clean.match(/[ก-ฮA-Za-z0-9]/);
  return m ? m[0].toUpperCase() : Array.from(clean)[0];
}

// ป้องกันบั๊ก UTC เลื่อนวัน (เช่น เวลา 01:51 น. ไทย ไม่ให้กลายเป็นเมื่อวาน)
function toLocalIso(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseLocalDate(isoStr) {
  if (!isoStr || !/^\d{4}-\d{2}-\d{2}$/.test(isoStr)) return null;
  const [y, m, d] = isoStr.split("-").map(Number);
  return new Date(y, m - 1, d);
}

const thaiMonths = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
];

const thaiMonthsShort = [
  "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
  "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."
];

function formatThaiDate(dateStr) {
  const d = parseLocalDate(dateStr);
  if (!d) return dateStr || "-";
  return `${d.getDate()} ${thaiMonths[d.getMonth()]} ${d.getFullYear() + 543}`;
}

function formatShortThaiDate(dateStr) {
  const d = parseLocalDate(dateStr);
  if (!d) return "";
  return `${d.getDate()} ${thaiMonthsShort[d.getMonth()]}`;
}

function showToast(message, type = "info") {
  const container = document.getElementById("toastContainer");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = `toast ${type}`;

  const iconName =
    type === "success" ? "check-circle-2" :
    type === "warning" ? "alert-triangle" :
    type === "error" ? "alert-octagon" : "info";

  toast.innerHTML = `<i data-lucide="${iconName}" style="width:16px;height:16px;flex-shrink:0;"></i><span>${escapeHtml(message)}</span>`;
  container.appendChild(toast);
  refreshIcons();

  setTimeout(() => {
    toast.classList.add("hiding");
    setTimeout(() => toast.remove(), 220);
  }, 2800);
}

async function copyTextSafe(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea copy
    }
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.cssText = "position:fixed;left:-9999px;top:-9999px;";
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

// ==========================================
// 1. Modals & Online/Error Sync Status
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

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    document.querySelectorAll(".modal-backdrop:not(.hidden)").forEach((m) => {
      m.classList.add("hidden");
    });
  }
});

const syncBadge = document.getElementById("syncStatus");
const syncStatusText = document.getElementById("syncStatusText");

function setSyncOnline() {
  if (!syncBadge || !syncStatusText) return;
  if (!navigator.onLine) {
    setSyncOffline();
    return;
  }
  syncBadge.classList.remove("error", "offline");
  syncBadge.classList.add("online");
  syncStatusText.textContent = "Cloud Synced";
}

function setSyncOffline() {
  if (!syncBadge || !syncStatusText) return;
  syncBadge.classList.remove("online", "error");
  syncBadge.classList.add("offline");
  syncStatusText.textContent = "ออฟไลน์ (รอเชื่อมต่อ)";
}

function setSyncError(context, err) {
  console.error(`[Firestore ${context}]`, err);
  if (!syncBadge || !syncStatusText) return;
  syncBadge.classList.remove("online", "offline");
  syncBadge.classList.add("error");
  syncStatusText.textContent = "ซิงก์ขัดข้อง";
}

window.addEventListener("online", () => {
  setSyncOnline();
  showToast("กลับมาออนไลน์แล้ว", "success");
});
window.addEventListener("offline", () => {
  setSyncOffline();
  showToast("อินเทอร์เน็ตหลุดชั่วคราว", "warning");
});

// ==========================================
// 2. App State & Constants
// ==========================================
const PHASES = [
  "Qualifying (20 ธ.ค.)",
  "Workshop 1–3",
  "Semi-final (7 ก.พ.)",
  "Mentoring Session",
  "Final Pitch (28 มี.ค.)"
];

const milestones = [
  {
    id: "ms-qualify",
    iso: "2026-12-20T23:00:00+07:00",
    dateStr: "2026-12-20",
    title: "ปิดรับสมัคร & ส่งผลงาน",
    shortMeta: "Submission • 20 ธ.ค. 23:00 น.",
    bannerHtml: `<strong>สำคัญ:</strong> กรอกฟอร์มสมัครแล้วอย่าลืมส่งผลงานแยกใน <strong>Submission Form</strong> ภายในวันที่ 20 ธ.ค. 2026 เวลา 23:00 น.`,
    color: "rose"
  },
  {
    id: "ms-announce",
    iso: "2027-01-07T09:00:00+07:00",
    dateStr: "2027-01-07",
    title: "ประกาศผลทีมเข้ารอบ",
    shortMeta: "ประกาศผล • 7 ม.ค. 2570",
    bannerHtml: `<strong>ถัดไป:</strong> เตรียมรอประกาศผลทีมที่ผ่านเข้ารอบ <strong>Qualifying Teams</strong> วันที่ 7 ม.ค. 2570`,
    color: "blue"
  },
  {
    id: "ms-ws1",
    iso: "2027-01-16T09:00:00+07:00",
    dateStr: "2027-01-16",
    title: "Workshop 1",
    shortMeta: "อบรมครั้งที่ 1 • 16 ม.ค. 2570",
    bannerHtml: `<strong>เตรียมตัว:</strong> ใกล้ถึง <strong>Workshop 1</strong> วันที่ 16 ม.ค. 2570 ตรวจสอบเอกสารและผู้เข้าอบรมให้พร้อม`,
    color: "blue"
  },
  {
    id: "ms-ws2",
    iso: "2027-01-23T09:00:00+07:00",
    dateStr: "2027-01-23",
    title: "Workshop 2",
    shortMeta: "อบรมครั้งที่ 2 • 23 ม.ค. 2570",
    bannerHtml: `<strong>เตรียมตัว:</strong> ใกล้ถึง <strong>Workshop 2</strong> วันที่ 23 ม.ค. 2570 สรุปความคืบหน้าโมเดลธุรกิจก่อนเข้าคลาส`,
    color: "blue"
  },
  {
    id: "ms-ws3",
    iso: "2027-01-30T09:00:00+07:00",
    dateStr: "2027-01-30",
    title: "Workshop 3",
    shortMeta: "อบรมครั้งที่ 3 • 30 ม.ค. 2570",
    bannerHtml: `<strong>เตรียมตัว:</strong> <strong>Workshop 3</strong> วันที่ 30 ม.ค. 2570 โค้งสุดท้ายก่อนรอบ Semi-final Pitch`,
    color: "blue"
  },
  {
    id: "ms-semi",
    iso: "2027-02-07T09:00:00+07:00",
    dateStr: "2027-02-07",
    title: "Semi-final Pitch",
    shortMeta: "คัด 5 ทีม • 7 ก.พ. 2570",
    bannerHtml: `<strong>รอบสำคัญ:</strong> <strong>Semi-final Pitch</strong> วันที่ 7 ก.พ. 2570 คัดเลือก 5 ทีมตัวแทนจุฬาฯ`,
    color: "rose"
  },
  {
    id: "ms-mentor",
    iso: "2027-03-05T09:00:00+07:00",
    dateStr: "2027-03-05",
    title: "เริ่ม Mentoring Session",
    shortMeta: "ช่วง Mentor • 5–26 มี.ค. 2570",
    bannerHtml: `<strong>เตรียมตัว:</strong> ช่วงรับคำปรึกษาจาก <strong>Mentor</strong> เริ่มวันที่ 5 มี.ค. 2570 เตรียมคำถามและเดโมให้พร้อม`,
    color: "emerald"
  },
  {
    id: "ms-final",
    iso: "2027-03-28T09:00:00+07:00",
    dateStr: "2027-03-28",
    title: "Final Pitch",
    shortMeta: "รอบชิงชนะเลิศ • 28 มี.ค. 2570",
    bannerHtml: `<strong>โค้งสุดท้าย:</strong> <strong>Final Pitch</strong> วันที่ 28 มี.ค. 2570 ชิงเงินรางวัลรวมสูงสุด 50,000 บาท`,
    color: "rose"
  }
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

const statusLabels = {
  todo: "ยังไม่เริ่ม",
  doing: "กำลังทำ",
  done: "เสร็จแล้ว"
};

let activeView = "view-tasks";
let activeMember = storageGet(STORAGE_KEYS.activeMember, "");
let teamProfile = { teamName: "ByteForge", projectName: "", pitch: "" };
let firestoreMembers = [];
let allTasks = [];
let allActivities = [];
let customNotices = [];
let customEvents = [];
let customLinks = [];

let currentTaskFilter = "all";
let searchQuery = "";
let activeTaskId = null;
let currentNoticeFilter = "all";
let currentActivityFilter = "all";
let currentUrgencyLevel = "";
let currentMilestoneId = "";

let tasksHydrated = false;
let noticesHydrated = false;
let notifyEnabled = storageGet(STORAGE_KEYS.notifyEnabled, "0") === "1";

// ==========================================
// 3. Browser Notifications
// ==========================================
const btnToggleNotify = document.getElementById("btnToggleNotify");

function updateNotifyButtonUI() {
  if (!btnToggleNotify) return;
  const active = notifyEnabled && "Notification" in window && Notification.permission === "granted";
  btnToggleNotify.classList.toggle("active", active);
  btnToggleNotify.innerHTML = `<i data-lucide="${active ? "bell-ring" : "bell"}"></i>`;
  btnToggleNotify.title = active
    ? "เปิดการแจ้งเตือนอยู่ (คลิกเพื่อปิด)"
    : "เปิดการแจ้งเตือนบนเบราว์เซอร์";
  refreshIcons();
}

function sendBrowserNotification(title, body) {
  if (!notifyEnabled || !("Notification" in window) || Notification.permission !== "granted") return;
  try {
    new Notification(title, { body, tag: `custl-${Date.now()}` });
  } catch {
    // Ignore on browsers requiring service worker for Notification constructor
  }
}

btnToggleNotify.onclick = async () => {
  if (!("Notification" in window)) {
    showToast("เบราว์เซอร์นี้ไม่รองรับการแจ้งเตือน", "warning");
    return;
  }
  if (notifyEnabled) {
    notifyEnabled = false;
    storageSet(STORAGE_KEYS.notifyEnabled, "0");
    updateNotifyButtonUI();
    showToast("ปิดการแจ้งเตือนบนเบราว์เซอร์แล้ว", "info");
    return;
  }
  const perm = await Notification.requestPermission();
  if (perm === "granted") {
    notifyEnabled = true;
    storageSet(STORAGE_KEYS.notifyEnabled, "1");
    updateNotifyButtonUI();
    showToast("เปิดการแจ้งเตือนสำเร็จ", "success");
    sendBrowserNotification("CU-STL OPS 2027", "พร้อมแจ้งเตือนเดดไลน์และอัปเดตสำคัญของทีมแล้ว");
  } else {
    showToast("กรุณาอนุญาตการแจ้งเตือนในการตั้งค่าเบราว์เซอร์", "warning");
  }
};
updateNotifyButtonUI();

// ==========================================
// 4. Activity Log (Real-time + Lucide Icons)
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
    console.error("Activity log error:", err);
  }
}

function getActivityIcon(type, msg = "") {
  if (type === "done") return "check-circle-2";
  if (type === "event") return "calendar-days";
  if (type === "progress") return "message-square-text";
  if (msg.includes("ลิงก์")) return "link-2";
  if (msg.includes("ข้อมูลทีม")) return "users";
  if (msg.includes("ประกาศ")) return "megaphone";
  if (msg.includes("ลบ")) return "trash-2";
  if (msg.includes("แก้ไข")) return "pencil";
  return "plus-circle";
}

function formatActivityTime(createdAt) {
  if (!createdAt?.toDate) return "เมื่อสักครู่";
  return `${createdAt.toDate().toLocaleString("th-TH", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  })} น.`;
}

function renderActivities() {
  const feed = document.getElementById("activityFeed");
  const mini = document.getElementById("miniActivityList");

  const filtered = allActivities.filter(
    (act) => currentActivityFilter === "all" || (act.type || "task") === currentActivityFilter
  );

  if (feed) {
    feed.innerHTML = "";
    if (filtered.length === 0) {
      feed.innerHTML = `<div class="empty-state">ยังไม่มีประวัติความเคลื่อนไหวในหมวดนี้</div>`;
    } else {
      filtered.forEach((act) => {
        const type = act.type || "task";
        const iconName = getActivityIcon(type, act.message || "");
        const item = document.createElement("div");
        item.className = "act-item";
        item.innerHTML = `
          <div class="act-icon-box type-${escapeHtml(type)}">
            <i data-lucide="${iconName}"></i>
          </div>
          <div class="act-content">
            <div class="act-msg">${formatSafeLogMessage(act.message)}</div>
            <div class="act-time">${formatActivityTime(act.createdAt)}</div>
          </div>
        `;
        feed.appendChild(item);
      });
    }
  }

  if (mini) {
    mini.innerHTML = "";
    const recent = allActivities.slice(0, 4);
    if (recent.length === 0) {
      mini.innerHTML = `<div class="muted" style="font-size:12px;">ยังไม่มีอัปเดตล่าสุด</div>`;
    } else {
      recent.forEach((act) => {
        const type = act.type || "task";
        const iconName = getActivityIcon(type, act.message || "");
        const item = document.createElement("div");
        item.className = "mini-act-item";
        item.innerHTML = `
          <div class="mini-act-icon ${escapeHtml(type)}">
            <i data-lucide="${iconName}"></i>
          </div>
          <div class="mini-act-body">
            <div class="mini-act-text">${formatSafeLogMessage(act.message)}</div>
            <div class="mini-act-time">${formatActivityTime(act.createdAt)}</div>
          </div>
        `;
        mini.appendChild(item);
      });
    }
  }

  refreshIcons();
}

document.getElementById("activityFilter").onchange = (e) => {
  currentActivityFilter = e.target.value;
  renderActivities();
};

onSnapshot(
  query(activitiesCol, orderBy("createdAt", "desc"), limit(50)),
  (snap) => {
    setSyncOnline();
    allActivities = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderActivities();
  },
  (err) => setSyncError("activities", err)
);

// ==========================================
// 5. Sidebar Navigation & Dynamic Topbar Action
// ==========================================
const viewMeta = {
  "view-tasks": {
    title: "งานทีม",
    subtitle: "ติดตามสถานะและความคืบหน้าของทีมแบบเรียลไทม์",
    actionText: "เพิ่มงานใหม่",
    actionFn: () => openTaskModal()
  },
  "view-calendar": {
    title: "ปฏิทิน",
    subtitle: "ตารางนัดหมายและเดดไลน์สำคัญตลอดการแข่งขัน",
    actionText: "เพิ่มนัดหมาย",
    actionFn: () => openEventModal()
  },
  "view-notices": {
    title: "ประกาศ & กติกา",
    subtitle: "เงื่อนไขโครงการ CU Startup Thailand League 2027 และประกาศทีม",
    actionText: "เขียนประกาศ",
    actionFn: () => openModal("noticeModal")
  },
  "view-activity": {
    title: "ประวัติการอัปเดต",
    subtitle: "บันทึกความเคลื่อนไหวทั้งหมดของทีมแบบอัตโนมัติ",
    actionText: "เพิ่มงานใหม่",
    actionFn: () => openTaskModal()
  },
  "view-links": {
    title: "ลิงก์ & เอกสาร",
    subtitle: "คลังไฟล์ Drive, Pitch Deck และช่องทางติดต่อโครงการ",
    actionText: "เพิ่มลิงก์ใหม่",
    actionFn: () => openModal("linkModal")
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
  activeView = viewId;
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
    document.getElementById("btnPrimaryActionText").textContent = meta.actionText;
  }

  closeSidebarMobile();
  refreshIcons();
}

document.getElementById("btnPrimaryAction").onclick = () => {
  viewMeta[activeView]?.actionFn?.();
};

document.querySelectorAll(".nav-item").forEach((btn) => {
  btn.onclick = () => switchView(btn.dataset.tab);
});

document.getElementById("btnGoToNotices").onclick = () => switchView("view-notices");
document.getElementById("btnJumpCalendar").onclick = () => switchView("view-calendar");
document.getElementById("btnJumpActivity").onclick = () => switchView("view-activity");

// ==========================================
// 6. Auto-Advancing Milestone Engine & Countdown
// ==========================================
function getNextMilestone(now = new Date()) {
  for (const ms of milestones) {
    const target = new Date(ms.iso);
    if (target > now) {
      return { milestone: ms, target, diff: target - now };
    }
  }
  const last = milestones[milestones.length - 1];
  return { milestone: last, target: new Date(last.iso), diff: 0, finished: true };
}

function updateCountdown() {
  const now = new Date();
  const { milestone, diff, finished } = getNextMilestone(now);

  const totalHours = diff / (1000 * 60 * 60);
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hrs = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const mins = Math.floor((diff / (1000 * 60)) % 60);

  let urgency = "normal";
  if (!finished) {
    if (totalHours <= 24) urgency = "urgent";
    else if (totalHours <= 72) urgency = "soon";
  }

  let mainText = "จบโครงการแล้ว";
  let kpiShort = "เสร็จสิ้น";
  if (!finished) {
    if (days >= 1) {
      mainText = `อีก ${days} วัน ${hrs} ชม.`;
      kpiShort = `${days} วัน ${hrs} ชม.`;
    } else if (hrs >= 1) {
      mainText = `อีก ${hrs} ชม. ${mins} นาที`;
      kpiShort = `${hrs} ชม. ${mins} น.`;
    } else {
      mainText = `อีก ${Math.max(1, mins)} นาที`;
      kpiShort = `${Math.max(1, mins)} นาที`;
    }
  }

  // Sidebar Mini Countdown
  const sbCard = document.getElementById("sidebarCountdown");
  if (sbCard) {
    sbCard.classList.remove("soon", "urgent");
    if (urgency !== "normal") sbCard.classList.add(urgency);
  }
  document.getElementById("cdLabel").textContent = finished ? "สถานะโครงการ" : milestone.title;
  document.getElementById("cdDaysText").textContent = mainText;
  document.getElementById("cdTargetMeta").textContent = milestone.shortMeta;

  // KPI Card #4
  const kpiCard = document.getElementById("kpiDeadlineCard");
  if (kpiCard) {
    kpiCard.classList.remove("soon", "urgent");
    if (urgency !== "normal") kpiCard.classList.add(urgency);
  }
  document.getElementById("kpiDeadlineMain").textContent = kpiShort;
  document.getElementById("kpiDeadlineSub").textContent = milestone.shortMeta;

  // Dynamic Urgency Banner
  const banner = document.getElementById("urgencyBanner");
  if (banner && (urgency !== currentUrgencyLevel || milestone.id !== currentMilestoneId)) {
    currentUrgencyLevel = urgency;
    currentMilestoneId = milestone.id;
    banner.className = `urgency-banner ${urgency}`;
    const iconName =
      urgency === "urgent" ? "flame" :
      urgency === "soon" ? "clock-alert" : "alert-circle";
    banner.querySelector(".urgency-icon-wrap").innerHTML = `<i data-lucide="${iconName}"></i>`;
    document.getElementById("urgencyText").innerHTML = finished
      ? `<strong>เสร็จสิ้นโครงการ:</strong> ขอบคุณสมาชิกทุกคนที่ร่วมสร้างผลงานมาด้วยกันตลอด CU Startup Thailand League 2027`
      : milestone.bannerHtml;
    refreshIcons();
  }

  // แจ้งเตือนเบราว์เซอร์เมื่อใกล้เดดไลน์ (< 24 ชม.) วันละครั้ง
  if (!finished && totalHours <= 24 && notifyEnabled) {
    const notifyKey = `${milestone.id}_${toLocalIso(now)}`;
    if (storageGet(STORAGE_KEYS.notifiedMilestone) !== notifyKey) {
      storageSet(STORAGE_KEYS.notifiedMilestone, notifyKey);
      sendBrowserNotification(`โค้งสุดท้าย: ${milestone.title}`, `เหลือเวลาอีก ${mainText} (${milestone.shortMeta})`);
    }
  }

  renderUpcomingMilestones(now);
}

function renderUpcomingMilestones(now = new Date()) {
  const box = document.getElementById("upcomingMilestonesList");
  if (!box) return;
  box.innerHTML = "";

  const upcoming = milestones
    .filter((ms) => new Date(ms.iso) > now)
    .slice(0, 3);

  if (upcoming.length === 0) {
    box.innerHTML = `<div class="muted" style="font-size:12px;">ไม่มีเดดไลน์คงเหลือแล้ว</div>`;
    return;
  }

  upcoming.forEach((ms) => {
    const daysLeft = Math.max(0, Math.ceil((new Date(ms.iso) - now) / (1000 * 60 * 60 * 24)));
    const item = document.createElement("div");
    item.className = "mini-ms-item";
    item.innerHTML = `
      <span class="mini-ms-dot ${escapeHtml(ms.color)}"></span>
      <div class="mini-ms-body">
        <div class="mini-ms-title">${escapeHtml(ms.title)}</div>
        <div class="mini-ms-date">${formatShortThaiDate(ms.dateStr)}</div>
      </div>
      <span class="mini-ms-days">${daysLeft === 0 ? "วันนี้" : `อีก ${daysLeft} วัน`}</span>
    `;
    item.onclick = () => {
      const targetDate = parseLocalDate(ms.dateStr);
      if (targetDate) {
        calYear = targetDate.getFullYear();
        calMonth = targetDate.getMonth();
        renderCalendar();
      }
      switchView("view-calendar");
    };
    box.appendChild(item);
  });
}

// ==========================================
// 7. Zero-Friction Roster (เลือกชื่อตัวเอง ไม่ต้องล็อกอิน)
// ==========================================
const membersCol = collection(db, "team_members");
const defaultMembers = ["เป้อ", "มีน"];

function getCombinedMembers() {
  const map = new Map();
  defaultMembers.forEach((n) => map.set(n.toLowerCase(), { name: n, id: null }));
  firestoreMembers.forEach((m) => {
    const name = (m.name || "").trim();
    if (name) map.set(name.toLowerCase(), { name, id: m.id });
  });
  allTasks.forEach((t) => {
    (t.assignee || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((n) => {
        if (!map.has(n.toLowerCase())) map.set(n.toLowerCase(), { name: n, id: null });
      });
  });
  return Array.from(map.values());
}

function updateActiveMemberUI() {
  const avatar = document.getElementById("activeMemberAvatar");
  const nameEl = document.getElementById("activeMemberName");
  if (activeMember) {
    avatar.textContent = getThaiInitial(activeMember);
    nameEl.textContent = activeMember;
  } else {
    avatar.textContent = "?";
    nameEl.textContent = "เลือกชื่อของคุณ";
  }

  const updaterInput = document.getElementById("inputUpdaterName");
  if (updaterInput && activeMember && !updaterInput.value) {
    updaterInput.value = activeMember;
  }
}

function renderMemberPicker() {
  const members = getCombinedMembers();

  // Populate datalist for autocomplete
  const datalist = document.getElementById("memberDatalist");
  if (datalist) {
    datalist.innerHTML = members
      .map((m) => `<option value="${escapeHtml(m.name)}"></option>`)
      .join("");
  }

  // Populate picker modal
  const grid = document.getElementById("memberPickerGrid");
  if (!grid) return;
  grid.innerHTML = "";

  members.forEach((m) => {
    const isActive = activeMember && m.name.toLowerCase() === activeMember.toLowerCase();
    const card = document.createElement("button");
    card.type = "button";
    card.className = `member-option ${isActive ? "active" : ""}`;
    card.innerHTML = `
      <span class="member-option-avatar">${escapeHtml(getThaiInitial(m.name))}</span>
      <span class="member-option-name">${escapeHtml(m.name)}</span>
      ${m.id ? `<span class="member-option-del" title="ลบออกจากรายชื่อ">×</span>` : ""}
    `;
    card.onclick = (e) => {
      if (e.target.classList.contains("member-option-del")) {
        e.stopPropagation();
        if (confirm(`ลบชื่อ "${m.name}" ออกจากรายชื่อทีม?`)) {
          deleteDoc(doc(db, "team_members", m.id))
            .then(() => {
              if (activeMember.toLowerCase() === m.name.toLowerCase()) {
                activeMember = "";
                storageSet(STORAGE_KEYS.activeMember, "");
                updateActiveMemberUI();
              }
              showToast(`ลบ "${m.name}" แล้ว`, "info");
            })
            .catch(() => showToast("ลบรายชื่อไม่สำเร็จ", "error"));
        }
        return;
      }
      activeMember = m.name;
      storageSet(STORAGE_KEYS.activeMember, m.name);
      updateActiveMemberUI();
      renderTasks();
      renderMemberPicker();
      closeModal("memberModal");
      showToast(`ใช้งานในชื่อ "${m.name}" แล้ว`, "success");
    };
    grid.appendChild(card);
  });
}

document.getElementById("btnSwitchMember").onclick = () => {
  renderMemberPicker();
  openModal("memberModal");
};

document.getElementById("addMemberForm").onsubmit = async (e) => {
  e.preventDefault();
  const input = document.getElementById("inputNewMemberName");
  const name = input.value.trim();
  if (!name) return;

  try {
    await addDoc(membersCol, { name, createdAt: serverTimestamp() });
    activeMember = name;
    storageSet(STORAGE_KEYS.activeMember, name);
    updateActiveMemberUI();
    renderTasks();
    input.value = "";
    closeModal("memberModal");
    showToast(`เพิ่ม "${name}" และเลือกใช้งานแล้ว`, "success");
  } catch (err) {
    console.error(err);
    showToast("เพิ่มสมาชิกไม่สำเร็จ ตรวจสอบการเชื่อมต่อ", "error");
  }
};

onSnapshot(
  membersCol,
  (snap) => {
    setSyncOnline();
    firestoreMembers = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.createdAt?.seconds || 0) - (b.createdAt?.seconds || 0));
    renderMemberPicker();
  },
  (err) => setSyncError("team_members", err)
);

updateActiveMemberUI();

// ==========================================
// 8. Team Profile & Pitch
// ==========================================
const teamDocRef = doc(db, "team_profile", "main");

onSnapshot(
  teamDocRef,
  (snap) => {
    setSyncOnline();
    if (snap.exists()) {
      const d = snap.data();
      teamProfile = {
        teamName: (d.teamName || "").trim(),
        projectName: (d.projectName || "").trim(),
        pitch: (d.pitch || "").trim()
      };
      const cleanProject =
        teamProfile.projectName && !/^[.\-_\s]+$/.test(teamProfile.projectName)
          ? teamProfile.projectName
          : "คลิกตั้งค่าทีม & Pitch";

      document.getElementById("displayTeamName").textContent = teamProfile.teamName || "ยังไม่ได้ตั้งชื่อทีม";
      document.getElementById("displayProjectName").textContent = cleanProject;
      document.getElementById("inputTeamName").value = teamProfile.teamName;
      document.getElementById("inputProjectName").value = teamProfile.projectName;
      document.getElementById("inputPitch").value = teamProfile.pitch;
    }
  },
  (err) => setSyncError("team_profile", err)
);

document.getElementById("btnEditTeam").onclick = () => openModal("teamModal");

document.getElementById("teamForm").onsubmit = async (e) => {
  e.preventDefault();
  const teamName = document.getElementById("inputTeamName").value.trim();
  const projectName = document.getElementById("inputProjectName").value.trim();
  const pitch = document.getElementById("inputPitch").value.trim();

  try {
    await setDoc(teamDocRef, {
      teamName,
      projectName,
      pitch,
      updatedAt: serverTimestamp()
    });
    const projectSuffix =
      projectName && !/^[.\-_\s]+$/.test(projectName) ? ` (${escapeHtml(projectName)})` : "";
    await logTeamActivity("task", `อัปเดตข้อมูลทีม <strong>${escapeHtml(teamName)}</strong>${projectSuffix}`);
    closeModal("teamModal");
    showToast("บันทึกข้อมูลทีมแล้ว", "success");
  } catch (err) {
    console.error(err);
    showToast("บันทึกข้อมูลทีมไม่สำเร็จ", "error");
  }
};

// ==========================================
// 9. Tasks Engine (Priority, Due Date, Edit, 1-Click Toggle)
// ==========================================
const tasksCol = collection(db, "tasks");

function openTaskModal(task = null) {
  const heading = document.getElementById("taskModalHeading");
  const submitBtn = document.getElementById("taskSubmitLabel");
  const editId = document.getElementById("taskEditId");

  if (task) {
    heading.textContent = "แก้ไขงาน";
    submitBtn.textContent = "บันทึกการแก้ไข";
    editId.value = task.id;
    document.getElementById("inputTaskTitle").value = task.title || "";
    document.getElementById("inputTaskAssignee").value = task.assignee || "";
    document.getElementById("inputTaskPhase").value = PHASES.includes(task.phase) ? task.phase : PHASES[0];
    document.getElementById("inputTaskStatus").value = task.status || "todo";
    document.getElementById("inputTaskPriority").value = task.priority || "normal";
    document.getElementById("inputTaskDueDate").value = task.dueDate || "";
  } else {
    heading.textContent = "เพิ่มงานใหม่";
    submitBtn.textContent = "สร้างงาน";
    editId.value = "";
    document.getElementById("taskForm").reset();
    document.getElementById("inputTaskPriority").value = "normal";
    if (activeMember) {
      document.getElementById("inputTaskAssignee").value = activeMember;
    }
  }
  openModal("taskModal");
}

document.getElementById("taskForm").onsubmit = async (e) => {
  e.preventDefault();
  const editId = document.getElementById("taskEditId").value;
  const title = document.getElementById("inputTaskTitle").value.trim();
  const assignee = document.getElementById("inputTaskAssignee").value.trim();
  const phase = document.getElementById("inputTaskPhase").value;
  const status = document.getElementById("inputTaskStatus").value;
  const priority = document.getElementById("inputTaskPriority").value;
  const dueDate = document.getElementById("inputTaskDueDate").value;

  if (!title || !assignee) return;

  try {
    if (editId) {
      await updateDoc(doc(db, "tasks", editId), {
        title,
        assignee,
        phase,
        status,
        priority,
        dueDate,
        updatedAt: serverTimestamp()
      });
      await logTeamActivity("task", `แก้ไขงาน <strong>"${escapeHtml(title)}"</strong>`);
      showToast("แก้ไขงานเรียบร้อยแล้ว", "success");
    } else {
      await addDoc(tasksCol, {
        title,
        assignee,
        phase,
        status,
        priority,
        dueDate,
        updates: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      await logTeamActivity(
        "task",
        `เพิ่มงานใหม่ <strong>"${escapeHtml(title)}"</strong> (ผู้รับผิดชอบ: ${escapeHtml(assignee)})`
      );
      showToast("สร้างงานใหม่เรียบร้อยแล้ว", "success");
    }
    e.target.reset();
    closeModal("taskModal");
  } catch (err) {
    console.error(err);
    showToast("บันทึกงานไม่สำเร็จ ตรวจสอบการเชื่อมต่อ", "error");
  }
};

document.getElementById("inputSearchTask").oninput = (e) => {
  searchQuery = e.target.value.trim().toLowerCase();
  renderTasks();
};

document.querySelectorAll("[data-filter]").forEach((chip) => {
  chip.onclick = () => {
    const targetFilter = chip.dataset.filter;
    if (targetFilter === "mine" && !activeMember) {
      showToast("เลือกชื่อของคุณก่อนเพื่อกรองงานของฉัน", "info");
      renderMemberPicker();
      openModal("memberModal");
      return;
    }
    document.querySelectorAll("[data-filter]").forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
    currentTaskFilter = targetFilter;
    renderTasks();
  };
});

function isMyTask(task) {
  if (!activeMember) return false;
  return (task.assignee || "").toLowerCase().includes(activeMember.toLowerCase());
}

function getDueState(dueDate, status) {
  if (!dueDate || status === "done") return { cls: "", label: dueDate ? `ส่ง ${formatShortThaiDate(dueDate)}` : "" };
  const todayIso = toLocalIso(new Date());
  const due = parseLocalDate(dueDate);
  const today = parseLocalDate(todayIso);
  if (!due || !today) return { cls: "", label: "" };

  const diffDays = Math.round((due - today) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return { cls: "overdue", label: `เลยกำหนด (${formatShortThaiDate(dueDate)})` };
  if (diffDays === 0) return { cls: "overdue", label: "ส่งวันนี้" };
  if (diffDays <= 3) return { cls: "soon", label: `อีก ${diffDays} วัน (${formatShortThaiDate(dueDate)})` };
  return { cls: "", label: `ส่ง ${formatShortThaiDate(dueDate)}` };
}

function cycleTaskStatus(task) {
  const cur = task.status || "todo";
  const next = cur === "todo" ? "doing" : cur === "doing" ? "done" : "todo";
  updateDoc(doc(db, "tasks", task.id), {
    status: next,
    updatedAt: serverTimestamp()
  })
    .then(() => {
      const logType = next === "done" ? "done" : "progress";
      logTeamActivity(
        logType,
        `เปลี่ยนสถานะงาน <strong>"${escapeHtml(task.title)}"</strong> เป็น ${statusLabels[next]}`
      );
      showToast(`"${task.title}" → ${statusLabels[next]}`, next === "done" ? "success" : "info");
    })
    .catch(() => showToast("เปลี่ยนสถานะไม่สำเร็จ", "error"));
}

function renderPhaseProgress() {
  const box = document.getElementById("phaseProgressList");
  if (!box) return;
  box.innerHTML = "";

  const phaseSet = new Set(PHASES);
  allTasks.forEach((t) => {
    if (t.phase && !phaseSet.has(t.phase)) phaseSet.add(t.phase);
  });

  Array.from(phaseSet).forEach((phase) => {
    const items = allTasks.filter((t) => t.phase === phase);
    const total = items.length;
    const done = items.filter((t) => t.status === "done").length;
    const pct = total === 0 ? 0 : Math.round((done / total) * 100);

    const div = document.createElement("div");
    div.className = "phase-prog-item";
    div.innerHTML = `
      <div class="phase-prog-top">
        <span>${escapeHtml(phase)}</span>
        <strong>${total === 0 ? "-" : `${done}/${total} (${pct}%)`}</strong>
      </div>
      <div class="phase-prog-track">
        <div class="phase-prog-fill" style="width:${pct}%"></div>
      </div>
    `;
    box.appendChild(div);
  });
}

function renderTasks() {
  const total = allTasks.length;
  const doingCount = allTasks.filter((t) => t.status === "doing").length;
  const doneCount = allTasks.filter((t) => t.status === "done").length;
  const urgentPending = allTasks.filter((t) => t.priority === "urgent" && t.status !== "done").length;
  const myTasksCount = activeMember ? allTasks.filter((t) => isMyTask(t) && t.status !== "done").length : 0;
  const pct = total === 0 ? 0 : Math.round((doneCount / total) * 100);

  document.getElementById("kpiPercent").textContent = `${pct}%`;
  document.getElementById("kpiBar").style.width = `${pct}%`;
  document.getElementById("kpiProgressMeta").textContent = `เสร็จ ${doneCount} จาก ${total} งาน`;

  document.getElementById("kpiMyTasks").textContent = activeMember ? myTasksCount : total - doneCount;
  document.getElementById("kpiTotalSub").textContent = activeMember
    ? `งานค้างของ${activeMember} (ทั้งหมด ${total})`
    : `งานค้างทั้งหมด (จาก ${total} รายการ)`;

  document.getElementById("kpiDoingTasks").textContent = doingCount;
  document.getElementById("kpiUrgentSub").textContent = `งานด่วนค้าง ${urgentPending} รายการ`;
  document.getElementById("navTaskCount").textContent = total - doneCount;

  renderPhaseProgress();

  const list = document.getElementById("taskList");
  list.innerHTML = "";

  const sorted = [...allTasks].sort((a, b) => {
    const aDone = a.status === "done" ? 1 : 0;
    const bDone = b.status === "done" ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;

    const aUrg = a.priority === "urgent" ? 0 : 1;
    const bUrg = b.priority === "urgent" ? 0 : 1;
    if (aUrg !== bUrg) return aUrg - bUrg;

    if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
    if (a.dueDate) return -1;
    if (b.dueDate) return 1;
    return (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0);
  });

  const filtered = sorted.filter((t) => {
    const st = t.status || "todo";
    const matchFilter =
      currentTaskFilter === "all" ||
      (currentTaskFilter === "mine" && isMyTask(t)) ||
      (currentTaskFilter === "urgent" && t.priority === "urgent") ||
      st === currentTaskFilter;

    const matchSearch =
      !searchQuery ||
      (t.title || "").toLowerCase().includes(searchQuery) ||
      (t.assignee || "").toLowerCase().includes(searchQuery) ||
      (t.phase || "").toLowerCase().includes(searchQuery);

    return matchFilter && matchSearch;
  });

  if (filtered.length === 0) {
    list.innerHTML = `<div class="empty-state">ไม่พบรายการงานในหมวดนี้ กดปุ่ม <strong>+ เพิ่มงานใหม่</strong> มุมขวาบนเพื่อเริ่มต้นได้เลย</div>`;
    return;
  }

  filtered.forEach((task) => {
    const st = task.status || "todo";
    const isUrgent = task.priority === "urgent" && st !== "done";
    const updates = Array.isArray(task.updates) ? task.updates : [];
    const due = getDueState(task.dueDate, st);
    const checkIcon = st === "done" ? "check" : st === "doing" ? "minus" : "";

    const row = document.createElement("div");
    row.className = `task-row ${st} ${isUrgent ? "urgent" : ""}`;
    row.innerHTML = `
      <div>
        <button type="button" class="task-check-btn ${st}" title="คลิกเพื่อสลับสถานะ" aria-label="สลับสถานะงาน">
          ${checkIcon ? `<i data-lucide="${checkIcon}"></i>` : ""}
        </button>
      </div>
      <div class="task-title-cell">
        <div class="task-title-line">
          <strong>${escapeHtml(task.title)}</strong>
          ${task.priority === "urgent" ? `<span class="priority-badge">ด่วน</span>` : ""}
        </div>
        <span class="task-sub-meta">อัปเดต ${updates.length} รายการ</span>
      </div>
      <div>
        <span class="assignee-chip">
          <span class="assignee-dot">${escapeHtml(getThaiInitial(task.assignee))}</span>
          <span class="assignee-name">${escapeHtml(task.assignee || "-")}</span>
        </span>
      </div>
      <div class="phase-due-cell">
        <span class="phase-tag">${escapeHtml(task.phase || "ทั่วไป")}</span>
        ${due.label ? `<span class="due-meta ${due.cls}">${escapeHtml(due.label)}</span>` : ""}
      </div>
      <div><span class="status-pill ${st}">${statusLabels[st] || st}</span></div>
      <div class="text-right">
        <button class="btn btn-outline btn-sm" type="button">ดู</button>
      </div>
    `;

    row.querySelector(".task-check-btn").onclick = (e) => {
      e.stopPropagation();
      cycleTaskStatus(task);
    };
    row.onclick = () => openTaskDetail(task);
    list.appendChild(row);
  });

  refreshIcons();
}

function renderTaskDetailContent(task) {
  document.getElementById("tdPhase").textContent = task.phase || "ทั่วไป";
  document.getElementById("tdPriorityBadge").classList.toggle("hidden", task.priority !== "urgent");
  document.getElementById("tdTitle").textContent = task.title;
  document.getElementById("tdAssignee").textContent = task.assignee || "-";
  document.getElementById("tdDueDate").textContent = task.dueDate ? formatThaiDate(task.dueDate) : "ยังไม่ระบุ";
  document.getElementById("tdStatusSelect").value = task.status || "todo";

  const updaterInput = document.getElementById("inputUpdaterName");
  if (updaterInput && activeMember) {
    updaterInput.value = activeMember;
  }

  const updatesList = document.getElementById("tdUpdatesList");
  const updates = Array.isArray(task.updates) ? task.updates : [];
  if (updates.length === 0) {
    updatesList.innerHTML = `<div class="muted">ยังไม่มีโน้ตอัปเดตความคืบหน้าสำหรับงานนี้</div>`;
  } else {
    updatesList.innerHTML = updates
      .map(
        (u) => `<div class="td-update-item"><strong>${escapeHtml(u.by)}:</strong> ${escapeHtml(u.note)}<small>(${escapeHtml(u.at)})</small></div>`
      )
      .join("");
  }
}

function openTaskDetail(task) {
  activeTaskId = task.id;
  renderTaskDetailContent(task);
  openModal("taskDetailModal");
}

document.getElementById("tdStatusSelect").onchange = async (e) => {
  if (!activeTaskId) return;
  const newStatus = e.target.value;
  const task = allTasks.find((t) => t.id === activeTaskId);
  try {
    await updateDoc(doc(db, "tasks", activeTaskId), {
      status: newStatus,
      updatedAt: serverTimestamp()
    });
    if (task) {
      const logType = newStatus === "done" ? "done" : "progress";
      await logTeamActivity(
        logType,
        `เปลี่ยนสถานะงาน <strong>"${escapeHtml(task.title)}"</strong> เป็น ${statusLabels[newStatus]}`
      );
    }
    showToast(`อัปเดตสถานะเป็น "${statusLabels[newStatus]}"`, "success");
  } catch {
    showToast("เปลี่ยนสถานะไม่สำเร็จ", "error");
  }
};

document.getElementById("btnEditTask").onclick = () => {
  if (!activeTaskId) return;
  const task = allTasks.find((t) => t.id === activeTaskId);
  if (!task) return;
  closeModal("taskDetailModal");
  openTaskModal(task);
};

document.getElementById("btnDeleteTask").onclick = async () => {
  if (!activeTaskId) return;
  const task = allTasks.find((t) => t.id === activeTaskId);
  if (!task || !confirm(`ยืนยันลบงาน "${task.title}" หรือไม่?`)) return;

  try {
    await deleteDoc(doc(db, "tasks", activeTaskId));
    await logTeamActivity("task", `ลบงาน <strong>"${escapeHtml(task.title)}"</strong>`);
    activeTaskId = null;
    closeModal("taskDetailModal");
    showToast("ลบงานเรียบร้อยแล้ว", "info");
  } catch {
    showToast("ลบงานไม่สำเร็จ", "error");
  }
};

document.getElementById("progressForm").onsubmit = async (e) => {
  e.preventDefault();
  if (!activeTaskId) return;
  const by = document.getElementById("inputUpdaterName").value.trim();
  const note = document.getElementById("inputProgressNote").value.trim();
  if (!by || !note) return;

  const at = new Date().toLocaleString("th-TH", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  });
  const task = allTasks.find((t) => t.id === activeTaskId);

  try {
    await updateDoc(doc(db, "tasks", activeTaskId), {
      updates: arrayUnion({ by, note, at }),
      updatedAt: serverTimestamp()
    });
    if (task) {
      await logTeamActivity(
        "progress",
        `<strong>${escapeHtml(by)}</strong> อัปเดตงาน "${escapeHtml(task.title)}": ${escapeHtml(note)}`
      );
    }
    document.getElementById("inputProgressNote").value = "";
    showToast("บันทึกความคืบหน้าเรียบร้อยแล้ว", "success");
  } catch {
    showToast("บันทึกโน้ตไม่สำเร็จ", "error");
  }
};

onSnapshot(
  query(tasksCol, orderBy("createdAt", "desc")),
  (snap) => {
    setSyncOnline();
    if (tasksHydrated && document.hidden) {
      snap.docChanges().forEach((chg) => {
        if (chg.type === "added") {
          const d = chg.doc.data();
          sendBrowserNotification("มีงานใหม่ในทีม", `${d.title} (ผู้รับผิดชอบ: ${d.assignee})`);
        }
      });
    }
    tasksHydrated = true;

    allTasks = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderTasks();
    renderMemberPicker();
    renderCalendar();

    // อัปเดต modal ที่เปิดอยู่ให้สดทันทีแบบเรียลไทม์
    const detailModal = document.getElementById("taskDetailModal");
    if (activeTaskId && detailModal && !detailModal.classList.contains("hidden")) {
      const current = allTasks.find((t) => t.id === activeTaskId);
      if (current) renderTaskDetailContent(current);
    }
  },
  (err) => setSyncError("tasks", err)
);

// ==========================================
// 10. Copy Summary for LINE
// ==========================================
document.getElementById("btnCopyLineSummary").onclick = async () => {
  const { milestone, diff, finished } = getNextMilestone(new Date());
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hrs = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const timeLeft = finished ? "จบโครงการแล้ว" : days >= 1 ? `อีก ${days} วัน ${hrs} ชม.` : `อีก ${hrs} ชม.`;

  const total = allTasks.length;
  const done = allTasks.filter((t) => t.status === "done").length;
  const doing = allTasks.filter((t) => t.status === "doing").length;
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);

  const pending = allTasks
    .filter((t) => t.status !== "done")
    .sort((a, b) => (a.priority === "urgent" ? -1 : 1) - (b.priority === "urgent" ? -1 : 1))
    .slice(0, 5);

  const pendingLines =
    pending.length === 0
      ? "• ไม่มีงานค้างในระบบ 🎉"
      : pending
          .map((t) => {
            const tag = t.priority === "urgent" ? "[ด่วน] " : "";
            const st = statusLabels[t.status || "todo"];
            const due = t.dueDate ? ` (ส่ง ${formatShortThaiDate(t.dueDate)})` : "";
            return `• ${tag}${t.title} — ${t.assignee} [${st}]${due}`;
          })
          .join("\n");

  const nowStr = new Date().toLocaleString("th-TH", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  });

  const text = [
    `📌 สรุปสถานะทีม ${teamProfile.teamName || "CU-STL"} (${nowStr} น.)`,
    `⏳ เดดไลน์ถัดไป: ${milestone.title} (${timeLeft})`,
    `📊 ความคืบหน้า: ${pct}% (เสร็จ ${done}/${total} • กำลังทำ ${doing})`,
    "",
    `📝 งานที่ต้องติดตาม:`,
    pendingLines,
    "",
    `🔗 เปิดหน้าเว็บทีม: ${window.location.href}`
  ].join("\n");

  const ok = await copyTextSafe(text);
  showToast(ok ? "คัดลอกสรุปส่ง LINE แล้ว!" : "คัดลอกไม่สำเร็จ กรุณาลองอีกครั้ง", ok ? "success" : "error");
};

// ==========================================
// 11. Announcements & Rules (with Category Filter)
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

document.querySelectorAll("[data-notice-filter]").forEach((chip) => {
  chip.onclick = () => {
    document.querySelectorAll("[data-notice-filter]").forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
    currentNoticeFilter = chip.dataset.noticeFilter;
    renderNotices();
  };
});

document.getElementById("announceForm").onsubmit = async (e) => {
  e.preventDefault();
  const title = document.getElementById("inputAnnounceTitle").value.trim();
  const text = document.getElementById("inputAnnounceText").value.trim();
  if (!title || !text) return;

  try {
    await addDoc(announceCol, {
      category: document.getElementById("inputAnnounceCategory").value,
      title,
      text,
      createdAt: serverTimestamp()
    });
    await logTeamActivity("task", `โพสต์ประกาศใหม่: <strong>${escapeHtml(title)}</strong>`);
    e.target.reset();
    closeModal("noticeModal");
    showToast("โพสต์ประกาศใหม่แล้ว", "success");
  } catch {
    showToast("โพสต์ประกาศไม่สำเร็จ", "error");
  }
};

function renderNotices() {
  const allNotices = [...customNotices, ...defaultAnnouncements];
  document.getElementById("navNoticeCount").textContent = allNotices.length;

  const filtered = allNotices.filter(
    (n) => currentNoticeFilter === "all" || (n.category || "NOTICE") === currentNoticeFilter
  );

  const grid = document.getElementById("announceCardsGrid");
  grid.innerHTML = "";

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">ไม่มีประกาศในหมวดหมู่นี้</div>`;
    return;
  }

  filtered.forEach((item) => {
    const isDef = String(item.id).startsWith("def-");
    const cat = (item.category || "NOTICE").toUpperCase();
    const catLower = cat.toLowerCase();
    const card = document.createElement("div");
    card.className = `notice-card cat-${catLower}`;
    card.innerHTML = `
      <div class="notice-top">
        <span class="notice-badge ${catLower}">${escapeHtml(cat)}</span>
        ${
          isDef
            ? `<span class="muted" style="font-size:11px;">กติกาหลัก</span>`
            : `<button class="btn btn-danger-ghost btn-sm" type="button">ลบ</button>`
        }
      </div>
      <h4>${escapeHtml(item.title)}</h4>
      <p>${escapeHtml(item.text)}</p>
    `;
    if (!isDef) {
      card.querySelector("button").onclick = () => {
        if (confirm(`ยืนยันลบประกาศ "${item.title}"?`)) {
          deleteDoc(doc(db, "announcements", item.id))
            .then(() => showToast("ลบประกาศแล้ว", "info"))
            .catch(() => showToast("ลบประกาศไม่สำเร็จ", "error"));
        }
      };
    }
    grid.appendChild(card);
  });
}

onSnapshot(
  query(announceCol, orderBy("createdAt", "desc")),
  (snap) => {
    setSyncOnline();
    if (noticesHydrated && document.hidden) {
      snap.docChanges().forEach((chg) => {
        if (chg.type === "added") {
          const d = chg.doc.data();
          sendBrowserNotification(`ประกาศใหม่: ${d.title}`, d.text || "");
        }
      });
    }
    noticesHydrated = true;
    customNotices = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderNotices();
  },
  (err) => setSyncError("announcements", err)
);

// ==========================================
// 12. Google Calendar Style (Legacy Color Fix + Toggles + Edit)
// ==========================================
const todayObj = new Date();
let calYear = todayObj.getFullYear();
let calMonth = todayObj.getMonth();

const monthSel = document.getElementById("calMonthSelect");
const yearSel = document.getElementById("calYearSelect");
const toggleLongEvents = document.getElementById("toggleLongEvents");
const toggleTaskDueDates = document.getElementById("toggleTaskDueDates");

toggleLongEvents.checked = storageGet(STORAGE_KEYS.showLongEvents, "0") === "1";
toggleTaskDueDates.checked = storageGet(STORAGE_KEYS.showTaskDueDates, "1") === "1";

toggleLongEvents.onchange = () => {
  storageSet(STORAGE_KEYS.showLongEvents, toggleLongEvents.checked ? "1" : "0");
  renderCalendar();
};
toggleTaskDueDates.onchange = () => {
  storageSet(STORAGE_KEYS.showTaskDueDates, toggleTaskDueDates.checked ? "1" : "0");
  renderCalendar();
};

thaiMonths.forEach((m, idx) => {
  const opt = document.createElement("option");
  opt.value = idx;
  opt.textContent = m;
  monthSel.appendChild(opt);
});

function populateYearSelect() {
  const years = new Set([2026, 2027, todayObj.getFullYear(), calYear]);
  customEvents.forEach((ev) => {
    const y = Number((ev.dateStr || "").slice(0, 4));
    if (y >= 2024 && y <= 2035) years.add(y);
  });
  yearSel.innerHTML = "";
  Array.from(years)
    .sort((a, b) => a - b)
    .forEach((y) => {
      const opt = document.createElement("option");
      opt.value = y;
      opt.textContent = `พ.ศ. ${y + 543}`;
      yearSel.appendChild(opt);
    });
}
populateYearSelect();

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

function normalizeEventColor(color) {
  const c = String(color || "neutral").toLowerCase();
  if (c === "pink") return "rose";
  if (c === "green") return "emerald";
  if (["neutral", "rose", "blue", "emerald", "purple", "amber"].includes(c)) return c;
  return "neutral";
}

function openEventModal(ev = null, defaultIso = "") {
  const heading = document.getElementById("eventModalHeading");
  const submitBtn = document.getElementById("eventSubmitLabel");
  const editId = document.getElementById("eventEditId");

  if (ev && ev.id) {
    heading.textContent = "แก้ไขนัดหมาย";
    submitBtn.textContent = "บันทึกการแก้ไข";
    editId.value = ev.id;
    document.getElementById("inputEventTitle").value = ev.title || "";
    document.getElementById("inputEventDate").value = ev.dateStr || toLocalIso();
    document.getElementById("inputEventEndDate").value = ev.endDateStr || ev.dateStr || toLocalIso();
    document.getElementById("inputEventTime").value = ev.time || "";
    const norm = normalizeEventColor(ev.color);
    document.getElementById("inputEventColor").value = ["neutral", "rose", "blue", "emerald"].includes(norm) ? norm : "neutral";
    document.getElementById("inputEventNote").value = ev.note || "";
  } else {
    const iso = defaultIso || toLocalIso();
    heading.textContent = "เพิ่มนัดหมาย";
    submitBtn.textContent = "บันทึกลงปฏิทิน";
    editId.value = "";
    document.getElementById("eventForm").reset();
    document.getElementById("inputEventDate").value = iso;
    document.getElementById("inputEventEndDate").value = iso;
    document.getElementById("inputEventTime").value = "20:00 - 21:00 น.";
  }
  openModal("eventModal");
}

document.getElementById("inputEventDate").onchange = (e) => {
  const endInput = document.getElementById("inputEventEndDate");
  if (!endInput.value || endInput.value < e.target.value) {
    endInput.value = e.target.value;
  }
};

document.getElementById("eventForm").onsubmit = async (e) => {
  e.preventDefault();
  const editId = document.getElementById("eventEditId").value;
  const title = document.getElementById("inputEventTitle").value.trim();
  const dateStr = document.getElementById("inputEventDate").value;
  const endDateStrRaw = document.getElementById("inputEventEndDate").value || dateStr;
  const endDateStr = endDateStrRaw < dateStr ? dateStr : endDateStrRaw;
  const time = document.getElementById("inputEventTime").value.trim() || "ทั้งวัน";
  const color = document.getElementById("inputEventColor").value;
  const note = document.getElementById("inputEventNote").value.trim();

  if (!title || !dateStr) return;

  try {
    if (editId) {
      await updateDoc(doc(db, "events", editId), {
        title,
        dateStr,
        endDateStr,
        time,
        color,
        note,
        updatedAt: serverTimestamp()
      });
      await logTeamActivity(
        "event",
        `แก้ไขนัดหมาย: <strong>${escapeHtml(title)}</strong> (${formatThaiDate(dateStr)})`
      );
      showToast("แก้ไขนัดหมายเรียบร้อยแล้ว", "success");
    } else {
      await addDoc(collection(db, "events"), {
        title,
        dateStr,
        endDateStr,
        time,
        color,
        note,
        createdAt: serverTimestamp()
      });
      await logTeamActivity(
        "event",
        `เพิ่มนัดหมายในปฏิทิน: <strong>${escapeHtml(title)}</strong> (${formatThaiDate(dateStr)})`
      );
      showToast("บันทึกลงปฏิทินเรียบร้อยแล้ว", "success");
    }
    e.target.reset();
    closeModal("eventModal");
  } catch (err) {
    console.error(err);
    showToast("บันทึกนัดหมายไม่สำเร็จ", "error");
  }
};

function openEventDetail(ev) {
  document.getElementById("detailTitle").textContent = ev.title;
  const dateLabel =
    ev.endDateStr && ev.endDateStr !== ev.dateStr
      ? `${formatThaiDate(ev.dateStr)} – ${formatThaiDate(ev.endDateStr)} • ${ev.time || "ทั้งวัน"}`
      : `${formatThaiDate(ev.dateStr)} • ${ev.time || "ทั้งวัน"}`;
  document.getElementById("detailDateTime").textContent = dateLabel;
  document.getElementById("detailNote").textContent = ev.note || "ไม่มีรายละเอียดเพิ่มเติม";
  document.getElementById("detailColorBadge").textContent = ev.id ? "กำหนดการทีม" : "กำหนดการโครงการ";

  const delBtn = document.getElementById("btnDeleteEvent");
  const editBtn = document.getElementById("btnEditEvent");

  if (ev.id) {
    delBtn.classList.remove("hidden");
    editBtn.classList.remove("hidden");
    editBtn.onclick = () => {
      closeModal("eventDetailModal");
      openEventModal(ev);
    };
    delBtn.onclick = async () => {
      if (!confirm(`ยืนยันลบกำหนดการ "${ev.title}"?`)) return;
      try {
        await deleteDoc(doc(db, "events", ev.id));
        await logTeamActivity("event", `ลบนัดหมาย: <strong>${escapeHtml(ev.title)}</strong>`);
        closeModal("eventDetailModal");
        showToast("ลบนัดหมายแล้ว", "info");
      } catch {
        showToast("ลบนัดหมายไม่สำเร็จ", "error");
      }
    };
  } else {
    delBtn.classList.add("hidden");
    editBtn.classList.add("hidden");
  }
  openModal("eventDetailModal");
}

function renderCalendar() {
  populateYearSelect();
  monthSel.value = calMonth;
  yearSel.value = calYear;
  document.getElementById("gcalMonthTitle").textContent = `${thaiMonths[calMonth]} ${calYear + 543}`;

  const showLong = toggleLongEvents.checked;
  const showTaskDue = toggleTaskDueDates.checked;

  const taskDueItems = showTaskDue
    ? allTasks
        .filter((t) => t.dueDate && t.status !== "done")
        .map((t) => ({
          isTask: true,
          taskRef: t,
          dateStr: t.dueDate,
          endDateStr: t.dueDate,
          title: `ส่ง: ${t.title}`,
          color: "amber"
        }))
    : [];

  const allEvents = [...coreSchedule, ...customEvents].sort((a, b) => a.dateStr.localeCompare(b.dateStr));
  const firstDay = new Date(calYear, calMonth, 1).getDay();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const todayIso = toLocalIso(new Date());

  const grid = document.getElementById("calDaysGrid");
  grid.innerHTML = "";

  for (let i = 0; i < firstDay; i++) {
    const empty = document.createElement("div");
    empty.className = "gcal-cell other-month";
    grid.appendChild(empty);
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${calYear}-${String(calMonth + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const isToday = iso === todayIso;

    const dayEvents = allEvents.filter((ev) => {
      const end = ev.endDateStr || ev.dateStr;
      const isLongSpan = end > ev.dateStr;
      if (isLongSpan && !showLong) return false;
      return iso >= ev.dateStr && iso <= end;
    });

    const dayTasks = taskDueItems.filter((ti) => ti.dateStr === iso);
    const combined = [...dayEvents, ...dayTasks];

    const cell = document.createElement("div");
    cell.className = `gcal-cell ${isToday ? "is-today" : ""}`;
    cell.onclick = () => openEventModal(null, iso);

    const top = document.createElement("div");
    top.className = "gcal-date-top";
    top.innerHTML = `<span class="gcal-num ${isToday ? "today" : ""}">${d}</span>`;
    cell.appendChild(top);

    combined.slice(0, 3).forEach((item) => {
      const pill = document.createElement("button");
      pill.type = "button";

      if (item.isTask) {
        pill.className = "gcal-pill task-due";
        pill.textContent = item.title;
        pill.onclick = (e) => {
          e.stopPropagation();
          openTaskDetail(item.taskRef);
        };
      } else {
        const isLongSpan = (item.endDateStr || item.dateStr) > item.dateStr;
        const normColor = normalizeEventColor(item.color);
        pill.className = `gcal-pill ${isLongSpan ? "long-span" : normColor}`;
        pill.textContent = item.title;
        pill.onclick = (e) => {
          e.stopPropagation();
          openEventDetail(item);
        };
      }
      cell.appendChild(pill);
    });

    if (combined.length > 3) {
      const more = document.createElement("small");
      more.className = "gcal-more";
      more.textContent = `+${combined.length - 3} เพิ่มเติม`;
      cell.appendChild(more);
    }

    grid.appendChild(cell);
  }

  // Right-hand Agenda List (แสดงทั้งหมดเสมอแม้ปิดแถบช่วงยาวในตาราง)
  const planner = document.getElementById("plannerList");
  const agendaCount = document.getElementById("agendaCount");
  if (agendaCount) agendaCount.textContent = `${allEvents.length} รายการ`;
  planner.innerHTML = "";

  allEvents.forEach((ev) => {
    const normColor = normalizeEventColor(ev.color);
    const item = document.createElement("div");
    item.className = `agenda-item ${normColor}`;
    const dateRange =
      ev.endDateStr && ev.endDateStr !== ev.dateStr
        ? `${formatThaiDate(ev.dateStr)} – ${formatThaiDate(ev.endDateStr)}`
        : formatThaiDate(ev.dateStr);

    item.innerHTML = `
      <div class="agenda-date">${dateRange} • ${escapeHtml(ev.time || "ทั้งวัน")}</div>
      <div class="agenda-title">${escapeHtml(ev.title)}</div>
      ${ev.note ? `<div class="agenda-note">${escapeHtml(ev.note)}</div>` : ""}
    `;
    item.onclick = () => openEventDetail(ev);
    planner.appendChild(item);
  });
}

onSnapshot(
  query(collection(db, "events"), orderBy("dateStr", "asc")),
  (snap) => {
    setSyncOnline();
    customEvents = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderCalendar();
  },
  (err) => setSyncError("events", err)
);

// ==========================================
// 13. Quick Links & Doc Hub
// ==========================================
const linksCol = collection(db, "links");
const defaultLinks = [
  { label: "LINE OA โครงการ (@774zbuxt)", url: "https://line.me/R/ti/p/@774zbuxt", category: "CHANNEL" },
  { label: "LINE OpenChat ผู้เข้าแข่งขัน", url: "https://line.me/ti/g2/26avxnY4R6jZSkJVUDoppobuKJGqIHHCEKb8Qg", category: "CHANNEL" }
];

const linkCategoryMeta = {
  DOC: { label: "เอกสาร / สไลด์", icon: "file-text" },
  DRIVE: { label: "คลังไฟล์ / Drive", icon: "folder-kanban" },
  CHANNEL: { label: "ช่องทางติดต่อ", icon: "message-circle" },
  OTHER: { label: "ลิงก์อื่นๆ", icon: "link-2" }
};

function guessLinkCategory(link) {
  if (link.category && linkCategoryMeta[link.category]) return link.category;
  const hay = `${link.label || ""} ${link.url || ""}`.toLowerCase();
  if (hay.includes("drive.google")) return "DRIVE";
  if (hay.includes("line.me") || hay.includes("discord")) return "CHANNEL";
  if (hay.includes("docs") || hay.includes("slide") || hay.includes("canva") || hay.includes("booklet") || hay.includes("pdf")) return "DOC";
  return "OTHER";
}

document.getElementById("linkForm").onsubmit = async (e) => {
  e.preventDefault();
  const label = document.getElementById("inputLinkLabel").value.trim();
  const url = document.getElementById("inputLinkUrl").value.trim();
  const category = document.getElementById("inputLinkCategory").value;

  if (!isSafeUrl(url)) {
    showToast("กรุณาใส่ URL ที่ขึ้นต้นด้วย http:// หรือ https://", "warning");
    return;
  }

  try {
    await addDoc(linksCol, {
      label,
      url,
      category,
      createdAt: serverTimestamp()
    });
    await logTeamActivity("task", `เพิ่มลิงก์เอกสาร: <strong>${escapeHtml(label)}</strong>`);
    e.target.reset();
    closeModal("linkModal");
    showToast("บันทึกลิงก์เรียบร้อยแล้ว", "success");
  } catch {
    showToast("บันทึกลิงก์ไม่สำเร็จ", "error");
  }
};

function renderLinks() {
  const grid = document.getElementById("linkGrid");
  grid.innerHTML = "";

  const all = [
    ...defaultLinks.map((l) => ({ ...l, isDefault: true })),
    ...customLinks.map((l) => ({ ...l, isDefault: false }))
  ];

  all.forEach((l) => {
    const safeHref = isSafeUrl(l.url) ? l.url : "#";
    const cat = guessLinkCategory(l);
    const meta = linkCategoryMeta[cat];

    const div = document.createElement("div");
    div.className = "link-card";
    div.innerHTML = `
      <a class="link-card-main" href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer">
        <span class="link-icon-box ${cat}">
          <i data-lucide="${meta.icon}"></i>
        </span>
        <span class="link-card-info">
          <strong>${escapeHtml(l.label)}</strong>
          <span class="link-cat-tag">${meta.label}</span>
        </span>
      </a>
      <div class="link-actions">
        <button class="icon-btn btn-copy-link" type="button" title="คัดลอกลิงก์">
          <i data-lucide="copy"></i>
        </button>
        ${
          l.isDefault
            ? ""
            : `<button class="btn btn-danger-ghost btn-sm btn-del-link" type="button">ลบ</button>`
        }
      </div>
    `;

    div.querySelector(".btn-copy-link").onclick = async () => {
      const ok = await copyTextSafe(l.url);
      showToast(ok ? `คัดลอกลิงก์ "${l.label}" แล้ว` : "คัดลอกไม่สำเร็จ", ok ? "success" : "error");
    };

    const delBtn = div.querySelector(".btn-del-link");
    if (delBtn) {
      delBtn.onclick = () => {
        if (confirm(`ยืนยันลบลิงก์ "${l.label}"?`)) {
          deleteDoc(doc(db, "links", l.id))
            .then(() => showToast("ลบลิงก์เรียบร้อยแล้ว", "info"))
            .catch(() => showToast("ลบลิงก์ไม่สำเร็จ", "error"));
        }
      };
    }

    grid.appendChild(div);
  });

  refreshIcons();
}

onSnapshot(
  query(linksCol, orderBy("createdAt", "asc")),
  (snap) => {
    setSyncOnline();
    customLinks = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderLinks();
  },
  (err) => setSyncError("links", err)
);

// ==========================================
// 14. Initial Render & Timers
// ==========================================
updateCountdown();
setInterval(updateCountdown, 60000);
renderCalendar();
renderNotices();
renderLinks();
refreshIcons();
