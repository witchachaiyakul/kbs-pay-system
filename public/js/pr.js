// public/js/pr.js
import "./auth-guard.js";
import { db, insertAuditLog } from "./firestore.js";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  query,
  where,
  orderBy,
  limit,
  runTransaction,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// ============================================================================
// ⚙️ CONFIGURATION & TEMPLATE ROUTING
// ============================================================================
const GAS_DOC_MICROSERVICE_URL = "https://script.google.com/macros/s/AKfycbwX653dlaUHJmpcq6y-UOYJlDkN7u7UZhGeqRV-egjEtMEDUk1O-EWm6Db7ZbD66HkAxQ/exec";
const INTERNAL_SECRET_KEY = "witchachaiyakul";

// ตารางจับคู่ Template หมวด 1. วัสดุสำนักงาน (สูงสุด 99 รายการ)
const OFFICE_TEMPLATES = [
  { max: 4,  label: "1-4 รายการ",  id: "1SjhdmcnbWUfuOWi-eBcOurJ-46YZeHFMI_zlcHLNgTA" },
  { max: 11,  label: "1-11 รายการ", id: "1bFwvQTV-p5pAVYQmc3rRpE3bCYQ6FfqDV23PaNisOmY" },
  { max: 17,  label: "1-17 รายการ", id: "1si_MynZK903IKo6L0ix97HscBnT9zbhoGN8aCDpdOXc" },
  { max: 25,  label: "1-25 รายการ", id: "1_d0oNFyky5fhFHlG2PCYkL4MDBKxWSro-kR9Vzh-dnc" },
  { max: 33,  label: "1-33 รายการ", id: "1q6qRIl4btrjZfm_9MLikSBpgAWsMLOTdhHzCyq4tDJ0" },
  { max: 39,  label: "1-39 รายการ", id: "1R5u9qzVowkJZ1DJhwIbulyg0a5PdZ2tVn9MXnl78c0w" },
  { max: 47,  label: "1-47 รายการ", id: "1FnVsysUChQ00p4hTv_DF0RkY9-6nSiRGdQCrqLxtiOI" },
  { max: 55,  label: "1-55 รายการ", id: "1NA0sY1R2qtK2Ox5-JdfFRfrolO4ZjTDfrRZQYq2EVWc" },
  { max: 61,  label: "1-61 รายการ", id: "1wkh0fMCTpVysjsamIV-AXbhanSS6OSaBTXFwy--NCF4" },
  { max: 69,  label: "1-69 รายการ", id: "1SjGreV9Ao5Z7gl3oj_4T3oWq52PhdP_Mar6UStrczyA" },
  { max: 76,  label: "1-76 รายการ", id: "1egoBcNwjG0exYITFStDnqIEOaZ-UvbuoLnfLDeLbr3s" },
  { max: 84,  label: "1-84 รายการ", id: "1edZSlpeZ_j-Vv7yL-Dqh-7zDGPX6NbZFPPK44Fyy5cI" },
  { max: 92,  label: "1-92 รายการ", id: "1U2FI0MglsnZfWNaxawj12XGRayW35Io4CP6HBesiqGI" },
  { max: 99,  label: "1-99 รายการ", id: "1NMy4zVEcEoM7AgDdSWecftV9jZsonsSSwmOky9tWJ68" }
];

// ตารางจับคู่ Template หมวด 2. ฝ่าย หรือ 3. กลุ่มสาระ (สูงสุด 99 รายการ)
const DIV_TEMPLATES = [
  { max: 4,  label: "1-4 รายการ",  id: "1xk5wH_1utSuFZzeX7vnefPTpj_kiBHPg0MPgE5pvwow" },
  { max: 11, label: "1-11 รายการ", id: "1BZF2UThwtszYWYOt1O6o1speuw4dfcjuNjbcqm0wPTc" },
  { max: 19, label: "1-19 รายการ", id: "1lZood7PC2Hv3RS6vdvWXIHkkvQV7orddXbC_eCsOvx8" },
  { max: 33, label: "1-33 รายการ", id: "1FQZcG7RsYAqlUQPRDlqmG8Lv3KE5MHIoY5T_xCWfSEw" },
  { max: 39, label: "1-39 รายการ", id: "11X4UWdj0KpnUGuj1Xa3fI5duT8ZC_npERJDat-lrsog" },
  { max: 41, label: "1-41 รายการ", id: "1aqrs02nQ_62aR2LZqviwCiNg2PBPmx5r-RVjKF8chfM" },
  { max: 56, label: "1-56 รายการ", id: "15feHQJilfJVPOp6Mnmmeqz2BBkncYgD0CJ1GiPXJLG0" },
  { max: 61, label: "1-61 รายการ", id: "1wNK5NMaMhWMifTaESK7tM9mCXW9fDdHTEqTaoHizk9k" },
  { max: 63, label: "1-63 รายการ", id: "1tSFA-iOKlL4zO2qXXhgFgaTRexA1-QixhV0JfhRbuTc" },
  { max: 77, label: "1-77 รายการ", id: "1j2DxAaribzqRqFPUT4iFwfW5LsUk4y8ujtwXn7uveZ0" },
  { max: 83, label: "1-83 รายการ", id: "1eZxHQI8yPvmdA4dHHb0xGVNwWJevCd0gRYUTyObV20Q" },
  { max: 85, label: "1-85 รายการ", id: "1gEyh_R0IkdLxld80N8Nleb_Irz3F_CPWlmFelCMajj0" },
  { max: 99, label: "1-99 รายการ", id: "1igal9tnX_aP80ETi5r1oCPTDHF4GysdKV9wEzMNVVxk" }

];

const BUDGET_DIV_TEMPLATES = [
  { max: 4,  label: "1-4 รายการ (งบประมาณ)",  id: "1Jf5uPogav3_8PVgUhQcJnujHOpuQVogh7CHiWHZr8ug" },
  { max: 11, label: "1-11 รายการ (งบประมาณ)", id: "1JwGwC1HhVl-7zrTntAXCr8sMGYE_sv-i5_zU4IvcAfI" },
  { max: 17, label: "1-17 รายการ (งบประมาณ)", id: "15OjPA2ntv6zjDVQMTQsQCEeZYN1HELu-2PqNUii2MH0" },
  { max: 19, label: "1-19 รายการ (งบประมาณ)", id: "1ww5mdBZPh2zaUD8Ws-PtB-V9svBjsXcLUiUqFq_Hrp8" },
  { max: 33, label: "1-33 รายการ (งบประมาณ)", id: "1iFffMt9PBV-uOZNUwh6WP6e8cM0YE0c-RTLgAoeO6S0" },
  { max: 39, label: "1-39 รายการ (งบประมาณ)", id: "1Z8cbafKqc1QnFeIAL53cVEK6w6Hyj9uaI3Evj0QIRVc" },
  { max: 41, label: "1-41 รายการ (งบประมาณ)", id: "1Upap0E5FuJsxtgojHPq-61AxhYJ63jxb7YMpaoDdkC0" },
  { max: 56, label: "1-56 รายการ (งบประมาณ)", id: "139ebiQKCfMpkX7UH_GxHnMtmmDLW0uQQ5vyFiFcv-mU" },
  { max: 61, label: "1-61 รายการ (งบประมาณ)", id: "1Jnk2tojvvkMUNtfbr2CyeaF4OUWjp6T1h0ZPw7pbyB4" },
  { max: 63, label: "1-63 รายการ (งบประมาณ)", id: "1mAj_bEno9QvPBL9Y--3Wgayph8uQamPvCL5ic_A2BDM" },
  { max: 77, label: "1-77 รายการ (งบประมาณ)", id: "1S8t-DzFBzWAuGUzhb-zFrnki3cw1gMZUhR-LDBna8Cw" },
  { max: 83, label: "1-83 รายการ (งบประมาณ)", id: "18kouxYJQf3LekRBp0rTIoI3obXNIM3GSJ5q7xv_YazQ" },
  { max: 85, label: "1-85 รายการ (งบประมาณ)", id: "1bIzG5XGsprQXESLxV2Cr8ySO9adT-YM1rU3mqOs-_rs" },
  { max: 99, label: "1-99 รายการ (งบประมาณ)", id: "125vdWenIpnVBQEfTDo1_7Ni5iolxgvPwkNS2yqe4Fn8" }
];

// คืนค่าเพดานสูงสุดของหมวดที่เลือก (วัสดุสำนักงาน = 99, ฝ่าย/กลุ่มสาระ = 99)
function getMaxItemsForCategory(category) {
  const cat = category || document.querySelector('input[name="prCategory"]:checked')?.value || "";
  return cat === "office" ? 99 : 99;
}

