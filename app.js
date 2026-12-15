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
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// ==========================================
// 1. สถานะการเชื่อมต่อ Firebase
// ==========================================
const syncStatus = document.getElementById("syncStatus");
function setOnlineStatus() {
  if (!syncStatus) return;
  syncStatus.classList.add("online");
  syncStatus.innerHTML = `<span class="dot"></span> Real-time Sync พร้อมใช้งาน`;
}

// ==========================================
// 2. ข้อมูลทีมและ Elevator Pitch (ซิงก์พร้อมกัน)
// ==========================================
const teamDocRef = doc(db, "team_profile", "main");
const displayTeamName = document.getElementById("displayTeamName");
const displayProjectName = document.getElementById("displayProjectName");
const displayPitch = document.getElementById("displayPitch");
const teamForm = document.getElementById("teamForm");

onSnapshot(teamDocRef, (snap) => {
  setOnlineStatus();
  if (snap.exists()) {
    const data = snap.data();
    displayTeamName.textContent = `ชื่อทีม: ${data.teamName || "ยังไม่ระบุ"}`;
    displayProjectName.textContent = data.projectName || "โปรเจกต์ใหม่";
    displayPitch.textContent = `“${data.pitch || ""}”`;

    document.getElementById("inputTeamName").value = data.teamName || "";
    document.getElementById("inputProjectName").value = data.projectName || "";
    document.getElementById("inputPitch").value = data.pitch || "";
  }
});

document.getElementById("btnEditTeam").onclick = () => teamForm.classList.toggle("hidden");
document.getElementById("btnCancelTeam").onclick = () => teamForm.classList.add("hidden");

teamForm.onsubmit = async (e) => {
  e.preventDefault();
  await setDoc(teamDocRef, {
    teamName: document.getElementById("inputTeamName").value.trim(),
    projectName: document.getElementById("inputProjectName").value.trim(),
    pitch: document.getElementById("inputPitch").value.trim(),
    updatedAt: serverTimestamp()
  });
  teamForm.classList.add("hidden");
};

// ==========================================
// 3. ระบบการ์ดประกาศ & เตือนเงื่อนไข + ป้ายสไลด์ใหญ่ (ทุก 2 วินาที)
// ==========================================
const defaultAnnouncements = [
  {
    id: "default-1",
    category: "DEADLINE",
    title: "ปิดรับสมัคร & ส่งผลงานรอบคัดเลือก",
    text: "กรอกฟอร์มสมัคร และส่งผลงานแยกผ่าน Submission Form ภายใน 20 ธ.ค. 2026 เวลา 23.00 น."
  },
  {
    id: "default-2",
    category: "RULE",
    title: "เงื่อนไขสมาชิกทีม",
    text: "ทีมละ 4–5 คน (ต้องมีนิสิตจุฬาฯ อย่างน้อย 1 คน) และ 1 คนสังกัดได้เพียง 1 ทีมเท่านั้น"
  },
  {
    id: "default-3",
    category: "BOOKLET",
    title: "Qualifying Round Booklet",
    text: "ทีมงานจะส่ง Booklet ให้หัวหน้าทีมทางอีเมลภายในวันที่สมัคร หากไม่ได้รับให้ติดต่อ LINE OA (@774zbuxt)"
  }
];

let announcementsList = [...defaultAnnouncements];
let currentSlideIndex = 0;
let slideInterval = null;
let isPaused = false;

const slideContent = document.getElementById("slideContent");
const slideDots = document.getElementById("slideDots");
const carouselBox = document.getElementById("carouselBox");
const announceCardsGrid = document.getElementById("announceCardsGrid");

function renderSlide() {
  if (!slideContent) return;
  if (announcementsList.length === 0) {
    slideContent.innerHTML = `<span class="slide-tag">INFO</span><p class="slide-text">ยังไม่มีประกาศ กด "+ เขียนประกาศใหม่" เพื่อสร้างการ์ดเตือนความจำ</p>`;
    if (slideDots) slideDots.innerHTML = "";
    return;
  }

  if (currentSlideIndex >= announcementsList.length) currentSlideIndex = 0;
  const item = announcementsList[currentSlideIndex];

  slideContent.style.animation = "none";
  void slideContent.offsetWidth;
  slideContent.style.animation = "fadeSlide 0.35s ease";

  slideContent.innerHTML = `
    <span class="slide-tag badge-${(item.category || "NOTICE").toLowerCase()}">${item.category || "NOTICE"}</span>
    <h4 class="slide-title">${item.title || "ประกาศสำคัญ"}</h4>
    <p class="slide-text">${item.text}</p>
  `;

  if (slideDots) {
    slideDots.innerHTML = announcementsList
      .map((_, idx) => `<span class="${idx === currentSlideIndex ? "active" : ""}" data-idx="${idx}"></span>`)
      .join("");

    slideDots.querySelectorAll("span").forEach((dot) => {
      dot.onclick = () => {
        currentSlideIndex = Number(dot.dataset.idx);
        renderSlide();
      };
    });
  }
}

