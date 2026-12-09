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
  orderBy,
  limit,
  runTransaction,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// ============================================================================
// ⚙️ CONFIGURATION
// ============================================================================
const GAS_DOC_MICROSERVICE_URL = "https://script.google.com/macros/s/AKfycbwX653dlaUHJmpcq6y-UOYJlDkN7u7UZhGeqRV-egjEtMEDUk1O-EWm6Db7ZbD66HkAxQ/exec";
const INTERNAL_SECRET_KEY = "witchachaiyakul";

// Template ID สำหรับ ฝ่าย และ กลุ่มสาระ (1-5 รายการ)
const TEMPLATE_DIV_1_5 = "1xk5wH_1utSuFZzeX7vnefPTpj_kiBHPg0MPgE5pvwow";
const MAX_PR_ITEMS = 5;

// ลำดับ 5 กลุ่มบริหารงานตามแผนงบประมาณ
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
async function initPrPage() {
  initCurrentUser();
  renderInitialItemRows();
  resetPrForm();
  await Promise.all([loadBudgetPlans(), loadCommittees()]);
}

function initCurrentUser() {
  try {
    const raw = sessionStorage.getItem("kbs_user");
    if (raw) {
      currentUser = JSON.parse(raw);
      const nameElem = document.getElementById("headerUserName");
      const posElem = document.getElementById("headerUserPosition");
      if (nameElem) nameElem.textContent = currentUser.name || "ผู้ใช้งาน";
      if (posElem) posElem.textContent = `ตำแหน่ง: ${currentUser.position || currentUser.pos || "-"}`;

      const prNameInput = document.getElementById("prNameInput");
      const prPosInput = document.getElementById("prPosInput");
      if (prNameInput && !prNameInput.value) prNameInput.value = currentUser.name || "";
      if (prPosInput && !prPosInput.value) prPosInput.value = currentUser.position || currentUser.pos || "";
    }
  } catch (e) {
    console.warn("⚠️ อ่านข้อมูลผู้ใช้งานไม่สำเร็จ:", e);
  }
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
  const categoryStep = document.getElementById("categoryStepSection");
  if (!checkedType) {
    categoryStep?.classList.add("d-none");
    return;
  }

  categoryStep?.classList.remove("d-none");

  const prType = checkedType.value;
  const objLabel = document.getElementById("objectiveLabel");
  const prNameLabel = document.getElementById("prNameLabel");

  if (objLabel) {
    objLabel.innerHTML = `ขออนุมัติ${prType} (ระบุรายละเอียด/วัตถุประสงค์ว่าจะ${prType}อะไร) <span class="text-danger">*</span>`;
  }
  if (prNameLabel) {
    prNameLabel.innerHTML = `ชื่อผู้ขอ${prType} ({{pr_name}}) <span class="text-danger">*</span>`;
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
    // 1. วัสดุสำนักงาน: ซ่อนช่องเลือกฝ่าย แล้วโหลดโครงการ 70147 กับ 2 กิจกรรมให้อัตโนมัติ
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
    updateAutoDivisionInfo(resolvedDivision);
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
  const divName = selectedOpt?.dataset?.division || "";
  const remain = Number(selectedOpt?.dataset?.remain || 0);
  const fundType = selectedOpt?.dataset?.fundType || "-";
  const respPerson = selectedOpt?.dataset?.responsiblePerson || "-";

  if (divName) updateAutoDivisionInfo(divName);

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
function resolveDivisionMetadata(divisionName) {
  const divStr = String(divisionName || "").trim();
  let divPrefix = "รองผู้อำนวยการกลุ่มบริหารงาน";
  if (divStr.includes("กิจการนักเรียน")) {
    divPrefix = "ครูปฏิบัติหน้าที่รองผู้อำนวยการกลุ่มบริหารงาน";
  }
  const divisionTitle = divStr ? `${divPrefix}${divStr}` : "";

  let committeed = "";
  if (divStr.includes("บุคคล")) committeed = "ว่าที่ร้อยตรีศรายุทธ พงค์ทองเมือง";
  else if (divStr.includes("วิชาการ")) committeed = "นางคนึงนิตย์ แฉล้มรักษ์";
  else if (divStr.includes("งบประมาณ")) committeed = "นางสาวสุทธิดา ธนบัตร";
  else if (divStr.includes("บริหารทั่วไป")) committeed = "นายวัชระ เปียกบุตร";
  else if (divStr.includes("กิจการนักเรียน")) committeed = "นายจีรพจน์ ทองขาว";

  let officer = "";
  if (divStr) {
    for (const c of allCommittees) {
      if (!c.officer) continue;
      const assignedDivs = Array.isArray(c.officer)
        ? c.officer.map((d) => String(d).trim())
        : String(c.officer).split(",").map((d) => d.trim());
      if (assignedDivs.includes(divStr)) {
        officer = c.name || c.comm_name || "";
        break;
      }
    }
  }

  return {
    division: divStr,
    division_prefix: divPrefix,
    division_title: divisionTitle,
    full_division: divisionTitle,
    committeed: committeed,
    committee: committeed,
    officer: officer
  };
}

function updateAutoDivisionInfo(divisionName) {
  const meta = resolveDivisionMetadata(divisionName);
  const elComm = document.getElementById("dispCommitteed");
  const elOff = document.getElementById("dispOfficer");
  const elTitle = document.getElementById("dispDivisionTitle");

  if (elComm) elComm.textContent = meta.committeed || "-";
  if (elOff) elOff.textContent = meta.officer || "-";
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

  const currentCount = tbody.querySelectorAll("tr").length;
  if (currentCount >= MAX_PR_ITEMS) {
    alert(`⚠️ Template ปัจจุบันรองรับสูงสุด ${MAX_PR_ITEMS} รายการครับ`);
    return;
  }

  const tr = document.createElement("tr");
  tr.innerHTML = `
    <td class="text-center fw-bold row-index">${currentCount + 1}</td>
    <td>
      <input type="text" class="form-control item-name" placeholder="ระบุรายการพัสดุ / งานจ้าง" value="${escapeHtml(itemData?.name || "")}" required>
    </td>
    <td>
      <input type="number" step="any" min="0.01" class="form-control text-end item-qty" placeholder="จำนวน" value="${escapeHtml(itemData?.qty || "")}" required>
    </td>
    <td>
      <input type="text" class="form-control item-unit" placeholder="เช่น อัน, กล่อง, งาน" value="${escapeHtml(itemData?.unit || "")}" required>
    </td>
    <td class="text-center">
      <button type="button" class="btn btn-outline-danger btn-sm" onclick="removePrItemRow(this)">
        <i class="bi bi-trash"></i>
      </button>
    </td>
  `;
  tbody.appendChild(tr);
  refreshItemRowNumbers();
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
}

function refreshItemRowNumbers() {
  const tbody = document.getElementById("prItemsBody");
  if (!tbody) return;
  const rows = tbody.querySelectorAll("tr");
  rows.forEach((tr, idx) => {
    const cell = tr.querySelector(".row-index");
    if (cell) cell.textContent = idx + 1;
  });

  const countDisp = document.getElementById("itemCountDisplay");
  if (countDisp) countDisp.textContent = rows.length;

  const btnAdd = document.getElementById("btnAddItemRow");
  if (btnAdd) btnAdd.disabled = rows.length >= MAX_PR_ITEMS;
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

async function generateNextPrNumber() {
  const fyTwoDigits = getThaiFiscalYearTwoDigits(new Date());
  const counterDocId = `pr_${fyTwoDigits}`;
  const counterRef = doc(db, "log_no", counterDocId);

  return await runTransaction(db, async (transaction) => {
    const snap = await transaction.get(counterRef);
    let nextSeq = 1;
    if (snap.exists()) {
      nextSeq = Number(snap.data().last_number || 0) + 1;
    }

    transaction.set(counterRef, {
      last_number: nextSeq,
      fiscal_year: fyTwoDigits,
      updated_at: serverTimestamp()
    }, { merge: true });

    const paddedSeq = String(nextSeq).padStart(4, "0");
    return `กภ${paddedSeq}/${fyTwoDigits}`;
  });
}

function formatThaiDateFull(dateObj = new Date()) {
  const thaiMonths = [
    "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
    "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
  ];
  return `${dateObj.getDate()} ${thaiMonths[dateObj.getMonth()]} พ.ศ. ${dateObj.getFullYear() + 543}`;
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
  const prPos = document.getElementById("prPosInput")?.value.trim() || "";

  const items = [];
  document.querySelectorAll("#prItemsBody tr").forEach((tr, idx) => {
    const name = tr.querySelector(".item-name")?.value.trim() || "";
    const qty = tr.querySelector(".item-qty")?.value.trim() || "";
    const unit = tr.querySelector(".item-unit")?.value.trim() || "";
    if (name) {
      items.push({ no: idx + 1, name, qty, unit });
    }
  });

  if (items.length === 0) {
    alert("❌ กรุณากรอกรายการขอซื้อ/ขอจ้างอย่างน้อย 1 รายการ");
    return;
  }

  const btnSubmit = document.getElementById("btnSubmitPr");
  const originalBtnHtml = btnSubmit ? btnSubmit.innerHTML : "";
  if (btnSubmit) {
    btnSubmit.disabled = true;
    btnSubmit.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span>กำลังออกเลข กภ และสร้างเอกสาร...`;
  }

  try {
    const editingPrNo = document.getElementById("editingPrNo")?.value.trim() || "";
    const prNo = editingPrNo || (await generateNextPrNumber());
    const docKey = prNo.replace("/", "_");

    let divisionName = "บริหารทั่วไป";
    if (category === "division") {
      divisionName = orgUnit;
    } else if (category === "subject_group") {
      divisionName = selectedActOpt?.dataset?.division || "";
    }

    const subjectGroupName = category === "subject_group"
      ? orgUnit
      : (selectedActOpt?.dataset?.subjectGroup || "");

    const divMeta = resolveDivisionMetadata(divisionName);
    const thaiDateStr = formatThaiDateFull(new Date());

    const itemVariables = {};
    for (let i = 1; i <= MAX_PR_ITEMS; i++) {
      const it = items[i - 1];
      itemVariables[`n${i}`] = it ? String(i) : "";
      itemVariables[`list${i}`] = it ? it.name : "";
      itemVariables[`qu${i}`] = it ? String(it.qty) : "";
      itemVariables[`un${i}`] = it ? it.unit : "";

      itemVariables[`item${i}`] = it ? it.name : "";
      itemVariables[`qty${i}`] = it ? String(it.qty) : "";
      itemVariables[`unit${i}`] = it ? it.unit : "";
    }

    const docData = {
      pr_no: prNo,
      PR_NO: prNo,
      date: thaiDateStr,
      PR_TYPE: prType,
      pr_type: prType,
      category: category,
      org_unit: orgUnit,
      subject_group: subjectGroupName,

      division: divMeta.division,
      division_prefix: divMeta.division_prefix,
      division_title: divMeta.division_title,
      full_division: divMeta.full_division,
      committeed: divMeta.committeed,
      committee: divMeta.committee,
      officer: divMeta.officer,

      DB_director: "นางสาวเปรมฤดี จูหลง",
      head_officer: "นางสาวเปรมฤดี จูหลง",
      director: "นายเกียรติมงคล พูดเพราะ",
      financial_officer: "นางพรทิพย์ คงมาก",

      project_id: projectId,
      project: projectName,
      activities: activityName,
      fund_type: fundType,
      responsible_person: responsiblePerson,
      objective: objective,

      pr_name: prName,
      pos_pr: prPos,
      buyer: prName,
      pos_buyer: prPos,

      itemCount: items.length,
      ...itemVariables
    };

    const gasPayload = {
      secretKey: INTERNAL_SECRET_KEY,
      action: "generatePRDocFromTemplate",
      templateId: TEMPLATE_DIV_1_5,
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
      category: category,
      pr_type: prType,
      org_unit: orgUnit,
      division: divMeta.division,
      subject_group: subjectGroupName,
      plan_id: planId,
      project_id: projectId,
      project_name: projectName,
      activity_name: activityName,
      fund_type: fundType,
      responsible_person: responsiblePerson,
      objective: objective,
      items: items,
      pr_name: prName,
      pos_pr: prPos,
      committeed: divMeta.committeed,
      division_title: divMeta.division_title,
      officer: divMeta.officer,
      template_id: TEMPLATE_DIV_1_5,
      doc_url: resJson.docUrl || "",
      pdf_url: resJson.pdfDownloadUrl || "",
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
        `${editingPrNo ? "แก้ไข" : "สร้าง"}บันทึกข้อความขอ${prType} เลขที่ ${prNo}`,
        currentUser
      );
    }

    setEditMode(prNo);
    document.getElementById("modalPrNoDisplay").textContent = prNo;

    const btnDoc = document.getElementById("btnOpenGoogleDoc");
    const btnPdf = document.getElementById("btnOpenPdfDoc");
    if (btnDoc) btnDoc.href = resJson.docUrl || "#";
    if (btnPdf) btnPdf.href = resJson.pdfDownloadUrl || "#";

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

// ============================================================================
// 🔍 7. SEARCH, HISTORY & LOAD FOR EDITING
// ============================================================================
export async function searchPrByNo(prNoParam = "") {
  const inputVal = (prNoParam || document.getElementById("searchPrNoInput")?.value || "").trim();
  if (!inputVal) {
    alert("กรุณากรอกเลขที่เอกสาร เช่น กภ0001/70");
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
  if (histModalEl) {
    const inst = bootstrap.Modal.getInstance(histModalEl);
    if (inst) inst.hide();
  }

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
  document.getElementById("prPosInput").value = data.pos_pr || "";

  const tbody = document.getElementById("prItemsBody");
  if (tbody) {
    tbody.innerHTML = "";
    const items = Array.isArray(data.items) && data.items.length > 0 ? data.items : [{}];
    items.slice(0, MAX_PR_ITEMS).forEach((it) => addPrItemRow(it));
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
  document.getElementById("editingPrNo").value = "";
  document.getElementById("searchPrNoInput").value = "";
  document.getElementById("editModeBanner")?.classList.add("d-none");
  document.getElementById("planBudgetBadge")?.classList.add("d-none");

  document.getElementById("categoryStepSection")?.classList.add("d-none");
  document.getElementById("officeTemplateNotice")?.classList.add("d-none");
  document.getElementById("formDetailsWrapper")?.classList.add("d-none");

  renderInitialItemRows();
  initCurrentUser();
}

export async function loadPrHistory() {
  const tbody = document.getElementById("prHistoryTableBody");
  if (!tbody) return;
  tbody.innerHTML = `<tr><td colspan="6" class="text-center py-4 text-muted">กำลังโหลดประวัติ...</td></tr>`;

  try {
    const q = query(collection(db, "log_pr"), orderBy("updated_at", "desc"), limit(50));
    const snap = await getDocs(q);

    if (snap.empty) {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center py-4 text-muted">ยังไม่มีประวัติบันทึกข้อความ</td></tr>`;
      return;
    }

    let html = "";
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const catLabel = d.category === "office" ? "วัสดุสำนักงาน" : (d.org_unit || d.division || "-");
      html += `
        <tr>
          <td class="fw-bold text-navy text-nowrap">${escapeHtml(d.pr_no)}</td>
          <td><span class="badge ${d.pr_type === "จ้าง" ? "bg-warning text-dark" : "bg-primary"}">${escapeHtml(d.pr_type || "ซื้อ")}</span></td>
          <td>${escapeHtml(catLabel)}</td>
          <td>${escapeHtml(d.objective || "-")}</td>
          <td class="text-nowrap">${escapeHtml(d.pr_name || "-")}</td>
          <td class="text-center text-nowrap">
            <button type="button" class="btn btn-sm btn-outline-primary me-1" onclick="searchPrByNo('${escapeHtml(d.pr_no)}')">
              <i class="bi bi-pencil-square"></i> แก้ไข
            </button>
            ${d.pdf_url ? `<a href="${escapeHtml(d.pdf_url)}" target="_blank" class="btn btn-sm btn-outline-danger"><i class="bi bi-file-pdf"></i></a>` : ""}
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