// เลือก Template ที่ตรงกับหมวดและจำนวนรายการแบบไม่ซ้อนทับ (เช่น 10 -> 1-10, 11 -> 1-24)
function resolveTemplateConfig(category, itemCount, divisionName = "") {
  const normDiv = normalizeDivisionName(divisionName);
  let list = DIV_TEMPLATES;

  if (category === "office") {
    list = OFFICE_TEMPLATES;
  } else if (normDiv === "งบประมาณ") {
    list = BUDGET_DIV_TEMPLATES;
  }

  const count = Math.max(1, Number(itemCount) || 1);
  return list.find((t) => count <= t.max) || list[list.length - 1];
}

// ลำดับ 4 กลุ่มบริหารงานตามแผนงบประมาณ
const STANDARD_DIVISIONS = [
  "วิชาการ",
  "บริหารทั่วไป",
  "บุคคล",
  "งบประมาณ",
  "กิจการนักเรียน"
];

let allBudgetPlans = [];
let allCommittees = [];
let currentUser = null;

// ============================================================================
// 🧹 HELPER FUNCTIONS
// ============================================================================
function cleanText(str) {
  return String(str || "")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeDivisionName(rawDiv) {
  const s = cleanText(rawDiv);
  for (const std of STANDARD_DIVISIONS) {
    if (s.includes(std)) return std;
  }
  return s;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// ============================================================================
// 🚀 1. INITIALIZATION
// ============================================================================
function cleanPositionTitle(rawPos) {
  return String(rawPos || "").split("/")[0].trim();
}

function initCurrentUser() {
  try {
    let userObj = null;
    const raw = sessionStorage.getItem("kbs_user");
    if (raw) {
      userObj = JSON.parse(raw);
    } else {
      const portalRaw = localStorage.getItem("kbs_user_session");
      if (portalRaw) userObj = JSON.parse(portalRaw)?.user || null;
    }

    if (userObj) {
      currentUser = userObj;
      const cleanPos = cleanPositionTitle(currentUser.position || currentUser.pos);

      const nameElem = document.getElementById("headerUserName");
      const posElem = document.getElementById("headerUserPosition");
      if (nameElem) nameElem.textContent = currentUser.name || "ผู้ใช้งาน";
      if (posElem) posElem.textContent = `ตำแหน่ง: ${cleanPos || "-"}`;

      const prNameInput = document.getElementById("prNameInput");
      const prPosInput = document.getElementById("prPosInput");
      if (prNameInput && !prNameInput.value) prNameInput.value = currentUser.name || "";
      if (prPosInput && !prPosInput.value) prPosInput.value = cleanPos;
    }
  } catch (e) {
    console.warn("⚠️ อ่านข้อมูลผู้ใช้งานไม่สำเร็จ:", e);
  }
}

async function initPrPage() {
  renderInitialItemRows();
  resetPrForm();
  initPrDatePicker();
  initCurrentUser(); // ต้องเรียกหลัง resetPrForm() เสมอ เพื่อไม่ให้ชื่อผู้ขอถูกล้าง
  await Promise.all([loadBudgetPlans(), loadCommittees()]);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initPrPage);
} else {
  initPrPage();
}

// ============================================================================
// 🎛️ 2. UI CONTROLS & DROPDOWN CASCADE
// ============================================================================
export function handlePrTypeChange() {
  const checkedType = document.querySelector('input[name="prType"]:checked');
  const subjectStep = document.getElementById("prSubjectStepSection");
  const categoryStep = document.getElementById("categoryStepSection");

  if (!checkedType) {
    subjectStep?.classList.add("d-none");
    categoryStep?.classList.add("d-none");
    return;
  }

  // แสดงช่องกรอก "ขอซื้อ/ขอจ้างอะไร" และตัวเลือก "หน่วยงาน/รายการ"
  subjectStep?.classList.remove("d-none");
  categoryStep?.classList.remove("d-none");

  const prType = checkedType.value; // "ซื้อ" หรือ "จ้าง"
  const subjectLabel = document.getElementById("prSubjectLabel");
  const subjectInput = document.getElementById("prSubjectInput");
  const objLabel = document.getElementById("objectiveLabel");
  const prNameLabel = document.getElementById("prNameLabel");

  if (subjectLabel) {
    subjectLabel.innerHTML = `<i class="bi bi-2-circle-fill me-1 text-primary"></i> ขอ${prType}อะไร <span class="text-danger">*</span>`;
  }
  if (subjectInput) {
    subjectInput.placeholder = prType === "จ้าง"
      ? "ระบุชื่อเรื่องหรือสิ่งที่ต้องการขอจ้าง เช่น จ้างเหมาบริการ, จ้างซ่อมแซม..."
      : "ระบุชื่อเรื่องหรือสิ่งที่ต้องการขอซื้อ เช่น วัสดุสำนักงาน, วัสดุวิทยาศาสตร์...";
  }
  if (objLabel) {
    objLabel.innerHTML = `วัตถุประสงค์ / เหตุผลความจำเป็นในการขอ${prType} <span class="text-danger">*</span>`;
  }
  if (prNameLabel) {
    prNameLabel.innerHTML = `ชื่อผู้ขอ${prType}<span class="text-danger">*</span>`;
  }
}

export function handleCategoryChange() {
  const checkedCat = document.querySelector('input[name="prCategory"]:checked');
  const detailsWrapper = document.getElementById("formDetailsWrapper");
  if (!checkedCat) {
    detailsWrapper?.classList.add("d-none");
    return;
  }

  detailsWrapper?.classList.remove("d-none");

  const category = checkedCat.value; // "office" | "division" | "subject_group"
  const divSection = document.getElementById("divisionProjectSection");
  const officeNotice = document.getElementById("officeTemplateNotice");
  const orgSectionTitle = document.getElementById("orgSectionTitle");
  const orgUnitLabel = document.getElementById("orgUnitLabel");
  const orgSelect = document.getElementById("orgUnitSelect");
  const orgUnitCol = orgSelect?.closest(".col-12");
  const projSelect = document.getElementById("projectSelect");
  const actSelect = document.getElementById("activitySelect");

  // แสดงกล่องโครงการและกิจกรรมทั้ง 3 หมวด
  divSection?.classList.remove("d-none");
  if (projSelect) projSelect.required = true;
  if (actSelect) actSelect.required = true;

  if (category === "office") {
    // 1. วัสดุสำนักงาน: ซ่อนช่องเลือกฝ่าย แล้วโหลดโครงการและกิจกรรมให้อัตโนมัติ
    officeNotice?.classList.remove("d-none");
    orgUnitCol?.classList.add("d-none");
    if (orgSelect) {
      orgSelect.required = false;
      orgSelect.value = "";
    }
    if (orgSectionTitle) {
      orgSectionTitle.innerHTML = `<i class="bi bi-paperclip me-2 text-secondary"></i>ข้อมูลโครงการ และกิจกรรม (วัสดุสำนักงาน)`;
    }
    handleOrgUnitSelect();
  } else {
    officeNotice?.classList.add("d-none");
    orgUnitCol?.classList.remove("d-none");
    if (orgSelect) orgSelect.required = true;

    if (category === "subject_group") {
      if (orgSectionTitle) {
        orgSectionTitle.innerHTML = `<i class="bi bi-book-half me-2 text-success"></i>ข้อมูลกลุ่มสาระการเรียนรู้ โครงการ และกิจกรรม`;
      }
      if (orgUnitLabel) {
        orgUnitLabel.innerHTML = `เลือกกลุ่มสาระการเรียนรู้ <span class="text-danger">*</span>`;
      }
    } else {
      if (orgSectionTitle) {
        orgSectionTitle.innerHTML = `<i class="bi bi-building-fill me-2 text-primary"></i>ข้อมูลฝ่าย (กลุ่มบริหารงาน) โครงการ และกิจกรรม`;
      }
      if (orgUnitLabel) {
        orgUnitLabel.innerHTML = `เลือกฝ่าย <span class="text-danger">*</span>`;
      }
    }

    populateOrgUnitDropdown(category);
  }

  // ปรับจำนวนรายการสูงสุดตามหมวด (วัสดุสำนักงาน 10 รายการ / อื่นๆ 4 รายการ)
// ปรับจำนวนรายการสูงสุดตามหมวด (วัสดุสำนักงาน 105 รายการ / ฝ่าย-กลุ่มสาระ 94 รายการ)
  const maxItems = getMaxItemsForCategory(category);
  const maxHeaderEl = document.getElementById("maxItemsHeaderText");
  const maxFooterEl = document.getElementById("maxItemsFooterText");

  if (maxHeaderEl) maxHeaderEl.textContent = `สูงสุด ${maxItems} รายการ`;
  if (maxFooterEl) maxFooterEl.textContent = String(maxItems);

  // หากสลับจากวัสดุสำนักงาน (เกิน 94 แถว) ไปหมวดอื่น (สูงสุด 94 แถว) ให้ตัดส่วนเกินออก
  const tbody = document.getElementById("prItemsBody");
  if (tbody) {
    const rows = tbody.querySelectorAll("tr");
    for (let i = rows.length - 1; i >= maxItems; i--) {
      rows[i].remove();
    }
    refreshItemRowNumbers();
    if (typeof calculatePrItemTotals === "function") calculatePrItemTotals();
  }
}

function populateOrgUnitDropdown(category, preselectUnit = "") {
  const orgSelect = document.getElementById("orgUnitSelect");
  const projSelect = document.getElementById("projectSelect");
  const actSelect = document.getElementById("activitySelect");
  const badge = document.getElementById("planBudgetBadge");
  if (!orgSelect) return;

  badge?.classList.add("d-none");

  let sortedUnits = [];
  if (category === "division") {
    const foundDivs = new Set(allBudgetPlans.map((p) => p.division).filter(Boolean));
    sortedUnits = [...STANDARD_DIVISIONS];
    foundDivs.forEach((d) => {
      if (!sortedUnits.includes(d)) sortedUnits.push(d);
    });
  } else {
    const uniqueGroups = new Set(allBudgetPlans.map((p) => p.subject_group).filter(Boolean));
    sortedUnits = Array.from(uniqueGroups).sort((a, b) => a.localeCompare(b, "th"));
  }

  const labelText = category === "subject_group" ? "กลุ่มสาระ" : "กลุ่มบริหารงาน (ฝ่าย)";
  if (sortedUnits.length === 0 && category === "subject_group") {
    orgSelect.innerHTML = `<option value="">-- ยังไม่มีข้อมูลกลุ่มสาระในแผนงบประมาณ --</option>`;
  } else {
    orgSelect.innerHTML = `<option value="">-- เลือก${labelText} --</option>`;
  }

  sortedUnits.forEach((u) => {
    const opt = document.createElement("option");
    opt.value = u;
    opt.textContent = u;
    const matchPreselect = category === "division"
      ? normalizeDivisionName(preselectUnit) === u
      : cleanText(preselectUnit) === u;
    if (preselectUnit && matchPreselect) opt.selected = true;
    orgSelect.appendChild(opt);
  });

  if (projSelect) projSelect.innerHTML = `<option value="">-- กรุณาเลือก${labelText}ก่อน --</option>`;
  if (actSelect) actSelect.innerHTML = `<option value="">-- กรุณาเลือกโครงการก่อน --</option>`;
  updateAutoDivisionInfo("");
  resetActivityExtraInfo();
}

export function handleOrgUnitSelect(preselectProject = "", preselectActivityId = "") {
  const category = document.querySelector('input[name="prCategory"]:checked')?.value || "division";
  const selectedUnit = document.getElementById("orgUnitSelect")?.value || "";
  const projSelect = document.getElementById("projectSelect");
  const actSelect = document.getElementById("activitySelect");
  const badge = document.getElementById("planBudgetBadge");

  if (!projSelect) return;
  badge?.classList.add("d-none");
  resetActivityExtraInfo();

  let matchedPlans = [];
  if (category === "office") {
    // กรองเฉพาะ 2 รายการของวัสดุสำนักงาน (โครงการ 70147)
    matchedPlans = allBudgetPlans.filter((p) => isOfficeSupplyPlan(p));
    const resolvedDiv = matchedPlans[0]?.division || "บริหารทั่วไป";
    updateAutoDivisionInfo(resolvedDiv);
  } else {
    if (!selectedUnit) {
      const labelText = category === "subject_group" ? "กลุ่มสาระ" : "ฝ่าย";
      projSelect.innerHTML = `<option value="">-- กรุณาเลือก${labelText}ก่อน --</option>`;
      if (actSelect) actSelect.innerHTML = `<option value="">-- กรุณาเลือกโครงการก่อน --</option>`;
      updateAutoDivisionInfo("");
      return;
    }

    matchedPlans = allBudgetPlans.filter((p) => {
      if (category === "division") {
        // ซ่อนรายการวัสดุสำนักงาน และรายการทั้ง 83 รายการที่แยกไปอยู่กลุ่มสาระแล้ว
        if (isOfficeSupplyPlan(p) || isDepartmentPlan(p)) return false;
        return p.division === selectedUnit;
      }
      return p.subject_group === selectedUnit;
    });

    const resolvedDivision = category === "division"
      ? selectedUnit
      : (matchedPlans[0]?.division || "");
    const resolvedSubGroup = category === "subject_group" ? selectedUnit : "";
    updateAutoDivisionInfo(resolvedDivision, resolvedSubGroup);
    refreshItemRowNumbers();
  }

  // จัดกลุ่มโครงการแบบไม่ซ้ำ
  const projectMap = new Map();
  matchedPlans.forEach((p) => {
    const projName = p.project_name;
    if (projName && !projectMap.has(projName)) {
      projectMap.set(projName, {
        project_id: p.project_id,
        project_name: projName
      });
    }
  });

  projSelect.innerHTML = `<option value="">-- เลือกโครงการ (${projectMap.size} โครงการ) --</option>`;
  const cleanPreselectProj = cleanText(preselectProject);

  projectMap.forEach((proj, projName) => {
    const opt = document.createElement("option");
    opt.value = projName;
    opt.textContent = proj.project_id ? `[${proj.project_id}] ${projName}` : projName;
    opt.dataset.projectId = proj.project_id;
    opt.dataset.projectName = projName;
    // ถ้าเป็นวัสดุสำนักงาน (มี 1 โครงการ) เลือกให้อัตโนมัติทันที
    if (
      (category === "office" && !cleanPreselectProj) ||
      (cleanPreselectProj && (cleanPreselectProj === projName || cleanPreselectProj === proj.project_id))
    ) {
      opt.selected = true;
    }
    projSelect.appendChild(opt);
  });

  if (projSelect.value) {
    handleProjectSelect(preselectActivityId);
  } else if (actSelect) {
    actSelect.innerHTML = `<option value="">-- กรุณาเลือกโครงการก่อน --</option>`;
  }
}

export function handleProjectSelect(preselectPlanId = "") {
  const category = document.querySelector('input[name="prCategory"]:checked')?.value || "division";
  const selectedUnit = document.getElementById("orgUnitSelect")?.value || "";
  const selectedProjectName = cleanText(document.getElementById("projectSelect")?.value);
  const actSelect = document.getElementById("activitySelect");
  const badge = document.getElementById("planBudgetBadge");
  if (!actSelect) return;

  badge?.classList.add("d-none");
  resetActivityExtraInfo();

  if (!selectedProjectName) {
    actSelect.innerHTML = `<option value="">-- กรุณาเลือกโครงการก่อน --</option>`;
    return;
  }

const activities = allBudgetPlans.filter((p) => {
    if (category === "office") {
      return isOfficeSupplyPlan(p) && p.project_name === selectedProjectName;
    }
    if (category === "division") {
      if (isOfficeSupplyPlan(p) || isDepartmentPlan(p)) return false;
      return p.division === selectedUnit && p.project_name === selectedProjectName;
    }
    return p.subject_group === selectedUnit && p.project_name === selectedProjectName;
  });

  actSelect.innerHTML = `<option value="">-- เลือกกิจกรรม (${activities.length} กิจกรรม) --</option>`;
  const cleanPreselectAct = cleanText(preselectPlanId);

  activities.forEach((act) => {
    const opt = document.createElement("option");
    opt.value = act.id;
    opt.textContent = act.activity_name || act.project_name;
    opt.dataset.projectId = act.project_id;
    opt.dataset.projectName = act.project_name;
    opt.dataset.activityName = act.activity_name;
    opt.dataset.division = act.division;
    opt.dataset.subjectGroup = act.subject_group;
    opt.dataset.fundType = act.fund_type;
    opt.dataset.responsiblePerson = act.responsible_person;
    opt.dataset.remain = act.remaining_budget;
    if (cleanPreselectAct && (cleanPreselectAct === act.id || cleanPreselectAct === act.activity_name)) {
      opt.selected = true;
    }
    actSelect.appendChild(opt);
  });

  if (actSelect.value) handleActivitySelect();
}

export function handleActivitySelect() {
  const actSelect = document.getElementById("activitySelect");
  const badge = document.getElementById("planBudgetBadge");
  if (!actSelect || !actSelect.value) {
    badge?.classList.add("d-none");
    resetActivityExtraInfo();
    return;
  }

  const selectedOpt = actSelect.options[actSelect.selectedIndex];
  const category = document.querySelector('input[name="prCategory"]:checked')?.value || "";
  const orgUnit = document.getElementById("orgUnitSelect")?.value || "";
  const divName = selectedOpt?.dataset?.division || "";
  const subGrpName = category === "subject_group"
    ? orgUnit
    : (selectedOpt?.dataset?.subjectGroup || "");

  const remain = Number(selectedOpt?.dataset?.remain || 0);
  const fundType = selectedOpt?.dataset?.fundType || "-";
  const respPerson = selectedOpt?.dataset?.responsiblePerson || "-";

  if (divName || subGrpName) updateAutoDivisionInfo(divName, subGrpName);
  refreshItemRowNumbers();

  const elFund = document.getElementById("dispFundType");
  if (elFund) elFund.textContent = fundType;

  const elResp = document.getElementById("dispResponsiblePerson");
  if (elResp) elResp.textContent = respPerson;

  if (badge) {
    badge.textContent = `งบคงเหลือ: ${remain.toLocaleString("th-TH", { minimumFractionDigits: 2 })} บาท`;
    badge.classList.remove("d-none");
  }
}

function resetActivityExtraInfo() {
  const elFund = document.getElementById("dispFundType");
  if (elFund) elFund.textContent = "-";

  const elResp = document.getElementById("dispResponsiblePerson");
  if (elResp) elResp.textContent = "-";
}

// ============================================================================
// 🧠 3. RESOLVE METADATA (committeed, division_title, officer)
// ============================================================================
function resolveDivisionMetadata(divisionName, subjectGroupName = "") {
  const divStr = String(divisionName || "").trim();
  const subGrpStr = String(subjectGroupName || "").trim();

  let divPrefix = "รองผู้อำนวยการกลุ่มบริหารงาน";
  if (divStr.includes("กิจการนักเรียน")) {
    divPrefix = "ครูปฏิบัติหน้าที่รองผู้อำนวยการกลุ่มบริหารงาน";
  }
  const divisionTitle = divStr ? `${divPrefix}${divStr}` : "";

  // 1. รองผู้อำนวยการกลุ่มบริหารงาน ({{committees}})
  let committees = "";
  if (divStr.includes("บุคคล")) committees = "ว่าที่ร้อยตรีศรายุทธ พงค์ทองเมือง";
  else if (divStr.includes("วิชาการ")) committees = "นางคนึงนิตย์ แฉล้มรักษ์";
  else if (divStr.includes("งบประมาณ")) committees = "นางสาวสุธิดา ธนบัตร";
  else if (divStr.includes("บริหารทั่วไป")) committees = "นายวัชระ เปียกบุตร";
  else if (divStr.includes("กิจการนักเรียน")) committees = "นายจีรพจน์ ทองขาว";

  // 2. ชื่อหัวหน้ากลุ่มบริหารงาน ({{head}}), วิทยฐานะ ({{head_pos}}) และตำแหน่ง ({{head_sub}})
  let headName = "";
  let headPos = "";
  const headSubTitle = divStr ? `หัวหน้างานกลุ่มบริหาร${divStr}` : "";

  if (divStr.includes("บริหารทั่วไป")) {
    headName = "นายนัฒพล เทียบแก้ว";
    headPos = "ชำนาญการ";
  } else if (divStr.includes("งบประมาณ")) {
    headName = "นางพรทิพย์ คงมาก";
    headPos = "ชำนาญการพิเศษ";
  } else if (divStr.includes("กิจการนักเรียน")) {
    headName = "นายจีรพจน์ ทองขาว";
    headPos = "ชำนาญการ";
  } else if (divStr.includes("วิชาการ")) {
    headName = "นางสาวอารมณ์ หยีหาสัน";
    headPos = "ชำนาญการพิเศษ";
  } else if (divStr.includes("บุคคล")) {
    headName = "นางณัฐปภัสร์ จันท์เสถียร";
    headPos = "ชำนาญการพิเศษ";
  }

  // 3. ตรวจสอบข้อมูลอัปเดตจาก Firestore (committees) และชื่อหัวหน้ากลุ่มสาระ
  let headGroup = "";
  if (Array.isArray(allCommittees)) {
    if (divStr) {
      const matchedExec = allCommittees.find((c) => {
        const hDiv = String(c.head_division || "").trim();
        return hDiv && (hDiv === divStr || hDiv.includes(divStr));
      });
      if (matchedExec) {
        const dbName = String(matchedExec.name || matchedExec.comm_name || "").trim();
        if (dbName) committees = dbName;
      }

      const matchedSub = allCommittees.find((c) => {
        const hsDiv = String(c.head_sub_division || "").trim();
        return hsDiv && (hsDiv === divStr || hsDiv.includes(divStr));
      });
      if (matchedSub) {
        const dbSubName = String(matchedSub.name || matchedSub.comm_name || "").trim();
        if (dbSubName) {
          headName = dbSubName;
          headPos = cleanPositionTitle(matchedSub.pay_position || matchedSub.pos || headPos) || headPos;
        }
      }
    }

    if (subGrpStr) {
      const matchedGroupHead = allCommittees.find((c) => {
        const hg = String(c.head_group || c.head_subject_group || "").trim();
        return hg && (hg === subGrpStr || hg.includes(subGrpStr));
      });
      if (matchedGroupHead) {
        headGroup = String(matchedGroupHead.name || matchedGroupHead.comm_name || "").trim();
      }
    }
  }

  return {
    division: divStr,
    division_prefix: divPrefix,
    division_title: divisionTitle,
    full_division: divisionTitle,
    committeed: committees,
    committee: committees,
    committees: committees,
    head: headGroup || headName, // {{head}} -> ชื่อหัวหน้ากลุ่มบริหารงาน / หัวหน้ากลุ่มสาระ
    head_pos: headPos,           // วิทยฐานะ เช่น ชำนาญการพิเศษ
    head_sub: headSubTitle       // {{head_sub}} -> ตำแหน่ง เช่น หัวหน้างานกลุ่มบริหารวิชาการ
  };
}

function updateAutoDivisionInfo(divisionName, subjectGroupName = "") {
  const meta = resolveDivisionMetadata(divisionName, subjectGroupName);
  const elHeadName = document.getElementById("dispHeadName");
  const elHeadPos = document.getElementById("dispHeadPos");
  const elHeadSub = document.getElementById("dispHeadSub");
  const elComm = document.getElementById("dispCommitteed");
  const elTitle = document.getElementById("dispDivisionTitle");

  if (elHeadName) elHeadName.textContent = meta.head || "-";
  if (elHeadPos) elHeadPos.textContent = meta.head_pos || "-";
  if (elHeadSub) elHeadSub.textContent = meta.head_sub || "-";
  if (elComm) elComm.textContent = meta.committees || "-";
  if (elTitle) elTitle.textContent = meta.division_title || "-";
}

// ============================================================================
// 📦 4. DYNAMIC ITEM ROWS (1 - 5 รายการ)
// ============================================================================
function renderInitialItemRows() {
  const tbody = document.getElementById("prItemsBody");
  if (!tbody) return;
  tbody.innerHTML = "";
  addPrItemRow();
}

export function addPrItemRow(itemData = null) {
  const tbody = document.getElementById("prItemsBody");
  if (!tbody) return;

  const maxItems = getMaxItemsForCategory();
  const currentCount = tbody.querySelectorAll("tr").length;
  if (currentCount >= maxItems) {
    alert(`⚠️ หมวดนี้รองรับสูงสุด ${maxItems} รายการครับ`);
    return;
  }

  const priceVal = itemData?.price !== undefined && itemData?.price !== null && itemData?.price !== "" && Number(itemData.price) > 0
    ? itemData.price
    : "";

  const tr = document.createElement("tr");
  tr.innerHTML = `
    <td class="text-center fw-bold row-index">${currentCount + 1}</td>
    <td>
      <input type="text" class="form-control item-name" placeholder="ระบุรายการพัสดุ / งานจ้าง" value="${escapeHtml(itemData?.name || "")}" required>
    </td>
    <td>
      <input type="number" step="any" min="0.01" class="form-control text-end item-qty" placeholder="จำนวน" value="${escapeHtml(itemData?.qty || "")}" oninput="calculatePrItemTotals()" required>
    </td>
    <td>
      <input type="text" class="form-control item-unit" placeholder="เช่น อัน, กล่อง" value="${escapeHtml(itemData?.unit || "")}" required>
    </td>
    <td>
      <input type="number" step="any" min="0" class="form-control text-end item-price" placeholder="ไม่บังคับ" value="${escapeHtml(priceVal)}" oninput="calculatePrItemTotals()">
    </td>
    <td>
      <input type="text" class="form-control text-end bg-light item-total" placeholder="-" readonly tabindex="-1">
    </td>
    <td class="text-center">
      <button type="button" class="btn btn-outline-danger btn-sm" onclick="removePrItemRow(this)">
        <i class="bi bi-trash"></i>
      </button>
    </td>
  `;
  tbody.appendChild(tr);
  refreshItemRowNumbers();
  if (typeof calculatePrItemTotals === "function") calculatePrItemTotals();
}

export function removePrItemRow(btn) {
  const tbody = document.getElementById("prItemsBody");
  if (!tbody) return;
  if (tbody.querySelectorAll("tr").length <= 1) {
    alert("⚠️ ต้องมีรายการอย่างน้อย 1 รายการ");
    return;
  }
  btn.closest("tr")?.remove();
  refreshItemRowNumbers();
  calculatePrItemTotals();
}

export function calculatePrItemTotals() {
  const tbody = document.getElementById("prItemsBody");
  if (!tbody) return 0;

  let grandTotal = 0;
  let hasAnyPrice = false;

  tbody.querySelectorAll("tr").forEach((tr) => {
    const qty = parseFloat(tr.querySelector(".item-qty")?.value || "0") || 0;
    const priceRaw = tr.querySelector(".item-price")?.value ?? "";
    const price = parseFloat(priceRaw);
    const totalInput = tr.querySelector(".item-total");

    if (priceRaw !== "" && !isNaN(price) && price > 0) {
      hasAnyPrice = true;
      const lineTotal = qty * price;
      grandTotal += lineTotal;
      if (totalInput) {
        totalInput.value = lineTotal > 0
          ? lineTotal.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
          : "";
      }
    } else {
      if (totalInput) totalInput.value = "";
    }
  });

  const grandDisp = document.getElementById("prGrandTotalDisplay");
  if (grandDisp) {
    grandDisp.textContent = hasAnyPrice && grandTotal > 0
      ? grandTotal.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : "-";
  }

  return grandTotal;
}

function refreshItemRowNumbers() {
  const tbody = document.getElementById("prItemsBody");
  if (!tbody) return;

  const category = document.querySelector('input[name="prCategory"]:checked')?.value || "";
  const orgUnit = document.getElementById("orgUnitSelect")?.value || "";
  const actSelect = document.getElementById("activitySelect");
  const selectedActOpt = actSelect && actSelect.selectedIndex >= 0 ? actSelect.options[actSelect.selectedIndex] : null;
  const currentDiv = category === "division" ? orgUnit : (selectedActOpt?.dataset?.division || "");

  const maxItems = getMaxItemsForCategory(category);
  const rows = tbody.querySelectorAll("tr");

  rows.forEach((tr, idx) => {
    const cell = tr.querySelector(".row-index");
    if (cell) cell.textContent = idx + 1;
  });

  const countDisp = document.getElementById("itemCountDisplay");
  if (countDisp) countDisp.textContent = rows.length;

  // อัปเดตป้ายบอกชุด Template ที่ระบบกำลังเลือกใช้ตามหมวด ฝ่าย และจำนวนแถวปัจจุบัน
  const activeTpl = resolveTemplateConfig(category, rows.length, currentDiv);
  const maxBadgeEl = document.getElementById("templateRangeBadge");
  if (maxBadgeEl) {
    maxBadgeEl.textContent = `Template: ${activeTpl.label}`;
  }

  const btnAdd = document.getElementById("btnAddItemRow");
  if (btnAdd) btnAdd.disabled = rows.length >= maxItems;
}
// ============================================================================
// 🔢 5. RUNNING NUMBER GENERATOR (กภ0001/70 - รวมซื้อและจ้างตามปีงบประมาณ)
// ============================================================================
function getThaiFiscalYearTwoDigits(dateObj = new Date()) {
  const month = dateObj.getMonth(); // 0 = ม.ค., 9 = ต.ค.
  const yearBE = dateObj.getFullYear() + 543;
  const fiscalYearBE = month >= 9 ? yearBE + 1 : yearBE;
  return String(fiscalYearBE).slice(-2);
}

function formatThaiDateFull(dateObj = new Date()) {
  const thaiMonths = [
    "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
    "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
  ];
  return `${dateObj.getDate()} ${thaiMonths[dateObj.getMonth()]} พ.ศ. ${dateObj.getFullYear() + 543}`;
}

function formatThaiDateBE(isoDateStr) {
  if (!isoDateStr) return "";
  const parts = String(isoDateStr).split("-");
  if (parts.length !== 3) return isoDateStr;
  const thaiMonths = [
    "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
    "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
  ];
  const day = parseInt(parts[2], 10);
  const month = thaiMonths[parseInt(parts[1], 10) - 1] || "";
  const yearBE = parseInt(parts[0], 10) + 543;
  return `${day} ${month} ${yearBE}`;
}

function setPrDatePickerValue(dateInput = new Date()) {
  const displayEl = document.getElementById("prDateDisplay");
  const isoEl = document.getElementById("prDateIso");
  if (!displayEl || !isoEl) return;

  let d = dateInput instanceof Date ? dateInput : new Date();
  if (typeof dateInput === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim())) {
    const [y, m, day] = dateInput.trim().split("-").map(Number);
    d = new Date(y, m - 1, day);
  }
  if (isNaN(d.getTime())) d = new Date();

  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const isoStr = `${yyyy}-${mm}-${dd}`;
  const beStr = `${dd}/${mm}/${yyyy + 543}`;

  isoEl.value = isoStr;
  if (displayEl._flatpickr) {
    displayEl._flatpickr.setDate(d, false);
  }
  displayEl.value = beStr;
}