function renderAnnouncementCards() {
  if (!announceCardsGrid) return;
  announceCardsGrid.innerHTML = "";

  announcementsList.forEach((item) => {
    const isDefault = String(item.id).startsWith("default-");
    const card = document.createElement("div");
    card.className = `notice-card cat-${(item.category || "NOTICE").toLowerCase()}`;
    card.innerHTML = `
      <div class="notice-card-top">
        <span class="slide-tag badge-${(item.category || "NOTICE").toLowerCase()}">${item.category || "NOTICE"}</span>
        ${!isDefault ? `<button class="btn-icon-del" title="ลบการ์ดประกาศนี้">🗑️</button>` : `<span class="pin-label">📌 กติกาหลัก</span>`}
      </div>
      <h4>${item.title || "ประกาศทีม"}</h4>
      <p>${item.text}</p>
    `;

    if (!isDefault) {
      card.querySelector(".btn-icon-del").onclick = async () => {
        await deleteDoc(doc(db, "announcements", item.id));
      };
    }

    announceCardsGrid.appendChild(card);
  });
}

function startAutoSlide() {
  clearInterval(slideInterval);
  slideInterval = setInterval(() => {
    if (!isPaused && announcementsList.length > 1) {
      currentSlideIndex = (currentSlideIndex + 1) % announcementsList.length;
      renderSlide();
    }
  }, 2000); // เลื่อนทุกๆ 2 วินาที
}

if (carouselBox) {
  carouselBox.addEventListener("mouseenter", () => (isPaused = true));
  carouselBox.addEventListener("mouseleave", () => (isPaused = false));
}

const prevBtn = document.getElementById("prevSlide");
const nextBtn = document.getElementById("nextSlide");
if (prevBtn) {
  prevBtn.onclick = () => {
    currentSlideIndex = (currentSlideIndex - 1 + announcementsList.length) % announcementsList.length;
    renderSlide();
  };
}
if (nextBtn) {
  nextBtn.onclick = () => {
    currentSlideIndex = (currentSlideIndex + 1) % announcementsList.length;
    renderSlide();
  };
}

// ดึงประกาศจาก Firebase แบบ Real-time มารวมกับกติกาหลัก
const announceCol = collection(db, "announcements");
onSnapshot(query(announceCol, orderBy("createdAt", "desc")), (snapshot) => {
  const customSlides = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
  announcementsList = [...customSlides, ...defaultAnnouncements];
  renderSlide();
  renderAnnouncementCards();
});

startAutoSlide();

// ฟอร์มเขียนการ์ดประกาศเอง
const announceForm = document.getElementById("announceForm");
const btnToggleAnnounce = document.getElementById("btnToggleAnnounceForm");
const btnCancelAnnounce = document.getElementById("btnCancelAnnounce");

if (btnToggleAnnounce) {
  btnToggleAnnounce.onclick = () => announceForm.classList.toggle("hidden");
}
if (btnCancelAnnounce) {
  btnCancelAnnounce.onclick = () => announceForm.classList.add("hidden");
}

if (announceForm) {
  announceForm.onsubmit = async (e) => {
    e.preventDefault();
    await addDoc(announceCol, {
      category: document.getElementById("inputAnnounceCategory").value,
      title: document.getElementById("inputAnnounceTitle").value.trim(),
      text: document.getElementById("inputAnnounceText").value.trim(),
      createdAt: serverTimestamp()
    });
    announceForm.reset();
    announceForm.classList.add("hidden");
    currentSlideIndex = 0;
  };
}

// ==========================================
// 4. ระบบนับถอยหลัง (Countdown ตามกำหนดการจริง)
// ==========================================
const milestones = [
  { name: "Submission Deadline", date: "2026-12-20T23:00:00+07:00" },
  { name: "ประกาศผลเข้ารอบ", date: "2027-01-07T18:00:00+07:00" },
  { name: "Workshop 1", date: "2027-01-16T09:00:00+07:00" },
  { name: "Workshop 2", date: "2027-01-23T09:00:00+07:00" },
  { name: "Workshop 3", date: "2027-01-30T09:00:00+07:00" },
  { name: "Semi-final Pitch", date: "2027-02-07T09:00:00+07:00" },
  { name: "Final Pitch", date: "2027-03-28T09:00:00+07:00" }
];

function updateCountdown() {
  const now = new Date();
  const upcoming = milestones.find((m) => new Date(m.date) > now) || milestones[milestones.length - 1];
  const milestoneBadge = document.getElementById("nextMilestoneName");
  if (milestoneBadge) milestoneBadge.textContent = upcoming.name;

  const diff = Math.max(0, new Date(upcoming.date) - now);
  const d = Math.floor(diff / (1000 * 60 * 60 * 24));
  const h = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const m = Math.floor((diff / 1000 / 60) % 60);
  const s = Math.floor((diff / 1000) % 60);

  document.getElementById("cdDays").textContent = String(d).padStart(2, "0");
  document.getElementById("cdHours").textContent = String(h).padStart(2, "0");
  document.getElementById("cdMinutes").textContent = String(m).padStart(2, "0");
  document.getElementById("cdSeconds").textContent = String(s).padStart(2, "0");
}
setInterval(updateCountdown, 1000);
updateCountdown();

