// public/js/sport-class.js
import { db, insertAuditLog } from "./firestore.js";
import {
  collection,
  doc,
  getDocs,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  runTransaction,
  query,
  where,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// ============================================================================
// 📦 STATE & CACHE
// ============================================================================
let categoriesCache = [];
let usagesCache = [];
let categoryModalInstance = null;
let usageModalInstance = null;

const COL_CATEGORIES = "sport_program";
const COL_USAGES = "sport_program_usage";

function getCurrentUser() {
  try {
    return JSON.parse(sessionStorage.getItem("kbs_user") || "null");
  } catch {
    return null;
  }
}

function formatMoney(num) {
  return Number(num || 0).toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function formatThaiDate(dateStr) {
  if (!dateStr) return "-";
  const parts = String(dateStr).split("-");
  if (parts.length !== 3) return dateStr;
  const thaiMonths = [
    "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
    "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."
  ];
  const y = Number(parts[0]) + 543;
  const m = thaiMonths[Number(parts[1]) - 1] || "";
  const d = Number(parts[2]);
  return `${d} ${m} ${y}`;
}

// ============================================================================
// 🚀 INITIALIZATION
// ============================================================================
document.addEventListener("DOMContentLoaded", () => {
  const catEl = document.getElementById("categoryModal");
  const useEl = document.getElementById("usageModal");
  if (catEl) categoryModalInstance = new bootstrap.Modal(catEl);
  if (useEl) usageModalInstance = new bootstrap.Modal(useEl);

  loadSportSubsidyData();
});

// ============================================================================
// 🔄 1. โหลดข้อมูลประเภทเงินอุดหนุน และ รายการเบิกจ่าย
// ============================================================================
export async function loadSportSubsidyData() {
  const fiscalYear = document.getElementById("filterFiscalYear")?.value || "2570";
  const catTbody = document.getElementById("categoryTableBody");
  const useTbody = document.getElementById("usageTableBody");

  if (catTbody) {
    catTbody.innerHTML = `<tr><td colspan="8" class="text-center py-4 text-muted"><div class="spinner-border spinner-border-sm text-primary me-2"></div>กำลังโหลดข้อมูล...</td></tr>`;
  }
  if (useTbody) {
    useTbody.innerHTML = `<tr><td colspan="7" class="text-center py-4 text-muted"><div class="spinner-border spinner-border-sm text-primary me-2"></div>กำลังโหลดประวัติการใช้จ่าย...</td></tr>`;
  }

  try {
    // ดึงประเภทเงินอุดหนุนตามปีงบประมาณ
    const qCat = query(collection(db, COL_CATEGORIES), where("fiscal_year", "==", fiscalYear));
    const catSnap = await getDocs(qCat);
    const cats = [];
    catSnap.forEach((d) => cats.push({ id: d.id, ...d.data() }));
    cats.sort((a, b) => (a.order || 999) - (b.order || 999));
    categoriesCache = cats;

    // ดึงประวัติการใช้เงินตามปีงบประมาณ
    const qUse = query(collection(db, COL_USAGES), where("fiscal_year", "==", fiscalYear));
    const useSnap = await getDocs(qUse);
    const uses = [];
    useSnap.forEach((d) => uses.push({ id: d.id, ...d.data() }));
    uses.sort((a, b) => String(b.use_date || "").localeCompare(String(a.use_date || "")));
    usagesCache = uses;

    // แสดง/ซ่อน แถบสร้างรายการตั้งต้น
    const banner = document.getElementById("quickInitBanner");
    const bannerYearText = document.getElementById("bannerYearText");
    if (banner) {
      if (categoriesCache.length === 0) {
        banner.classList.remove("d-none");
        if (bannerYearText) bannerYearText.textContent = fiscalYear;
      } else {
        banner.classList.add("d-none");
      }
    }

    populateCategoryDropdowns();
    renderSummaryAndCategories();
    renderUsageTable();
  } catch (err) {
    console.error("❌ โหลดข้อมูลเงินอุดหนุนล้มเหลว:", err);
    Swal.fire("เกิดข้อผิดพลาด", "ไม่สามารถโหลดข้อมูลได้: " + err.message, "error");
  }
}

// ============================================================================
// 🌱 สร้างรายการตั้งต้น 2 รายการตามที่กำหนด
// ============================================================================
export async function seedDefaultCategories() {
  const fiscalYear = document.getElementById("filterFiscalYear")?.value || "2570";
  const user = getCurrentUser();

  const defaults = [
    {
      order: 1,
      fiscal_year: fiscalYear,
      name: "ค่าอาหารนักเรียน งวดที่ 1",
      allocated_amount: 0,
      letter_no: "",
      letter_date: "",
      remark: "รายการตั้งต้น",
      created_at: serverTimestamp(),
      updated_at: serverTimestamp()
    },
    {
      order: 2,
      fiscal_year: fiscalYear,
      name: "ค่าใช้จ่ายในการเข้าร่วมกีฬาสัมพันธ์ พร้อมชุดกีฬา ปี กศ.2569",
      allocated_amount: 0,
      letter_no: "",
      letter_date: "",
      remark: "รายการตั้งต้น",
      created_at: serverTimestamp(),
      updated_at: serverTimestamp()
    }
  ];

  try {
    Swal.fire({ title: "กำลังสร้างรายการตั้งต้น...", allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    for (const item of defaults) {
      await addDoc(collection(db, COL_CATEGORIES), item);
    }
    await insertAuditLog("SPORT_SUBSIDY_SEED", `สร้างประเภทเงินอุดหนุนตั้งต้น ปีงบประมาณ ${fiscalYear}`, user);
    Swal.close();
    await loadSportSubsidyData();
    Swal.fire("สำเร็จ", "สร้างรายการตั้งต้นเรียบร้อย สามารถกดปุ่มแก้ไขเพื่อระบุวงเงินตามหนังสือจัดสรรได้ทันที", "success");
  } catch (err) {
    Swal.fire("ผิดพลาด", err.message, "error");
  }
}

// ============================================================================
// 📊 2. คำนวณสรุปยอด และเรนเดอร์ตารางประเภทเงินอุดหนุน
// ============================================================================
function renderSummaryAndCategories() {
  const tbody = document.getElementById("categoryTableBody");
  if (!tbody) return;

  // รวมยอดใช้จ่ายแยกตาม category_id
  const usedByCat = {};
  usagesCache.forEach((u) => {
    const cid = u.category_id;
    usedByCat[cid] = (usedByCat[cid] || 0) + Number(u.amount || 0);
  });

  let totalAllocated = 0;
  let totalUsed = 0;

  if (categoriesCache.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="text-center py-4 text-muted">ยังไม่มีข้อมูลประเภทเงินอุดหนุนในปีงบประมาณนี้</td></tr>`;
  } else {
    tbody.innerHTML = categoriesCache
      .map((cat, idx) => {
        const allocated = Number(cat.allocated_amount || 0);
        const used = Number(usedByCat[cat.id] || 0);
        const remaining = allocated - used;
        const pct = allocated > 0 ? Math.min(100, (used / allocated) * 100) : 0;

        totalAllocated += allocated;
        totalUsed += used;

        const letterInfo = cat.letter_no
          ? `<span class="fw-bold text-dark">${cat.letter_no}</span><br><small class="text-muted">ลว. ${formatThaiDate(cat.letter_date)}</small>`
          : `<span class="text-muted small">-</span>`;

        const barColor = pct >= 90 ? "bg-danger" : pct >= 70 ? "bg-warning" : "bg-success";

        return `
          <tr>
            <td class="text-center fw-bold">${idx + 1}</td>
            <td>
              <div class="fw-bold text-navy">${cat.name}</div>
              ${cat.remark ? `<small class="text-muted">${cat.remark}</small>` : ""}
            </td>
            <td class="text-center">${letterInfo}</td>
            <td class="text-end fw-bold text-primary">${formatMoney(allocated)}</td>
            <td class="text-end fw-bold text-danger">${formatMoney(used)}</td>
            <td class="text-end fw-bold ${remaining < 0 ? "text-danger" : "text-success"}">${formatMoney(remaining)}</td>
            <td>
              <div class="progress" style="height: 8px;">
                <div class="progress-bar ${barColor}" role="progressbar" style="width: ${pct.toFixed(1)}%"></div>
              </div>
              <div class="text-center small text-muted mt-1">${pct.toFixed(1)}%</div>
            </td>
            <td class="text-center">
              <button class="btn btn-outline-primary btn-sm me-1" title="แก้ไขวงเงิน" onclick="openCategoryModal('${cat.id}')">
                <i class="bi bi-pencil-square"></i>
              </button>
              <button class="btn btn-outline-danger btn-sm" title="ลบรายการ" onclick="deleteCategory('${cat.id}')">
                <i class="bi bi-trash"></i>
              </button>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  const totalRemaining = totalAllocated - totalUsed;
  const totalPct = totalAllocated > 0 ? (totalUsed / totalAllocated) * 100 : 0;

  // อัปเดตการ์ดสรุปด้านบน
  document.getElementById("cardTotalAllocated").textContent = formatMoney(totalAllocated);
  document.getElementById("cardCategoryCount").textContent = categoriesCache.length;
  document.getElementById("cardTotalUsed").textContent = formatMoney(totalUsed);
  document.getElementById("cardUsedPercent").textContent = totalPct.toFixed(2);
  document.getElementById("cardTotalRemaining").textContent = formatMoney(totalRemaining);

  // อัปเดตแถวรวมท้ายตาราง
  document.getElementById("footTotalAllocated").textContent = formatMoney(totalAllocated);
  document.getElementById("footTotalUsed").textContent = formatMoney(totalUsed);
  document.getElementById("footTotalRemaining").textContent = formatMoney(totalRemaining);
}

// ============================================================================
// 📋 3. เรนเดอร์ตารางประวัติการใช้เงินอุดหนุน
// ============================================================================
export function renderUsageTable() {
  const tbody = document.getElementById("usageTableBody");
  const filterCatId = document.getElementById("filterUsageCategory")?.value || "all";
  if (!tbody) return;

  const catMap = {};
  categoriesCache.forEach((c) => {
    catMap[c.id] = c.name;
  });

  const filtered = filterCatId === "all"
    ? usagesCache
    : usagesCache.filter((u) => u.category_id === filterCatId);

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="text-center py-4 text-muted">ยังไม่มีรายการบันทึกการใช้เงินอุดหนุน</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((u, idx) => {
      const catName = catMap[u.category_id] || u.category_name || "-";
      const poBadge = u.po_no
        ? `<div class="mt-1"><span class="badge bg-info text-dark">PO: ${u.po_no}</span></div>`
        : "";
      const docBtn = u.doc_url
        ? `<a href="${u.doc_url}" target="_blank" class="btn btn-success btn-sm me-1" title="เปิดไฟล์ Google Docs">
             <i class="bi bi-file-earmark-word"></i>
           </a>`
        : "";

      return `
        <tr>
          <td class="text-center">${idx + 1}</td>
          <td class="text-center">${formatThaiDate(u.use_date)}</td>
          <td class="text-center fw-bold text-primary">
            ${u.ref_no || u.id || "-"}
            ${poBadge}
          </td>
          <td><span class="badge bg-light text-dark border text-wrap text-start">${catName}</span></td>
          <td>${u.details || "-"}</td>
          <td class="text-end fw-bold text-danger">${formatMoney(u.amount)}</td>
          <td class="text-center text-nowrap">
            <button class="btn btn-warning btn-sm me-1 text-dark fw-bold" title="ออกเอกสารจัดซื้อจัดจ้าง/เบิกจ่าย" onclick="openPayDocumentFromSport('${u.id}', '${u.category_id}')">
              <i class="bi bi-printer"></i> ออกเอกสาร
            </button>
            ${docBtn}
            <button class="btn btn-outline-primary btn-sm me-1" title="แก้ไข" onclick="openUsageModal('${u.id}')">
              <i class="bi bi-pencil-square"></i>
            </button>
            <button class="btn btn-outline-danger btn-sm" title="ลบ" onclick="deleteUsage('${u.id}')">
              <i class="bi bi-trash"></i>
            </button>
          </td>
        </tr>
      `;
    })
    .join("");
}

function populateCategoryDropdowns() {
  const filterSel = document.getElementById("filterUsageCategory");
  const modalSel = document.getElementById("use_category_id");

  if (filterSel) {
    const current = filterSel.value;
    filterSel.innerHTML = `<option value="all">-- แสดงทุกประเภทเงินอุดหนุน --</option>`;
    categoriesCache.forEach((c) => {
      filterSel.innerHTML += `<option value="${c.id}">${c.name}</option>`;
    });
    if ([...filterSel.options].some((o) => o.value === current)) {
      filterSel.value = current;
    }
  }

  if (modalSel) {
    modalSel.innerHTML = `<option value="" disabled selected>-- เลือกประเภทเงิน --</option>`;
    categoriesCache.forEach((c) => {
      modalSel.innerHTML += `<option value="${c.id}">${c.name}</option>`;
    });
  }
}

// ============================================================================
// ➕ 4. จัดการ Modal เพิ่ม / แก้ไข ประเภทเงินอุดหนุน
// ============================================================================
export function openCategoryModal(catId = null) {
  const fiscalYear = document.getElementById("filterFiscalYear")?.value || "2570";
  document.getElementById("categoryForm").reset();
  document.getElementById("cat_id").value = "";
  document.getElementById("cat_fiscal_year").value = fiscalYear;

  const titleEl = document.getElementById("categoryModalTitle");

  if (catId) {
    const cat = categoriesCache.find((c) => c.id === catId);
    if (cat) {
      if (titleEl) titleEl.innerHTML = `<i class="bi bi-pencil-square me-2 text-warning"></i>แก้ไขประเภทเงินอุดหนุน / วงเงิน`;
      document.getElementById("cat_id").value = cat.id;
      document.getElementById("cat_name").value = cat.name || "";
      document.getElementById("cat_allocated_amount").value = cat.allocated_amount || 0;
      document.getElementById("cat_letter_no").value = cat.letter_no || "";
      document.getElementById("cat_letter_date").value = cat.letter_date || "";
      document.getElementById("cat_remark").value = cat.remark || "";
    }
  } else {
    if (titleEl) titleEl.innerHTML = `<i class="bi bi-plus-circle me-2 text-warning"></i>เพิ่มประเภทเงินอุดหนุน / วงเงินจัดสรร`;
  }

  categoryModalInstance?.show();
}

export async function saveCategoryData() {
  const id = document.getElementById("cat_id").value;
  const fiscalYear = document.getElementById("cat_fiscal_year").value;
  const name = document.getElementById("cat_name").value.trim();
  const allocatedAmount = parseFloat(document.getElementById("cat_allocated_amount").value) || 0;
  const letterNo = document.getElementById("cat_letter_no").value.trim();
  const letterDate = document.getElementById("cat_letter_date").value;
  const remark = document.getElementById("cat_remark").value.trim();
  const user = getCurrentUser();

  if (!name) return;

  try {
    Swal.fire({ title: "กำลังบันทึกข้อมูล...", allowOutsideClick: false, didOpen: () => Swal.showLoading() });

    const payload = {
      fiscal_year: fiscalYear,
      name,
      allocated_amount: allocatedAmount,
      letter_no: letterNo,
      letter_date: letterDate,
      remark,
      updated_at: serverTimestamp()
    };

    if (id) {
      await updateDoc(doc(db, COL_CATEGORIES, id), payload);
      await insertAuditLog("SPORT_SUBSIDY_EDIT_CAT", `แก้ไขวงเงินอุดหนุน "${name}" (${formatMoney(allocatedAmount)} บาท)`, user);
    } else {
      payload.order = categoriesCache.length + 1;
      payload.created_at = serverTimestamp();
      await addDoc(collection(db, COL_CATEGORIES), payload);
      await insertAuditLog("SPORT_SUBSIDY_ADD_CAT", `เพิ่มประเภทเงินอุดหนุน "${name}" (${formatMoney(allocatedAmount)} บาท)`, user);
    }

    categoryModalInstance?.hide();
    await loadSportSubsidyData();
    Swal.fire("สำเร็จ", "บันทึกประเภทเงินอุดหนุนเรียบร้อยแล้ว", "success");
  } catch (err) {
    Swal.fire("เกิดข้อผิดพลาด", err.message, "error");
  }
}

export async function deleteCategory(catId) {
  const cat = categoriesCache.find((c) => c.id === catId);
  if (!cat) return;

  const hasUsage = usagesCache.some((u) => u.category_id === catId);
  if (hasUsage) {
    Swal.fire("ไม่สามารถลบได้", "ประเภทเงินนี้มีรายการบันทึกการใช้เงินผูกอยู่ กรุณาลบรายการใช้เงินออกก่อน", "warning");
    return;
  }

  const confirmRes = await Swal.fire({
    title: "ยืนยันการลบ?",
    text: `ต้องการลบ "${cat.name}" ใช่หรือไม่?`,
    icon: "warning",
    showCancelButton: true,
    confirmButtonColor: "#d33",
    confirmButtonText: "ลบรายการ",
    cancelButtonText: "ยกเลิก"
  });

  if (!confirmRes.isConfirmed) return;

  try {
    await deleteDoc(doc(db, COL_CATEGORIES, catId));
    await insertAuditLog("SPORT_SUBSIDY_DEL_CAT", `ลบประเภทเงินอุดหนุน "${cat.name}"`, getCurrentUser());
    await loadSportSubsidyData();
    Swal.fire("ลบสำเร็จ", "ลบข้อมูลเรียบร้อยแล้ว", "success");
  } catch (err) {
    Swal.fire("ผิดพลาด", err.message, "error");
  }
}

// ============================================================================
// 💸 5. จัดการ Modal บันทึก / แก้ไข การใช้เงินอุดหนุน
// ============================================================================
export function openUsageModal(useId = null) {
  if (categoriesCache.length === 0) {
    Swal.fire("ยังไม่มีประเภทเงิน", "กรุณาเพิ่มประเภทเงินอุดหนุนและวงเงินจัดสรรก่อนบันทึกการใช้เงิน", "info");
    return;
  }

  document.getElementById("usageForm").reset();
  document.getElementById("use_id").value = "";
  document.getElementById("use_remaining_hint").textContent = "";
  document.getElementById("use_date").value = new Date().toISOString().split("T")[0];

  const titleEl = document.getElementById("usageModalTitle");

  if (useId) {
    const u = usagesCache.find((item) => item.id === useId);
    if (u) {
      if (titleEl) titleEl.innerHTML = `<i class="bi bi-pencil-square me-2 text-warning"></i>แก้ไขรายการใช้เงินอุดหนุน`;
      document.getElementById("use_id").value = u.id;
      document.getElementById("use_category_id").value = u.category_id;
      document.getElementById("use_date").value = u.use_date || "";
      document.getElementById("use_ref_no").value = u.ref_no || "";
      document.getElementById("use_amount").value = u.amount || 0;
      document.getElementById("use_details").value = u.details || "";
      updateModalRemainingHint();
    }
  } else {
    if (titleEl) titleEl.innerHTML = `<i class="bi bi-cash-coin me-2 text-warning"></i>บันทึกการใช้เงินอุดหนุน`;
  }

  usageModalInstance?.show();
}

export function updateModalRemainingHint() {
  const catId = document.getElementById("use_category_id").value;
  const editUseId = document.getElementById("use_id").value;
  const hintEl = document.getElementById("use_remaining_hint");
  if (!hintEl || !catId) return;

  const cat = categoriesCache.find((c) => c.id === catId);
  if (!cat) return;

  const usedOther = usagesCache
    .filter((u) => u.category_id === catId && u.id !== editUseId)
    .reduce((sum, u) => sum + Number(u.amount || 0), 0);

  const available = Number(cat.allocated_amount || 0) - usedOther;
  hintEl.textContent = `วงเงินคงเหลือที่เบิกได้: ${formatMoney(available)} บาท`;
}

export async function saveUsageData() {
  const id = document.getElementById("use_id").value;
  const fiscalYear = document.getElementById("filterFiscalYear")?.value || "2570";
  const categoryId = document.getElementById("use_category_id").value;
  const useDate = document.getElementById("use_date").value;
  let refNo = document.getElementById("use_ref_no").value.trim();
  const amount = parseFloat(document.getElementById("use_amount").value) || 0;
  const details = document.getElementById("use_details").value.trim();
  const user = getCurrentUser();

  const cat = categoriesCache.find((c) => c.id === categoryId);
  if (!cat) return;

  try {
    Swal.fire({
      title: "กำลังออกเลขคุมและบันทึกข้อมูล...",
      allowOutsideClick: false,
      didOpen: () => Swal.showLoading()
    });

    // หากเป็นการบันทึกรายการใหม่ ให้ออกเลขคุม กฬMMYYNNNN อัตโนมัติ
    if (!id || !refNo) {
      refNo = await getNextSportLogNo(useDate);
    }

    const payload = {
      fiscal_year: fiscalYear,
      category_id: categoryId,
      category_name: cat.name,
      use_date: useDate,
      ref_no: refNo,
      amount,
      details,
      updated_at: serverTimestamp()
    };

    if (id) {
      // แก้ไขรายการเดิม (Document ID เดิม)
      await updateDoc(doc(db, COL_USAGES, id), payload);
      await insertAuditLog(
        "SPORT_SUBSIDY_EDIT_USE",
        `แก้ไขการใช้เงินอุดหนุน [${refNo}] "${cat.name}" จำนวน ${formatMoney(amount)} บาท`,
        user
      );
    } else {
      // สร้างรายการใหม่โดยตั้งชื่อ Document ID ตาม ref_no
      payload.created_at = serverTimestamp();
      await setDoc(doc(db, COL_USAGES, refNo), payload, { merge: true });
      await insertAuditLog(
        "SPORT_SUBSIDY_ADD_USE",
        `บันทึกการใช้เงินอุดหนุน [${refNo}] "${cat.name}" จำนวน ${formatMoney(amount)} บาท`,
        user
      );
    }

    usageModalInstance?.hide();
    await loadSportSubsidyData();
    Swal.fire({
      icon: "success",
      title: "บันทึกสำเร็จ",
      html: `ออกเลขคุมรายการ: <strong class="text-primary fs-5">${refNo}</strong><br>จำนวนเงิน ${formatMoney(amount)} บาท`
    });
  } catch (err) {
    Swal.fire("เกิดข้อผิดพลาด", err.message, "error");
  }
}

export async function deleteUsage(useId) {
  const u = usagesCache.find((item) => item.id === useId);
  if (!u) return;

  const confirmRes = await Swal.fire({
    title: "ยืนยันการลบรายการใช้เงิน?",
    text: `${u.details} (${formatMoney(u.amount)} บาท)`,
    icon: "warning",
    showCancelButton: true,
    confirmButtonColor: "#d33",
    confirmButtonText: "ลบรายการ",
    cancelButtonText: "ยกเลิก"
  });

  if (!confirmRes.isConfirmed) return;

  try {
    await deleteDoc(doc(db, COL_USAGES, useId));
    await insertAuditLog("SPORT_SUBSIDY_DEL_USE", `ลบรายการใช้เงินอุดหนุน "${u.details}" (${formatMoney(u.amount)} บาท)`, getCurrentUser());
    await loadSportSubsidyData();
    Swal.fire("ลบสำเร็จ", "ลบรายการใช้เงินเรียบร้อยแล้ว", "success");
  } catch (err) {
    Swal.fire("ผิดพลาด", err.message, "error");
  }
}

// ============================================================================
// 🔢 ฟังก์ชันออกเลขคุมโครงการห้องเรียนกีฬาอัตโนมัติ (กฬ + MM + YY + NNNN)
// ============================================================================
export async function getNextSportLogNo(useDateStr) {
  const targetDate = useDateStr ? new Date(useDateStr) : new Date();
  const validDate = isNaN(targetDate.getTime()) ? new Date() : targetDate;

  // เดือน 2 หลัก (01-12) และ ปี พ.ศ. 2 หลักท้าย (เช่น 2569 -> 69)
  const monthStr = String(validDate.getMonth() + 1).padStart(2, "0");
  const thaiYearFull = validDate.getFullYear() + 543;
  const yearStr = String(thaiYearFull).slice(-2);

  // เก็บตัวนับแยกตาม ปี พ.ศ. + เดือน ใน Collection "sport_log_no"
  const counterDocId = `${yearStr}${monthStr}`;
  const counterRef = doc(db, "sport_log_no", counterDocId);

  return await runTransaction(db, async (transaction) => {
    const counterSnap = await transaction.get(counterRef);
    let nextNum = 1;

    if (counterSnap.exists()) {
      nextNum = Number(counterSnap.data().last_number || 0) + 1;
    }

    transaction.set(
      counterRef,
      {
        last_number: nextNum,
        month: monthStr,
        year_be_short: yearStr,
        year_be: thaiYearFull,
        updated_at: serverTimestamp()
      },
      { merge: true }
    );

    const paddedSeq = String(nextNum).padStart(4, "0");
    return `กฬ${monthStr}${yearStr}${paddedSeq}`;
  });
}

export function openPayDocumentFromSport(usageId, categoryId) {
  const targetPath = `pay.html?source=sport_program&usageId=${encodeURIComponent(usageId)}&catId=${encodeURIComponent(categoryId)}`;
  
  // กรณี sport-class อยู่คนละโดเมนกับ kbs-pay ให้แนบ token ไปด้วยเพื่อให้ auth-guard.js ผ่านทันที
  const userRaw = sessionStorage.getItem("kbs_user") || localStorage.getItem("kbs_user_session");
  if (userRaw && typeof PAY_SYSTEM_BASE_URL !== "undefined") {
    const token = btoa(unescape(encodeURIComponent(userRaw)));
    window.open(`${PAY_SYSTEM_BASE_URL}/${targetPath}&token=${token}`, "_blank");
  } else {
    window.open(targetPath, "_blank");
  }
}

// ผูกฟังก์ชันเข้ากับ window เพื่อให้ HTML เรียกใช้งานได้
window.loadSportSubsidyData = loadSportSubsidyData;
window.seedDefaultCategories = seedDefaultCategories;
window.renderUsageTable = renderUsageTable;
window.openCategoryModal = openCategoryModal;
window.saveCategoryData = saveCategoryData;
window.deleteCategory = deleteCategory;
window.openUsageModal = openUsageModal;
window.updateModalRemainingHint = updateModalRemainingHint;
window.saveUsageData = saveUsageData;
window.deleteUsage = deleteUsage;
window.openPayDocumentFromSport = openPayDocumentFromSport;