function initPrDatePicker() {
  const displayEl = document.getElementById("prDateDisplay");
  if (!displayEl || typeof flatpickr !== "function") return;

  flatpickr(displayEl, {
    locale: "th",
    dateFormat: "d/m/Y",
    allowInput: false,
    defaultDate: new Date(),
    onReady: function (selectedDates, dateStr, instance) {
      if (selectedDates.length > 0) {
        const d = selectedDates[0];
        instance.input.value = `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear() + 543}`;
      }
      if (instance.currentYearElement) {
        instance.currentYearElement.value = instance.currentYear + 543;
      }
    },
    onYearChange: function (selectedDates, dateStr, instance) {
      if (instance.currentYearElement) {
        instance.currentYearElement.value = instance.currentYear + 543;
      }
    },
    onMonthChange: function (selectedDates, dateStr, instance) {
      if (instance.currentYearElement) {
        instance.currentYearElement.value = instance.currentYear + 543;
      }
    },
    onChange: function (selectedDates, dateStr, instance) {
      if (selectedDates.length > 0) {
        const d = selectedDates[0];
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, "0");
        const dd = String(d.getDate()).padStart(2, "0");
        document.getElementById("prDateIso").value = `${yyyy}-${mm}-${dd}`;
        instance.input.value = `${dd}/${mm}/${yyyy + 543}`;
      }
    }
  });

  setPrDatePickerValue(new Date());
}