// ==========================================
// 5. Real-time Task Board (กดบันทึกพร้อมกันทั้งทีม)
// ==========================================
const tasksCol = collection(db, "tasks");
const taskList = document.getElementById("taskList");
const taskForm = document.getElementById("taskForm");

document.getElementById("btnToggleTaskForm").onclick = () => taskForm.classList.toggle("hidden");
document.getElementById("btnCancelTask").onclick = () => taskForm.classList.add("hidden");

taskForm.onsubmit = async (e) => {
  e.preventDefault();
  await addDoc(tasksCol, {
    title: document.getElementById("inputTaskTitle").value.trim(),
    assignee: document.getElementById("inputTaskAssignee").value.trim(),
    phase: document.getElementById("inputTaskPhase").value,
    status: "todo",
    createdAt: serverTimestamp()
  });
  taskForm.reset();
  taskForm.classList.add("hidden");
};

onSnapshot(query(tasksCol, orderBy("createdAt", "desc")), (snapshot) => {
  taskList.innerHTML = "";
  if (snapshot.empty) {
    taskList.innerHTML = `<p style="color: var(--text-muted); font-size: 0.9rem;">ยังไม่มีรายการงาน กด "+ เพิ่มงานใหม่" เพื่อเริ่มแบ่งงานให้เพื่อนในทีมได้เลย</p>`;
    return;
  }

  snapshot.forEach((docSnap) => {
    const task = docSnap.data();
    const isDone = task.status === "done";
    const el = document.createElement("div");
    el.className = `task-item ${isDone ? "done" : ""}`;
    el.innerHTML = `
      <div>
        <div class="task-title"><strong>${task.title}</strong></div>
        <div class="task-meta">
          <span class="pill-small">👤 ${task.assignee}</span>
          <span class="pill-small">🚩 ${task.phase}</span>
        </div>
      </div>
      <div class="task-actions">
        <button class="btn btn-sm ${isDone ? "btn-ghost" : "btn-gold"}" data-action="toggle">
          ${isDone ? "↩️ ทำใหม่" : "✅ เสร็จแล้ว"}
        </button>
        <button class="btn btn-sm btn-danger" data-action="delete">ลบ</button>
      </div>
    `;

    el.querySelector('[data-action="toggle"]').onclick = async () => {
      await updateDoc(doc(db, "tasks", docSnap.id), {
        status: isDone ? "todo" : "done"
      });
    };
    el.querySelector('[data-action="delete"]').onclick = async () => {
      await deleteDoc(doc(db, "tasks", docSnap.id));
    };

    taskList.appendChild(el);
  });
});

// ==========================================
// 6. Quick Link & Doc Hub
// ==========================================
const linksCol = collection(db, "links");
const linkGrid = document.getElementById("linkGrid");
const linkForm = document.getElementById("linkForm");

const defaultLinks = [
  { label: "💬 LINE OA โครงการ (@774zbuxt)", url: "https://line.me/R/ti/p/@774zbuxt" },
  { label: "👥 LINE OpenChat ผู้เข้าแข่งขัน", url: "https://line.me/ti/g2/26avxnY4R6jZSkJVUDoppobuKJGqIHHCEKb8Qg" }
];

document.getElementById("btnToggleLinkForm").onclick = () => linkForm.classList.toggle("hidden");
document.getElementById("btnCancelLink").onclick = () => linkForm.classList.add("hidden");

linkForm.onsubmit = async (e) => {
  e.preventDefault();
  await addDoc(linksCol, {
    label: document.getElementById("inputLinkLabel").value.trim(),
    url: document.getElementById("inputLinkUrl").value.trim(),
    createdAt: serverTimestamp()
  });
  linkForm.reset();
  linkForm.classList.add("hidden");
};

onSnapshot(query(linksCol, orderBy("createdAt", "asc")), (snapshot) => {
  linkGrid.innerHTML = "";

  defaultLinks.forEach((item) => {
    const card = document.createElement("div");
    card.className = "link-card";
    card.innerHTML = `<a href="${item.url}" target="_blank" rel="noopener">${item.label} ↗</a>`;
    linkGrid.appendChild(card);
  });

  snapshot.forEach((docSnap) => {
    const item = docSnap.data();
    const card = document.createElement("div");
    card.className = "link-card";
    card.innerHTML = `
      <a href="${item.url}" target="_blank" rel="noopener">📄 ${item.label} ↗</a>
      <button class="btn btn-sm btn-danger" style="padding: 0.2rem 0.5rem;">×</button>
    `;
    card.querySelector("button").onclick = async () => {
      await deleteDoc(doc(db, "links", docSnap.id));
    };
    linkGrid.appendChild(card);
  });
});