// ============================================================================
// 📤 6. SUBMIT, SAVE TO FIRESTORE & GENERATE GOOGLE DOC VIA CODE.GS
// ============================================================================
export async function submitPrForm() {
  const prType = document.querySelector('input[name="prType"]:checked')?.value || "";
  const category = document.querySelector('input[name="prCategory"]:checked')?.value || "";

  if (!prType || !category) {
    alert("❌ กรุณาเลือกประเภทการดำเนินการและหมวดหน่วยงานให้ครบถ้วน");
    return;
  }

  const prSubject = String(document.getElementById("prSubjectInput")?.value || "").trim();
  if (!prSubject) {
    alert(`❌ กรุณาระบุว่าขอ${prType}อะไร`);
    document.getElementById("prSubjectInput")?.focus();
    return;
  }

  // อ่านวันที่ขอซื้อ/ขอจ้าง และแปลงเป็นรูปแบบ พ.ศ. ภาษาไทย สำหรับ {{pr_date}}
  const prDateIso = document.getElementById("prDateIso")?.value.trim() || "";
  let prDateThai = "";
  if (prDateIso && /^\d{4}-\d{2}-\d{2}$/.test(prDateIso)) {
    const [y, m, d] = prDateIso.split("-").map(Number);
    const thaiMonths = [
      "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
      "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
    ];
    prDateThai = `${d} ${thaiMonths[m - 1]} ${y + 543}`;
  } else {
    prDateThai = formatThaiDateFull(new Date());
  }

  const orgUnit = document.getElementById("orgUnitSelect")?.value || "";
  const projSelect = document.getElementById("projectSelect");
  const selectedProjOpt = projSelect && projSelect.selectedIndex >= 0 ? projSelect.options[projSelect.selectedIndex] : null;
  const projectName = selectedProjOpt?.dataset?.projectName || projSelect?.value || "";

  const actSelect = document.getElementById("activitySelect");
  const planId = actSelect?.value || "";
  const selectedActOpt = actSelect && actSelect.selectedIndex >= 0 ? actSelect.options[actSelect.selectedIndex] : null;
  const projectId = selectedActOpt?.dataset?.projectId || selectedProjOpt?.dataset?.projectId || planId || "";
  const activityName = selectedActOpt?.dataset?.activityName || selectedActOpt?.textContent || "";
  const fundType = selectedActOpt?.dataset?.fundType || "";
  const responsiblePerson = selectedActOpt?.dataset?.responsiblePerson || "";

  const objective = document.getElementById("objectiveInput")?.value.trim() || "";
  const prName = document.getElementById("prNameInput")?.value.trim() || "";
  const prPos = cleanPositionTitle(document.getElementById("prPosInput")?.value);

  // อ่านรายการพัสดุทั้งหมดที่กรอก (วัสดุสำนักงานสูงสุด 105 / ฝ่าย-กลุ่มสาระสูงสุด 94)
  const items = [];
  let grandTotal = 0;
  let hasAnyPrice = false;

  document.querySelectorAll("#prItemsBody tr").forEach((tr, idx) => {
    const name = tr.querySelector(".item-name")?.value.trim() || "";
    const qtyRaw = tr.querySelector(".item-qty")?.value.trim() || "";
    const qty = parseFloat(qtyRaw) || 0;
    const unit = tr.querySelector(".item-unit")?.value.trim() || "";
    const priceRaw = tr.querySelector(".item-price")?.value.trim() || "";
    const price = priceRaw !== "" ? (parseFloat(priceRaw) || 0) : null;
    const amount = (price !== null && price > 0) ? Number((qty * price).toFixed(2)) : null;

    if (amount !== null && amount > 0) {
      hasAnyPrice = true;
      grandTotal += amount;
    }

    if (name) {
      items.push({
        no: idx + 1,
        name,
        qty: qtyRaw,
        unit,
        price,
        amount
      });
    }
  });

  if (items.length === 0) {
    alert("❌ กรุณากรอกรายการขอซื้อ/ขอจ้างอย่างน้อย 1 รายการ");
    return;
  }

  const maxAllowed = getMaxItemsForCategory(category);
  if (items.length > maxAllowed) {
    alert(`❌ หมวดนี้รองรับสูงสุด ${maxAllowed} รายการ (ปัจจุบันมี ${items.length} รายการ)`);
    return;
  }

  const btnSubmit = document.getElementById("btnSubmitPr");
  const originalBtnHtml = btnSubmit ? btnSubmit.innerHTML : "";
  if (btnSubmit) {
    btnSubmit.disabled = true;
    btnSubmit.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span>กำลังออกเลข กภ1 และสร้างเอกสาร...`;
  }

  try {
    const editingPrNo = document.getElementById("editingPrNo")?.value.trim() || "";
    const prNo = editingPrNo || (await generateNextPrNumber());
    const docKey = prNo.replace("/", "_");

    // ดึงชื่อฝ่ายจากตัวเลือกฝ่าย หรือจากข้อมูลโครงการ/กิจกรรมที่เลือกจริงใน budget_plans
    const activityDivision = String(selectedActOpt?.dataset?.division || "").trim();
    let divisionName = activityDivision || "บริหารทั่วไป";
    if (category === "division") {
      divisionName = orgUnit;
    } else if (category === "subject_group") {
      divisionName = activityDivision;
    }

    const subjectGroupName = category === "subject_group"
      ? orgUnit
      : (selectedActOpt?.dataset?.subjectGroup || "");

    // กำหนดค่า {{department}} ตามหมวดที่เลือก
    let departmentName = "";
    if (category === "subject_group") {
      const cleanSub = String(orgUnit || "").trim();
      departmentName = cleanSub.startsWith("กลุ่มสาระการเรียนรู้")
        ? cleanSub
        : `กลุ่มสาระการเรียนรู้${cleanSub}`;
    } else if (category === "division") {
      departmentName = String(orgUnit || "").trim();
    } else {
      // หมวดวัสดุสำนักงาน: ใช้ฝ่ายเจ้าของโครงการ/กิจกรรมที่เลือกจริง (เช่น งบประมาณ)
      departmentName = activityDivision || divisionName;
    }

    const divMeta = resolveDivisionMetadata(divisionName, subjectGroupName);

    // เลือก Template อัตโนมัติตามหมวดและจำนวนรายการจริง (1-105 หรือ 1-94)
    const selectedTemplate = resolveTemplateConfig(category, items.length, divisionName);
    const selectedTemplateId = selectedTemplate.id;
    const templateMaxSlots = selectedTemplate.max;

    // เตรียมตัวแปรรายการตามจำนวนช่องของ Template ชุดนั้น (รวมจำนวน + หน่วยนับใน pqt)
    const itemVariables = {};
    for (let i = 1; i <= templateMaxSlots; i++) {
      const it = items[i - 1];
      const prVal = (it && it.price !== null && it.price > 0) ? it.price : "";
      const spVal = (it && it.amount !== null && it.amount > 0) ? it.amount : "";
      const qtyWithUnit = it ? [it.qty, it.unit].filter(Boolean).join(" ") : "";

      itemVariables[`${i}`] = it ? String(i) : "";
      itemVariables[`prlist${i}`] = it ? it.name : "";
      itemVariables[`pqt${i}`] = qtyWithUnit;
      itemVariables[`un${i}`] = it ? it.unit : "";
      itemVariables[`ppu${i}`] = prVal;
      itemVariables[`ptt${i}`] = spVal;

      itemVariables[`n${i}`] = it ? String(i) : "";
      itemVariables[`list${i}`] = it ? it.name : "";
      itemVariables[`qu${i}`] = it ? String(it.qty) : "";
      itemVariables[`pr${i}`] = prVal;
      itemVariables[`sp${i}`] = spVal;
    }

    const finalTotal = hasAnyPrice && grandTotal > 0 ? Number(grandTotal.toFixed(2)) : "";
    const finalBathtext = finalTotal !== "" && typeof convertToThaiBahtTextLocal === "function"
      ? convertToThaiBahtTextLocal(finalTotal)
      : "";

    const resolvedCommittees = divMeta.committees || divMeta.committeed || "";
    const resolvedHeadSub = divMeta.head_sub || "";
    const resolvedHead = divMeta.head || resolvedHeadSub;

    const docData = {
      pr_no: prNo,
      PR_NO: prNo,
      pr_date: prDateThai,
      date: prDateThai,
      PR_TYPE: prType,
      pr_type: prType,
      category: category,
      org_unit: orgUnit,
      department: departmentName,
      subject_group: subjectGroupName,

      division: divMeta.division || "",
      division_prefix: divMeta.division_prefix || "",
      division_title: divMeta.division_title || "",
      full_division: divMeta.full_division || "",
      committees: resolvedCommittees,
      committeed: resolvedCommittees,
      committee: resolvedCommittees,
      head_sub: resolvedHeadSub,
      head_pos: divMeta.head_pos || "",
      head: resolvedHead,

      DB_director: "นางสาวสุธิดา ธนบัตร",
      head_officer: "นางสาวสุธิดา ธนบัตร",
      director: "นายเกียรติมงคล พูดเพราะ",
      financial_officer: "นางพรทิพย์ คงมาก",

      project_id: projectId,
      project: projectName,
      activities: activityName,
      fund_type: fundType,
      responsible_person: responsiblePerson,

      objective: prSubject,
      pr_subject: prSubject,
      to: objective,
      reason: objective,

      pr_name: prName,
      pr_pos: prPos,
      pos_pr: prPos,
      buyer: prName,
      pos_buyer: prPos,

      total: finalTotal,
      bathtext: finalBathtext,
      itemCount: items.length,
      templateMax: templateMaxSlots,
      ...itemVariables
    };

    const gasPayload = {
      secretKey: INTERNAL_SECRET_KEY,
      action: "generatePRDocFromTemplate",
      templateId: selectedTemplateId,
      docData: docData
    };

    const response = await fetch(GAS_DOC_MICROSERVICE_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(gasPayload)
    });

    const resJson = await response.json();
    if (!resJson || resJson.status !== "success") {
      throw new Error(resJson?.message || "ไม่สามารถสร้างเอกสารจาก Google Docs ได้");
    }

    const prRecord = {
      pr_no: prNo,
      doc_key: docKey,
      pr_date_iso: prDateIso,
      pr_date: prDateThai,
      category: category,
      pr_type: prType,
      org_unit: orgUnit,
      division: divMeta.division || "",
      subject_group: subjectGroupName,
      pr_subject: prSubject,
      subject: prSubject,
      plan_id: planId,
      project_id: projectId,
      project_name: projectName,
      activity_name: activityName,
      fund_type: fundType,
      responsible_person: responsiblePerson,
      objective: objective,
      items: items,
      total: finalTotal,
      bathtext: finalBathtext,
      pr_name: prName,
      pr_pos: prPos,
      pos_pr: prPos,
      committees: resolvedCommittees,
      committeed: resolvedCommittees,
      division_title: divMeta.division_title || "",
      head_sub: resolvedHeadSub,
      head_pos: divMeta.head_pos || "",
      head: resolvedHead,
      officer: divMeta.officer || "",
      template_id: selectedTemplateId,
      template_label: selectedTemplate.label,
      doc_url: resJson.docUrl || "",
      department: departmentName,
      updated_at: serverTimestamp()
    };

    if (!editingPrNo) {
      prRecord.created_at = serverTimestamp();
      prRecord.created_by = currentUser?.name || prName;
    }

    await setDoc(doc(db, "log_pr", docKey), prRecord, { merge: true });

    if (typeof insertAuditLog === "function" && currentUser) {
      await insertAuditLog(
        editingPrNo ? "UPDATE_PR" : "CREATE_PR",
        `${editingPrNo ? "แก้ไข" : "สร้าง"}บันทึกข้อความขอ${prType} เลขที่ ${prNo} (${selectedTemplate.label})`,
        currentUser
      );
    }

    setEditMode(prNo);
    document.getElementById("modalPrNoDisplay").textContent = prNo;

    const btnDoc = document.getElementById("btnOpenGoogleDoc");
    if (btnDoc) btnDoc.href = resJson.docUrl || "#";

    const successModal = new bootstrap.Modal(document.getElementById("prSuccessModal"));
    successModal.show();

  } catch (err) {
    console.error("❌ submitPrForm Error:", err);
    alert("❌ เกิดข้อผิดพลาด: " + err.message);
  } finally {
    if (btnSubmit) {
      btnSubmit.disabled = false;
      btnSubmit.innerHTML = originalBtnHtml;
    }
  }
}

function convertToThaiBahtTextLocal(amount) {
  const num = parseFloat(amount);
  if (isNaN(num) || num <= 0) return "";
  const txtNum = ["ศูนย์", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"];
  const txtDigit = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน", "ล้าน"];
  const [intPart, decPart] = num.toFixed(2).split(".");
  const readInt = (str) => {
    let res = "";
    const len = str.length;
    for (let i = 0; i < len; i++) {
      const n = parseInt(str[i], 10);
      const pos = (len - i - 1) % 6;
      if (len - i - 1 > 0 && pos === 0 && i > 0) res += "ล้าน";
      if (n !== 0) {
        if (pos === 1 && n === 1) res += "สิบ";
        else if (pos === 1 && n === 2) res += "ยี่สิบ";
        else if (pos === 0 && n === 1 && len > 1 && str[i - 1] !== "0") res += "เอ็ด";
        else res += txtNum[n] + txtDigit[pos];
      }
    }
    return res;
  };
  let text = (parseInt(intPart, 10) === 0 ? "ศูนย์" : readInt(intPart)) + "บาท";
  text += decPart === "00" ? "ถ้วน" : readInt(decPart) + "สตางค์";
  return text;
}

// ============================================================================
// 🔍 7. SEARCH, HISTORY & LOAD FOR EDITING
// ============================================================================
export async function searchPrByNo(prNoParam = "") {
  const inputVal = (prNoParam || document.getElementById("searchPrNoInput")?.value || "").trim();
  if (!inputVal) {
    alert("กรุณากรอกเลขที่เอกสาร เช่น กภ1.0001/70");
    return;
  }

  const docKey = inputVal.replace("/", "_");
  try {
    const docSnap = await getDoc(doc(db, "log_pr", docKey));
    if (!docSnap.exists()) {
      alert(`⚠️ ไม่พบข้อมูลบันทึกข้อความเลขที่ "${inputVal}"`);
      return;
    }

    const data = docSnap.data();
    populateFormForEdit(data);
  } catch (err) {
    alert("❌ ค้นหาข้อมูลล้มเหลว: " + err.message);
  }
}

function populateFormForEdit(data) {
  const histModalEl = document.getElementById("historyModal");
  if (histModalEl && window.bootstrap) {
    const inst = bootstrap.Modal.getOrCreateInstance(histModalEl);
    inst.hide();
  }

  document.querySelectorAll(".modal-backdrop").forEach((el) => el.remove());
  document.body.classList.remove("modal-open");
  document.body.style.removeProperty("overflow");
  document.body.style.removeProperty("padding-right");

  // 1. คืนค่าวันที่ขอซื้อ/ขอจ้าง (พ.ศ.) ลงในปฏิทิน
  let dateObj = new Date();
  if (data.pr_date_iso && /^\d{4}-\d{2}-\d{2}$/.test(String(data.pr_date_iso).trim())) {
    const [y, m, d] = String(data.pr_date_iso).trim().split("-").map(Number);
    dateObj = new Date(y, m - 1, d);
  }
  const isoStr = `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, "0")}-${String(dateObj.getDate()).padStart(2, "0")}`;
  const beStr = `${String(dateObj.getDate()).padStart(2, "0")}/${String(dateObj.getMonth() + 1).padStart(2, "0")}/${dateObj.getFullYear() + 543}`;
  const prDateIsoEl = document.getElementById("prDateIso");
  const prDateDispEl = document.getElementById("prDateDisplay");
  if (prDateIsoEl) prDateIsoEl.value = isoStr;
  if (prDateDispEl) {
    if (prDateDispEl._flatpickr) prDateDispEl._flatpickr.setDate(dateObj, false);
    prDateDispEl.value = beStr;
  }

  // 2. เลือกประเภท ขอซื้อ / ขอจ้าง
  const typeRadio = document.querySelector(`input[name="prType"][value="${data.pr_type || "ซื้อ"}"]`);
  if (typeRadio) typeRadio.checked = true;
  handlePrTypeChange();

  let resolvedCat = data.category || "division";
  if (resolvedCat === "division" && data.org_scope === "subject_group") {
    resolvedCat = "subject_group";
  }

  const catRadio = document.querySelector(`input[name="prCategory"][value="${resolvedCat}"]`);
  if (catRadio) catRadio.checked = true;
  handleCategoryChange();

  // 3. เลือกฝ่าย หรือ กลุ่มสาระ -> โครงการ -> กิจกรรม
  if (resolvedCat === "office") {
    handleOrgUnitSelect(data.project_name || "", data.plan_id || data.activity_name || "");
  } else {
    const unitVal = data.org_unit || (resolvedCat === "subject_group" ? data.subject_group : data.division) || "";
    populateOrgUnitDropdown(resolvedCat, unitVal);
    handleOrgUnitSelect(data.project_name || "", data.plan_id || data.activity_name || "");
  }

  document.getElementById("objectiveInput").value = data.objective || "";
  document.getElementById("prNameInput").value = data.pr_name || "";
  document.getElementById("prPosInput").value = cleanPositionTitle(data.pr_pos || data.pos_pr);
  document.getElementById("prSubjectInput").value = data.pr_subject || data.subject || "";

  const tbody = document.getElementById("prItemsBody");
  if (tbody) {
    tbody.innerHTML = "";
    const maxAllowed = getMaxItemsForCategory(resolvedCat);
    const items = Array.isArray(data.items) && data.items.length > 0 ? data.items : [{}];
    items.slice(0, maxAllowed).forEach((it) => addPrItemRow(it));
  }

  setEditMode(data.pr_no);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function setEditMode(prNo) {
  document.getElementById("editingPrNo").value = prNo;
  document.getElementById("searchPrNoInput").value = prNo;
  document.getElementById("editingPrNoBadge").textContent = prNo;
  document.getElementById("editModeBanner")?.classList.remove("d-none");
}

export function resetPrForm() {
  document.getElementById("prForm")?.reset();

  // รีเซ็ตวันที่ขอซื้อ/ขอจ้าง เป็นวันที่ปัจจุบัน (พ.ศ.)
  const now = new Date();
  const isoToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const beToday = `${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear() + 543}`;
  const prDateIsoEl = document.getElementById("prDateIso");
  const prDateDispEl = document.getElementById("prDateDisplay");
  if (prDateIsoEl) prDateIsoEl.value = isoToday;
  if (prDateDispEl) {
    if (prDateDispEl._flatpickr) prDateDispEl._flatpickr.setDate(now, false);
    prDateDispEl.value = beToday;
  }

  if (currentUser) {
    const prNameInput = document.getElementById("prNameInput");
    const prPosInput = document.getElementById("prPosInput");
    if (prNameInput) prNameInput.value = currentUser.name || "";
    if (prPosInput) prPosInput.value = cleanPositionTitle(currentUser.position || currentUser.pos);
  }

  document.getElementById("editingPrNo").value = "";
  document.getElementById("searchPrNoInput").value = "";
  document.getElementById("editModeBanner")?.classList.add("d-none");
  document.getElementById("planBudgetBadge")?.classList.add("d-none");
  document.getElementById("prSubjectStepSection")?.classList.add("d-none");

  document.getElementById("categoryStepSection")?.classList.add("d-none");
  document.getElementById("officeTemplateNotice")?.classList.add("d-none");
  document.getElementById("formDetailsWrapper")?.classList.add("d-none");

  const grandDisp = document.getElementById("prGrandTotalDisplay");
  if (grandDisp) grandDisp.textContent = "-";

  renderInitialItemRows();
  initCurrentUser();
}

export async function loadPrHistory() {
  const tbody = document.getElementById("prHistoryTableBody");
  if (!tbody) return;

  if (!currentUser) initCurrentUser();
  const userName = cleanText(currentUser?.name);

  if (!userName) {
    tbody.innerHTML = `<tr><td colspan="6" class="text-center py-4 text-danger">ไม่พบข้อมูลผู้ใช้งาน กรุณาเข้าสู่ระบบใหม่อีกครั้ง</td></tr>`;
    return;
  }

  tbody.innerHTML = `<tr><td colspan="6" class="text-center py-4 text-muted">กำลังโหลดประวัติของ ${escapeHtml(userName)}...</td></tr>`;

  try {
    const q = query(
      collection(db, "log_pr"),
      where("created_by", "==", userName),
      orderBy("updated_at", "desc"),
      limit(50)
    );
    const snap = await getDocs(q);

    if (snap.empty) {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center py-4 text-muted">ยังไม่มีประวัติบันทึกข้อความของ ${escapeHtml(userName)}</td></tr>`;
      return;
    }

    let html = "";
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const catLabel = d.category === "office" ? "วัสดุสำนักงาน" : (d.org_unit || d.division || "-");
      const subjectText = d.pr_subject || d.subject || d.objective || "-";

      html += `
        <tr>
          <td class="fw-bold text-navy text-nowrap">${escapeHtml(d.pr_no)}</td>
          <td><span class="badge ${d.pr_type === "จ้าง" ? "bg-warning text-dark" : "bg-primary"}">${escapeHtml(d.pr_type || "ซื้อ")}</span></td>
          <td>${escapeHtml(catLabel)}</td>
          <td>${escapeHtml(subjectText)}</td>
          <td class="text-nowrap">${escapeHtml(d.pr_name || "-")}</td>
          <td class="text-center text-nowrap">
            <button type="button" class="btn btn-sm btn-outline-primary fw-bold" onclick="searchPrByNo('${escapeHtml(d.pr_no)}')">
              <i class="bi bi-arrow-down-circle me-1"></i> ดึงข้อมูลแก้ไข
            </button>
          </td>
        </tr>
      `;
    });
    tbody.innerHTML = html;
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="6" class="text-center py-4 text-danger">โหลดประวัติล้มเหลว: ${escapeHtml(err.message)}</td></tr>`;
  }
}

async function loadBudgetPlans() {
  try {
    const snap = await getDocs(collection(db, "budget_plans"));
    const list = [];

    snap.forEach((docSnap) => {
      const d = docSnap.data();

      const status = cleanText(d.project_status).toLowerCase();
      if (status === "cancelled" || status === "rejected" || status === "ยกเลิก") return;

      const fy = Number(d.fiscal_year || 2570);
      if (fy !== 2570) return;

      const projectId = cleanText(d.project_id);
      const rawDiv = cleanText(d.division || d["ฝ่าย"]);
      const subjectGroup = cleanText(
        d.subject_group || d.department || d.group || d.learning_group || d["กลุ่มสาระ"]
      );

      const total = Number(d.total_budget || 0);
      const used = Number(d.used_budget || 0);
      const remain = Number(d.remaining_budget ?? (total - used));

      list.push({
        id: docSnap.id,
        project_id: projectId,
        division: normalizeDivisionName(rawDiv),
        raw_division: rawDiv,
        subject_group: subjectGroup,
        project_name: cleanText(d.project_name || d["โครงการ"]),
        activity_name: cleanText(d.activity_name || d["กิจกรรม"]),
        fiscal_year: fy,
        fund_type: cleanText(d.fund_type || d["ประเภทเงิน"] || "รายได้สถานศึกษา"),
        responsible_person: cleanText(d.responsible_person || d.owner || d["ผู้รับผิดชอบ"]),
        project_status: status || "approved",
        total_budget: total,
        used_budget: used,
        remaining_budget: remain
      });
    });

    list.sort((a, b) => a.project_id.localeCompare(b.project_id, undefined, { numeric: true }));
    allBudgetPlans = list;
    console.log(`✅ โหลดแผนงบประมาณสำเร็จ: ${allBudgetPlans.length} รายการ`);

    const currentUnit = document.getElementById("orgUnitSelect")?.value;
    if (currentUnit) {
      handleOrgUnitSelect();
    }
  } catch (err) {
    console.error("❌ โหลด budget_plans ล้มเหลว:", err);
  }
}

async function loadCommittees() {
  try {
    const snap = await getDocs(collection(db, "committees"));
    const list = [];
    snap.forEach((docSnap) => {
      list.push({ id: docSnap.id, ...docSnap.data() });
    });
    allCommittees = list;
  } catch (err) {
    console.warn("⚠️ โหลด committees ล้มเหลว:", err);
  }
}

// รายชื่อรหัสโครงการทั้ง 83 รายการที่แยกไปอยู่ภายใต้ "3. กลุ่มสาระ" แล้ว
const DEPARTMENT_PROJECT_IDS = new Set([
  // วิทยาศาสตร์และเทคโนโลยี (29 รายการ)
  "70031", "70032", "70033", "70034", "70035", "70036", "70037", "70038", "70039", "70040",
  "70041", "70042", "70043", "70044", "70045", "70046", "70047", "70048", "70049", "70050",
  "70051", "70052", "70053", "70059", "70060", "70061", "70062", "70063", "70064",
  // ภาษาไทย (3 รายการ)
  "70056", "70057", "70058",
  // คณิตศาสตร์ (2 รายการ)
  "70065", "70066",
  // สังคมศึกษา ศาสนา และวัฒนธรรม (10 รายการ)
  "70067", "70068", "70069", "70070", "70071", "70072", "70073", "70074", "70075", "70076",
  // สุขศึกษาและพลศึกษา (6 รายการ)
  "70078", "70079", "70080", "70081", "70082", "70083",
  // ศิลปะ (5 รายการ)
  "70084", "70085", "70086", "70087", "70088",
  // การงานอาชีพ (4 รายการ)
  "70089", "70090", "70091", "70092",
  // ภาษาต่างประเทศ (24 รายการ)
  "70093", "70094", "70095", "70096", "70097", "70098", "70099", "70100", "70101", "70102",
  "70103", "70104", "70105", "70106", "70107", "70108", "70109",
  "70178", "70179", "70180", "70181", "70182", "70183", "70184"
]);

// 1. ตรวจสอบว่าเป็นรายการของ "1. วัสดุสำนักงาน" หรือไม่
function isOfficeSupplyPlan(plan) {
  if (!plan || !["70147", "70148", "70151"].includes(plan.project_id)) return false;
  const act = cleanText(plan.activity_name);
  return (
    act.includes("กิจกรรมที่ 1 การจัดซื้อวัสดุและครุภัณฑ์") ||
    act.includes("กิจกรรมที่ 5 ค่าซ่อมวัสดุครุภัณฑ์สำนักงาน")
  );
}

// 2. ตรวจสอบว่าเป็นรายการที่แยกไปอยู่ภายใต้ "3. กลุ่มสาระ" หรือไม่ (ไม่ให้แสดงซ้ำเมื่อเลือก "2. ฝ่าย")
function isDepartmentPlan(plan) {
  if (!plan) return false;
  if (cleanText(plan.subject_group)) return true;
  return DEPARTMENT_PROJECT_IDS.has(String(plan.project_id || "").trim());
}

async function generateNextPrNumber() {
  const fyTwoDigits = getThaiFiscalYearTwoDigits(new Date());
  const counterDocId = `pr_${fyTwoDigits}`;
  const counterRef = doc(db, "log_no", counterDocId);

  return await runTransaction(db, async (transaction) => {
    const snap = await transaction.get(counterRef);
    const data = snap.exists() ? snap.data() : {};

    // อ่าน prefix จาก Firestore (ถ้ายังไม่มีให้ใช้ค่าเริ่มต้น "กภ")
    const prefix = data.prefix ? String(data.prefix).trim() : "กภ1.";
    // อ่าน last_number ล่าสุดแล้วบวก 1
    const nextSeq = Number(data.last_number || 0) + 1;

    transaction.set(counterRef, {
      prefix: prefix,
      last_number: nextSeq,
      fiscal_year: fyTwoDigits,
      updated_at: serverTimestamp()
    }, { merge: true });

    const paddedSeq = String(nextSeq).padStart(4, "0");
    return `${prefix}${paddedSeq}/${fyTwoDigits}`;
  });
}

// ============================================================================
// 🌐 GLOBAL EXPORTS
// ============================================================================
window.handleCategoryChange = handleCategoryChange;
window.handlePrTypeChange = handlePrTypeChange;
window.handleOrgUnitSelect = handleOrgUnitSelect;
window.handleProjectSelect = handleProjectSelect;
window.handleActivitySelect = handleActivitySelect;
window.addPrItemRow = addPrItemRow;
window.removePrItemRow = removePrItemRow;
window.submitPrForm = submitPrForm;
window.searchPrByNo = searchPrByNo;
window.resetPrForm = resetPrForm;
window.loadPrHistory = loadPrHistory;
window.calculatePrItemTotals = calculatePrItemTotals;