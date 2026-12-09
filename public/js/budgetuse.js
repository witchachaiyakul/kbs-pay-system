import { db } from "./firestore.js";
import { 
    collection, 
    query, 
    where, 
    getDocs, 
    doc,
    runTransaction,
    serverTimestamp 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// ============================================================================
// 📦 GLOBAL VARIABLES & CACHE
// ============================================================================
window.budgetPlansCache = [];
let currentSelectedActivity = null;

// ตัวแปรสำหรับจัดการสภาวะการแก้ไขรายการ (Edit Mode)
let currentEditingLogNo = null;
let originalEditingAmount = 0;
let disburseHistoryCache = [];
let currentEditBudgetItem = null;
let selectedEditOption = null; // 'refund' | 'adjust'
let previewBudgetResult = null;
let originalEditingRefund = 0;

// ============================================================================
// 🛠️ HELPER FUNCTIONS
// ============================================================================

function formatThaiDateShort(dateVal) {
  if (!dateVal) return '-';
  
  let d;
  if (typeof dateVal === 'object' && dateVal !== null && typeof dateVal.toDate === 'function') {
    d = dateVal.toDate();
  } else {
    d = new Date(dateVal);
  }

  if (isNaN(d.getTime())) return String(dateVal);

  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const yearBE = d.getFullYear() + 543;

  return `${day}-${month}-${yearBE}`;
}

// ============================================================================
// 1. DATA FETCHING (COMMITTEES & DIVISION PLANS)
// ============================================================================

export async function populateCommitteesDropdown() {
  const listElement = document.getElementById('committee_list');
  if (!listElement) return;

  try {
    const qSnapshot = await getDocs(collection(db, "committees"));
    listElement.innerHTML = '';

    qSnapshot.forEach((docSnap) => {
      const data = docSnap.data();
      const name = data.name || data.comm_name || data.fullname || '';
      if (name) {
        const opt = document.createElement('option');
        opt.value = name;
        listElement.appendChild(opt);
      }
    });
  } catch (err) {
    console.warn("⚠️ ไม่สามารถโหลดข้อมูลคณะกรรมการ:", err);
  }
}

window.expandedProjectNames = window.expandedProjectNames || new Set();


function isProject70(projectId, docId) {
  const idStr = String(projectId || docId || '').trim();
  return idStr.startsWith('70');
}

export async function filterByDept(deptName) {
  const deptTitle = document.getElementById('selectedDeptName');
  const tbody = document.getElementById('deptActivitiesTableBody');
  const loading = document.getElementById('deptTableLoading');
  const tableWrapper = document.getElementById('deptTableWrapper');

  if (deptTitle) deptTitle.innerText = deptName;
  if (loading) loading.classList.remove('d-none');
  if (tableWrapper) tableWrapper.classList.add('d-none');
  if (tbody) tbody.innerHTML = '';

  try {
    const plansRef = collection(db, "budget_plans");
    let q;
    if (deptName && deptName !== 'ทั้งหมด') {
      q = query(plansRef, where("division", "==", deptName));
    } else {
      q = query(plansRef);
    }

    const querySnapshot = await getDocs(q);
    const list = [];

    querySnapshot.forEach((docSnap) => {
      const data = docSnap.data();
      const projectId = String(data.project_id || docSnap.id).trim();

      if (!isProject70(projectId, docSnap.id)) return;

      const total = round2(data.total_budget ?? data.budget_set ?? data.amount ?? 0);
      const used = round2(data.used_budget ?? data.budget_used ?? 0);
      const remain = data.remaining_budget !== undefined
        ? round2(data.remaining_budget)
        : round2(total - used);

      list.push({
        id: docSnap.id,
        project_id: data.project_id || docSnap.id,
        division: data.division || data.ฝ่าย || '-',
        department: data.department || '',
        project_name: data.project_name || data.โครงการ || '-',
        activity_name: data.activity_name || data.กิจกรรม || '-',
        fund_type: data.fund_type || data.ประเภทเงิน || 'งบประมาณ',
        total_budget: total,
        used_budget: used,
        remaining_budget: remain,
        responsible_person: data.responsible_person || data.owner || data.ผู้รับผิดชอบ || '-'
      });
    });

    list.sort((a, b) => a.project_id.localeCompare(b.project_id, undefined, { numeric: true }));
    window.budgetPlansCache = list;

    if (loading) loading.classList.add('d-none');
    if (tableWrapper) tableWrapper.classList.remove('d-none');

    if (list.length > 0) {
      // จัดกลุ่มรายการตาม "ชื่อโครงการ" (project_name)
      const projectGroupsMap = new Map();

      list.forEach(item => {
        const key = `${item.division}__${item.project_name}`;
        if (!projectGroupsMap.has(key)) {
          projectGroupsMap.set(key, {
            key,
            division: item.division,
            project_name: item.project_name,
            activities: [],
            total_budget: 0,
            used_budget: 0,
            remaining_budget: 0,
            owners: new Set(),
            fundTypes: new Set()
          });
        }
        const grp = projectGroupsMap.get(key);
        grp.activities.push(item);
        grp.total_budget = round2(grp.total_budget + item.total_budget);
        grp.used_budget = round2(grp.used_budget + item.used_budget);
        grp.remaining_budget = round2(grp.remaining_budget + item.remaining_budget);
        if (item.responsible_person && item.responsible_person !== '-') {
          grp.owners.add(item.responsible_person);
        }
        if (item.fund_type && item.fund_type !== '-') {
          grp.fundTypes.add(item.fund_type);
        }
      });

      const groups = Array.from(projectGroupsMap.values());

      tbody.innerHTML = groups.map((grp, idx) => {
        const groupId = `projGroup_${idx}`;
        const isExpanded = window.expandedProjectNames.has(grp.key);
        const ownersText = grp.owners.size > 0 ? Array.from(grp.owners).join(', ') : '-';
        const fundBadges = Array.from(grp.fundTypes)
          .map(ft => `<span class="badge bg-secondary me-1">${ft}</span>`)
          .join('');

        // แถวรายการกิจกรรมย่อยด้านในโครงการ
        const activitiesRowsHtml = grp.activities.map(act => `
          <tr class="bg-white">
            <td class="text-center small text-muted fw-semibold text-nowrap">${act.project_id}</td>
            <td class="text-start">
              <div class="fw-semibold text-primary">${act.activity_name}</div>
              <small class="text-muted d-md-none">ผู้รับผิดชอบ: ${act.responsible_person}</small>
            </td>
            <td class="text-center text-nowrap"><span class="badge bg-secondary">${act.fund_type}</span></td>
            <td class="text-end fw-semibold text-dark text-nowrap">${act.total_budget.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
            <td class="text-end fw-semibold text-danger text-nowrap">${act.used_budget.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
            <td class="text-end fw-bold text-success text-nowrap">${act.remaining_budget.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
            <td class="text-center small text-nowrap">${act.responsible_person}</td>
            <td class="text-center align-middle p-1 text-nowrap">
              <div class="d-flex justify-content-center gap-1">
                <button type="button" class="btn btn-navy btn-sm px-2 py-1 fw-bold shadow-sm text-nowrap" onclick="event.stopPropagation(); openDisburseModalById('${act.project_id}')">
                  <i class="bi bi-scissors me-1"></i>ตัดจ่าย
                </button>
                <button type="button" class="btn btn-outline-warning text-dark btn-sm px-2 py-1 fw-bold shadow-sm text-nowrap" onclick="event.stopPropagation(); openEditBudgetModalById('${act.project_id}')">
                  <i class="bi bi-pencil-square me-1"></i>แก้ไขยอด
                </button>
              </div>
            </td>
          </tr>
        `).join('');

        return `
          <!-- แถวหัวข้อโครงการ (คลิกเพื่อเปิด/ปิดรายการกิจกรรม) -->
          <tr class="project-master-row ${isExpanded ? 'table-primary' : ''}"
              style="cursor: pointer; transition: background-color 0.2s;"
              onclick="toggleProjectActivities('${groupId}', '${encodeURIComponent(grp.key)}')">
            <td class="text-center fw-semibold text-navy text-nowrap">${grp.division}</td>
            <td>
              <div class="d-flex align-items-start gap-2">
                <i id="icon_${groupId}" class="bi ${isExpanded ? 'bi-chevron-down text-primary' : 'bi-chevron-right text-secondary'} mt-1 fw-bold"></i>
                <div>
                  <div class="fw-bold text-dark">${grp.project_name}</div>
                  <span class="badge bg-primary bg-opacity-10 text-primary border border-primary border-opacity-25 mt-1">
                    <i class="bi bi-list-task me-1"></i>${grp.activities.length} กิจกรรม (คลิกเพื่อดูรายละเอียด)
                  </span>
                </div>
              </div>
            </td>
            <td class="text-center text-nowrap">${fundBadges || '-'}</td>
            <td class="text-end fw-bold text-dark text-nowrap">${grp.total_budget.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
            <td class="text-end fw-bold text-danger text-nowrap">${grp.used_budget.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
            <td class="text-end fw-bold text-success fs-6 text-nowrap">${grp.remaining_budget.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
            <td class="text-center small text-wrap" style="max-width: 160px;">${ownersText}</td>
            <td class="text-center text-nowrap">
              <button type="button" class="btn btn-sm ${isExpanded ? 'btn-primary' : 'btn-outline-primary'} fw-semibold px-2 py-1">
                <i id="btnIcon_${groupId}" class="bi ${isExpanded ? 'bi-eye-slash' : 'bi-eye'} me-1"></i>
                <span id="btnText_${groupId}">${isExpanded ? 'ซ่อนกิจกรรม' : 'ดูกิจกรรม'}</span>
              </button>
            </td>
          </tr>

          <!-- แถวเลื่อนลงแสดงรายการกิจกรรมย่อย -->
          <tr id="detailRow_${groupId}" class="${isExpanded ? '' : 'd-none'}">
            <td colspan="8" class="p-0 bg-light border-bottom border-2 border-primary">
              <div id="slideBox_${groupId}" class="p-3" style="animation: fadeInDown 0.25s ease-out;">
                <div class="d-flex align-items-center justify-content-between mb-2">
                  <span class="fw-bold text-navy small">
                    <i class="bi bi-diagram-3-fill text-primary me-1"></i>รายการกิจกรรมภายใต้โครงการ: ${grp.project_name}
                  </span>
                  <span class="badge bg-secondary">ทั้งหมด ${grp.activities.length} กิจกรรม</span>
                </div>
                <div class="table-responsive rounded border shadow-sm bg-white">
                  <table class="table table-sm table-bordered table-hover align-middle mb-0">
                    <thead class="table-secondary small text-center text-nowrap">
                      <tr>
                        <th style="width: 90px;">รหัส</th>
                        <th style="min-width: 240px;">ชื่อกิจกรรม</th>
                        <th style="width: 110px;">ประเภทเงิน</th>
                        <th style="width: 110px;" class="text-end">งบตั้งไว้</th>
                        <th style="width: 110px;" class="text-end">ใช้ไปแล้ว</th>
                        <th style="width: 110px;" class="text-end">คงเหลือ</th>
                        <th style="width: 140px;">ผู้รับผิดชอบ</th>
                        <th style="width: 165px;">ดำเนินการ</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${activitiesRowsHtml}
                    </tbody>
                  </table>
                </div>
              </div>
            </td>
          </tr>
        `;
      }).join('');
    } else {
      tbody.innerHTML = `<tr><td colspan="8" class="text-center py-4 text-warning">⚠️ ไม่พบรายการโครงการ/กิจกรรมของฝ่าย "${deptName}"</td></tr>`;
    }
  } catch (err) {
    if (loading) loading.classList.add('d-none');
    if (tableWrapper) tableWrapper.classList.remove('d-none');
    tbody.innerHTML = `<tr><td colspan="8" class="text-center py-4 text-danger">❌ เกิดข้อผิดพลาดในการโหลดข้อมูล: ${err.message}</td></tr>`;
  }
}

// ฟังก์ชันเปิด-ปิดแถวรายการกิจกรรมของโครงการ
export function toggleProjectActivities(groupId, encodedKey) {
  const detailRow = document.getElementById(`detailRow_${groupId}`);
  const icon = document.getElementById(`icon_${groupId}`);
  const btnIcon = document.getElementById(`btnIcon_${groupId}`);
  const btnText = document.getElementById(`btnText_${groupId}`);
  const masterRow = detailRow?.previousElementSibling;
  const projectKey = decodeURIComponent(encodedKey || '');

  if (!detailRow) return;

  const isCurrentlyHidden = detailRow.classList.contains('d-none');

  if (isCurrentlyHidden) {
    detailRow.classList.remove('d-none');
    if (masterRow) masterRow.classList.add('table-primary');
    if (icon) icon.className = 'bi bi-chevron-down text-primary mt-1 fw-bold';
    if (btnIcon) btnIcon.className = 'bi bi-eye-slash me-1';
    if (btnText) btnText.innerText = 'ซ่อนกิจกรรม';
    if (projectKey) window.expandedProjectNames.add(projectKey);
  } else {
    detailRow.classList.add('d-none');
    if (masterRow) masterRow.classList.remove('table-primary');
    if (icon) icon.className = 'bi bi-chevron-right text-secondary mt-1 fw-bold';
    if (btnIcon) btnIcon.className = 'bi bi-eye me-1';
    if (btnText) btnText.innerText = 'ดูกิจกรรม';
    if (projectKey) window.expandedProjectNames.delete(projectKey);
  }
}

// ============================================================================
// 2. MODAL & REAL-TIME CALCULATION
// ============================================================================

export function openDisburseModalById(projectId) {
  const plans = window.budgetPlansCache || [];
  const item = plans.find(p => String(p.project_id) === String(projectId) || String(p.id) === String(projectId));
  if (!item) return;

  currentSelectedActivity = item;
  openDisburseModalCurrent();
}

export function openDisburseModalCurrent() {
  if (!currentSelectedActivity) return;

  const item = currentSelectedActivity;
  const nameElem = document.getElementById('mdActivityName');
  if (nameElem) nameElem.innerText = item.activity_name || item.project_name || '-';
  
  cancelEditMode();

  const total = Number(item.total_budget || 0);
  const used = Number(item.used_budget || 0);
  const remain = Number(item.remaining_budget || 0);

  document.getElementById('calcTotalBudget').innerText = total.toLocaleString('th-TH', {minimumFractionDigits: 2}) + ' ฿';
  document.getElementById('calcUsedBudget').innerText = used.toLocaleString('th-TH', {minimumFractionDigits: 2}) + ' ฿';
  document.getElementById('calcBeforeRemain').innerText = remain.toLocaleString('th-TH', {minimumFractionDigits: 2}) + ' ฿';
  
  calculateDisburseBalance();

  loadDisburseHistory(item.id || item.project_id);

  const modalElem = document.getElementById('disburseModal');
  if (modalElem) {
    const modal = bootstrap.Modal.getOrCreateInstance(modalElem);
    modal.show();
  }
}

async function loadDisburseHistory(projectId) {
  const tbody = document.getElementById('mdDisburseHistoryBody');
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="7" class="text-center py-3 text-muted">กำลังดึงข้อมูล...</td></tr>';

  try {
    const q = query(collection(db, "log_budget"), where("project_id", "==", String(projectId)));
    const qSnap = await getDocs(q);

    disburseHistoryCache = [];

    if (!qSnap.empty) {
      qSnap.forEach(docSnap => disburseHistoryCache.push(docSnap.data()));

      // เรียงตามเวลาจากล่าสุดไปหาเก่าสุด
      disburseHistoryCache.sort((a, b) => {
        const timeA = a.createdAt?.seconds || 0;
        const timeB = b.createdAt?.seconds || 0;
        return timeB - timeA;
      });

      const html = disburseHistoryCache.map(h => {
        const logNo = h.log_no || h.id || '-';
        const displayDate = formatThaiDateShort(h.createdAt || h.date);
        const method = h.method || h.purchase_type || '-';
        const details = h.details || h.remark || '-';
        const applicant = h.buyer || h.requested_by || h.applicant || '-';
        const amount = Number(h.budget_use || h.amount || 0);

        return `
          <tr class="align-middle">
            <td class="fw-bold text-primary text-nowrap"><i class="bi bi-file-earmark-text me-1"></i>${logNo}</td>
            <td class="small fw-semibold text-nowrap text-center">${displayDate}</td>
            <td class="text-center"><span class="badge bg-secondary">${method}</span></td>
            <td class="small">${details}</td>
            <td class="small">${applicant}</td>
            <td class="text-end fw-bold text-danger text-nowrap">${amount.toLocaleString('th-TH', {minimumFractionDigits: 2})} ฿</td>
            <td class="text-center">
              <button type="button" class="btn btn-warning btn-sm p-1 px-2 text-dark shadow-sm fw-bold" title="แก้ไขรายการนี้" onclick="editDisburseLog('${logNo}')">
                <i class="bi bi-pencil-square"></i>
              </button>
            </td>
          </tr>
        `;
      }).join('');

      tbody.innerHTML = html;
    } else {
      tbody.innerHTML = '<tr><td colspan="7" class="text-center py-3 text-muted">ยังไม่เคยมีประวัติการตัดจ่ายในกิจกรรมนี้</td></tr>';
    }
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="7" class="text-center py-3 text-danger">เกิดข้อผิดพลาด: ${err.message}</td></tr>`;
  }
}

// 🎯 ฟังก์ชันดึงรายการเดิมมาแก้ไข + Auto Scroll ลงไปที่ฟอร์มด้านล่าง
export function editDisburseLog(logNo) {
  const item = disburseHistoryCache.find(h => String(h.log_no) === String(logNo));
  if (!item) {
    alert("❌ ไม่พบข้อมูลรายการที่เลือก");
    return;
  }

  currentEditingLogNo = logNo;
  originalEditingAmount = round2(item.budget_use || item.amount || 0);
  originalEditingRefund = round2(item.refund_amount || 0);

  document.getElementById('mdSelPurchase').value = item.method || item.purchase_type || 'ซื้อ';
  document.getElementById('mdInpAmount').value = originalEditingAmount;
  document.getElementById('mdSelCommittee').value = item.buyer || item.requested_by || item.applicant || '';
  document.getElementById('mdInpRemark').value = item.details || item.remark || '';

  // แสดงกล่องคืนเงินในโหมดแก้ไขรายการเดิม
  const refundBox = document.getElementById('editLogRefundBox');
  const chkRefund = document.getElementById('chkLogRefund');
  const refundInp = document.getElementById('mdInpRefundAmount');
  const wrapper = document.getElementById('logRefundInputWrapper');
  const amtInp = document.getElementById('mdInpAmount');

  refundBox?.classList.remove('d-none');
  if (originalEditingRefund > 0 || item.payment_check_status === 'refund') {
    if (chkRefund) chkRefund.checked = true;
    wrapper?.classList.remove('d-none');
    if (refundInp) refundInp.value = originalEditingRefund;
    if (amtInp) amtInp.readOnly = true;
  } else {
    if (chkRefund) chkRefund.checked = false;
    wrapper?.classList.add('d-none');
    if (refundInp) refundInp.value = '';
    if (amtInp) amtInp.readOnly = false;
  }

  const editNotice = document.getElementById('editModeNotice');
  const editLabel = document.getElementById('editingLogNoLabel');
  const modeTitle = document.getElementById('formModeTitle');
  const btnSubmit = document.getElementById('btnSubmitDisburseDoc');

  if (editNotice) editNotice.classList.remove('d-none');
  if (editLabel) editLabel.innerText = logNo;
  if (modeTitle) {
    modeTitle.innerText = "โหมด: แก้ไขรายการเดิม (" + logNo + ")";
    modeTitle.className = "badge bg-warning text-dark";
  }
  if (btnSubmit) {
    btnSubmit.className = "btn btn-warning px-5 fw-bold shadow text-dark";
    btnSubmit.innerHTML = `<i class="bi bi-save-fill me-1"></i> บันทึกการแก้ไขเอกสาร`;
  }

  calculateDisburseBalance();

  setTimeout(() => {
    const formTarget = document.getElementById('disburseFormSection');
    if (formTarget) formTarget.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 100);
}

export function cancelEditMode() {
  currentEditingLogNo = null;
  originalEditingAmount = 0;
  originalEditingRefund = 0;

  const form = document.getElementById('disburseForm');
  if (form) form.reset();

  document.getElementById('editLogRefundBox')?.classList.add('d-none');
  document.getElementById('logRefundInputWrapper')?.classList.add('d-none');
  const chkRefund = document.getElementById('chkLogRefund');
  if (chkRefund) chkRefund.checked = false;
  const amtInp = document.getElementById('mdInpAmount');
  if (amtInp) amtInp.readOnly = false;

  const editNotice = document.getElementById('editModeNotice');
  const modeTitle = document.getElementById('formModeTitle');
  const btnSubmit = document.getElementById('btnSubmitDisburseDoc');

  if (editNotice) editNotice.classList.add('d-none');
  if (modeTitle) {
    modeTitle.innerText = "โหมด: สร้างรายการใหม่";
    modeTitle.className = "badge bg-success";
  }
  if (btnSubmit) {
    btnSubmit.className = "btn btn-navy px-5 fw-bold shadow";
    btnSubmit.innerHTML = `<i class="bi bi-file-earmark-check-fill me-1"></i> ยืนยันและสร้างเอกสาร`;
  }

  calculateDisburseBalance();
}

export function calculateDisburseBalance() {
  if (!currentSelectedActivity) return;

  const remain = round2(currentSelectedActivity.remaining_budget);
  const reqAmount = round2(document.getElementById('mdInpAmount')?.value || 0);
  const isRefundChecked = Boolean(currentEditingLogNo && document.getElementById('chkLogRefund')?.checked);
  const refundAmt = isRefundChecked ? round2(document.getElementById('mdInpRefundAmount')?.value || 0) : 0;

  // ยอดใช้จ่ายสุทธิของรายการนี้ (หลังหักเงินคืน)
  const netNewSpend = round2(reqAmount - refundAmt);
  const netOldSpend = round2(originalEditingAmount - originalEditingRefund);

  const effectiveAmount = currentEditingLogNo ? round2(netNewSpend - netOldSpend) : reqAmount;
  const afterRemain = round2(remain - effectiveAmount);

  // อัปเดตตัวเลขสรุปในกล่องคืนเงิน
  if (currentEditingLogNo) {
    const lblOrig = document.getElementById('lblLogOriginalAmt');
    const lblNet = document.getElementById('lblLogNetPaid');
    const lblRef = document.getElementById('lblLogRefundShow');
    if (lblOrig) lblOrig.innerText = reqAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 }) + ' ฿';
    if (lblNet) lblNet.innerText = Math.max(0, netNewSpend).toLocaleString('th-TH', { minimumFractionDigits: 2 }) + ' ฿';
    if (lblRef) lblRef.innerText = refundAmt.toLocaleString('th-TH', { minimumFractionDigits: 2 }) + ' ฿';
  }

  const reqElem = document.getElementById('calcReqAmount');
  const afterElem = document.getElementById('calcAfterRemain');
  const alertBox = document.getElementById('alertOverBudget');
  const btnSubmit = document.getElementById('btnSubmitDisburseDoc');

  if (reqElem) reqElem.innerText = Math.max(0, netNewSpend).toLocaleString('th-TH', { minimumFractionDigits: 2 }) + ' ฿';
  if (afterElem) afterElem.innerText = afterRemain.toLocaleString('th-TH', { minimumFractionDigits: 2 }) + ' ฿';

  // ตรวจสอบเงื่อนไขยอดเกิน หรือคืนเงินเกินยอดตัดจ่าย
  if (afterRemain < 0 || refundAmt < 0 || refundAmt > reqAmount) {
    if (document.getElementById('overAmount')) {
      const overVal = refundAmt > reqAmount ? round2(refundAmt - reqAmount) : Math.abs(afterRemain);
      document.getElementById('overAmount').innerText = overVal.toLocaleString('th-TH', { minimumFractionDigits: 2 });
    }
    alertBox?.classList.remove('d-none');
    if (afterElem) afterElem.className = 'text-danger fs-5 fw-bold';
    if (btnSubmit) btnSubmit.disabled = true;
  } else {
    alertBox?.classList.add('d-none');
    if (afterElem) afterElem.className = 'text-success fs-5 fw-bold';
    if (btnSubmit) btnSubmit.disabled = false;
  }
}

// ============================================================================
// 3. TRANSACTION & DISBURSEMENT SUBMISSION (NEW & EDIT)
// ============================================================================

export async function submitDisbursePlanDoc() {
  if (!currentSelectedActivity) {
    alert('❌ กรุณาเลือกกิจกรรมที่ต้องการตัดจ่ายก่อน');
    return;
  }

  const form = document.getElementById('disburseForm');
  if (form && !form.checkValidity()) {
    form.reportValidity();
    return;
  }

  const purchaseType = document.getElementById('mdSelPurchase').value;
  const amount = round2(document.getElementById('mdInpAmount').value);
  const applicant = document.getElementById('mdSelCommittee').value.trim();
  const remark = document.getElementById('mdInpRemark').value.trim();
  const isRefundMode = Boolean(currentEditingLogNo && document.getElementById('chkLogRefund')?.checked);
  const refundAmt = isRefundMode ? round2(document.getElementById('mdInpRefundAmount')?.value || 0) : 0;

  if (!amount || amount <= 0) {
    alert('❌ กรุณากรอกจำนวนเงินขอตัดจ่ายให้ถูกต้อง');
    return;
  }

  if (isRefundMode && (refundAmt <= 0 || refundAmt > amount)) {
    alert('❌ กรุณาระบุยอดเงินที่ส่งคืนให้ถูกต้อง (ต้องมากกว่า 0 และไม่เกินยอดตัดจ่าย)');
    return;
  }

  const btnSubmit = document.getElementById('btnSubmitDisburseDoc');
  if (btnSubmit) {
    btnSubmit.disabled = true;
    btnSubmit.innerHTML = `
      <span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
      <i class="bi bi-hourglass-split spin-hourglass me-1"></i> กำลังบันทึกข้อมูล...
    `;
  }

  try {
    const projectId = currentSelectedActivity.id || currentSelectedActivity.project_id;
    const planRef = doc(db, "budget_plans", projectId);

    const now = new Date();
    const monthStr = String(now.getMonth() + 1).padStart(2, '0');
    const yearStr = String(now.getFullYear() + 543).slice(-2);
    const fiscalYearBE = String((now.getMonth() + 1) >= 10 ? now.getFullYear() + 544 : now.getFullYear() + 543);
    const logNoDocId = `${yearStr}${monthStr}`;
    const logNoRef = doc(db, "log_no", logNoDocId);

    let logNo = currentEditingLogNo;
    let balanceBefore = 0;
    let balanceAfter = 0;
    let oldTotal = 0;
    let newUsedBudget = 0;
    let newRemainBudget = 0;
    let savedNetSpend = amount;

    await runTransaction(db, async (transaction) => {
      const planSnap = await transaction.get(planRef);
      if (!planSnap.exists()) {
        throw new Error("ไม่พบข้อมูลโครงการในระบบ");
      }

      const currentPlanData = planSnap.data();
      oldTotal = round2(currentPlanData.total_budget ?? currentPlanData.budget_set ?? 0);
      const oldUsed = round2(currentPlanData.used_budget ?? currentPlanData.budget_used ?? 0);
      const currentRemain = round2(oldTotal - oldUsed);

      if (currentEditingLogNo) {
        // === กรณีแก้ไขรายการเดิม / บันทึกคืนเงินเข้า Firestore (ไม่ออกเลข นผ.2 ใหม่) ===
        const logBudgetRef = doc(db, "log_budget", currentEditingLogNo);
        const logSnap = await transaction.get(logBudgetRef);
        if (!logSnap.exists()) {
          throw new Error("ไม่พบเอกสารการตัดจ่ายที่ต้องการแก้ไข");
        }

        const logData = logSnap.data();
        const prevRefund = round2(logData.refund_amount || 0);
        const oldNetSpend = round2(originalEditingAmount - prevRefund);
        const newNetSpend = round2(amount - refundAmt);
        const diffAmount = round2(newNetSpend - oldNetSpend);

        if (currentRemain < diffAmount) {
          throw new Error(`ยอดเงินคงเหลือไม่เพียงพอสำหรับการเพิ่มยอดตัดจ่าย (คงเหลือปัจจุบัน: ${currentRemain.toLocaleString()} บาท)`);
        }

        balanceBefore = round2(logData.balance_before ?? (currentRemain + oldNetSpend));
        balanceAfter = round2(balanceBefore - newNetSpend);
        newUsedBudget = round2(oldUsed + diffAmount);
        newRemainBudget = round2(oldTotal - newUsedBudget);
        savedNetSpend = newNetSpend;

        transaction.update(logBudgetRef, {
          fund_type: currentSelectedActivity.fund_type || currentPlanData.fund_type || logData.fund_type || 'งบประมาณ',
          method: purchaseType,
          buyer: applicant,
          details: remark,
          objective: remark,
          budget_use: amount,
          actual_paid_amount: newNetSpend,
          refund_amount: refundAmt,
          payment_check_status: refundAmt > 0 ? 'refund' : 'ok',
          balance_after: balanceAfter,
          updatedAt: serverTimestamp(),
          updated_at: new Date().toISOString()
        });

      } else {
        // === กรณีสร้างรายการใหม่ (NEW LOG) ===
        if (currentRemain < amount) {
          throw new Error(`ยอดเงินคงเหลือไม่เพียงพอ (คงเหลือปัจจุบัน: ${currentRemain.toLocaleString()} บาท)`);
        }

        const logDocSnap = await transaction.get(logNoRef);
        let nextNum = 1;
        if (logDocSnap.exists()) {
          nextNum = Number(logDocSnap.data().last_number || 0) + 1;
        }
        const paddedSeq = String(nextNum).padStart(4, '0');
        logNo = `นผ2${monthStr}${yearStr}${paddedSeq}`;

        balanceBefore = currentRemain;
        balanceAfter = round2(balanceBefore - amount);
        newUsedBudget = round2(oldUsed + amount);
        newRemainBudget = balanceAfter;
        savedNetSpend = amount;

        transaction.set(logNoRef, {
          last_number: nextNum,
          month: monthStr,
          year: yearStr,
          updated_at: serverTimestamp()
        }, { merge: true });

        const logBudgetRef = doc(db, "log_budget", logNo);
        transaction.set(logBudgetRef, {
          log_no: logNo,
          LOG_NO: logNo,
          project_id: projectId,
          activities: currentSelectedActivity.activity_name || '-',
          project_name: currentSelectedActivity.project_name || '-',
          division: currentSelectedActivity.division || '-',
          fund_type: currentSelectedActivity.fund_type || currentPlanData.fund_type || currentPlanData.ประเภทเงิน || 'งบประมาณ',
          method: purchaseType,
          buyer: applicant,
          details: remark,
          objective: remark,
          fiscal_year: fiscalYearBE,
          balance_before: balanceBefore,
          budget_use: amount,
          actual_paid_amount: amount,
          refund_amount: 0,
          payment_check_status: "ok",
          reg_status: "รอตรวจจ่าย",
          balance_after: balanceAfter,
          status: "active",
          createdAt: serverTimestamp()
        });
      }

      transaction.update(planRef, {
        used_budget: newUsedBudget,
        remaining_budget: newRemainBudget,
        updatedAt: serverTimestamp()
      });
    });

    if (currentSelectedActivity) {
      currentSelectedActivity.used_budget = newUsedBudget;
      currentSelectedActivity.remaining_budget = newRemainBudget;
    }

let pdfUrl = null;

    // หากไม่ใช่โหมดคืนเงิน จึงสั่งสร้าง/อัปเดตเอกสาร PDF ผ่าน GAS
    if (!isRefundMode) {
      const thaiMonths = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
      const formattedDate = `${now.getDate()} ${thaiMonths[now.getMonth()]} พ.ศ. ${now.getFullYear() + 543}`;

      const pdfPayload = {
        action: "generatePDFFromSheet",
        log_no: logNo,
        project_name: currentSelectedActivity.project_name || '-',
        activity_name: currentSelectedActivity.activity_name || '-',
        activities: currentSelectedActivity.activity_name || '-',
        division: currentSelectedActivity.division || '-',
        fund_type: currentSelectedActivity.fund_type || 'รายได้สถานศึกษา',
        responsible_person: currentSelectedActivity.responsible_person || applicant,
        method: purchaseType,
        purchase_type: purchaseType,
        buyer: applicant,
        requested_by: applicant,
        applicant: applicant,
        details: remark,
        remark: remark,
        balance_before: balanceBefore,
        budget_use: savedNetSpend,
        amount: savedNetSpend,
        balance_after: balanceAfter,
        total_budget: oldTotal,
        formatted_date: formattedDate,
        date: formattedDate
      };

      // ⚠️ ตรวจสอบให้ตรงกับ URL ล่าสุดใน Manage deployments ของ GAS
      const APPS_SCRIPT_WEB_APP_URL = "https://script.google.com/macros/s/AKfycbwX653dlaUHJmpcq6y-UOYJlDkN7u7UZhGeqRV-egjEtMEDUk1O-EWm6Db7ZbD66HkAxQ/exec";

      if (APPS_SCRIPT_WEB_APP_URL && !APPS_SCRIPT_WEB_APP_URL.includes("YOUR_SCRIPT_ID")) {
        try {
          const response = await fetch(APPS_SCRIPT_WEB_APP_URL, {
            method: "POST",
            redirect: "follow",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(pdfPayload)
          });

          const rawText = await response.text();
          console.log("📥 Raw Response จาก GAS:", rawText);

          const resJson = JSON.parse(rawText);
          if (resJson && (resJson.pdfUrl || resJson.pdf_url || resJson.doc_url)) {
            pdfUrl = resJson.pdfUrl || resJson.pdf_url || resJson.doc_url;
          } else {
            console.warn("⚠️ GAS ตอบกลับแต่ไม่พบ URL:", resJson);
          }
        } catch (errPdf) {
          console.error("❌ Fetch to GAS failed:", errPdf);
        }
      }
    }

    // 🎯 จัดการปุ่มเปิด PDF (รองรับทั้งแท็ก <a> และ <button>)
    const btnPdf = document.getElementById('btnOpenPdf');
    if (btnPdf) {
      if (isRefundMode) {
        btnPdf.classList.add('d-none');
      } else {
        btnPdf.classList.remove('d-none');
        if (pdfUrl) {
          btnPdf.href = pdfUrl;
          btnPdf.target = "_blank";
          btnPdf.disabled = false;
          btnPdf.removeAttribute('disabled');
          btnPdf.classList.remove('disabled');
          btnPdf.style.pointerEvents = 'auto';
          btnPdf.style.opacity = '1';
          btnPdf.onclick = (e) => {
            if (btnPdf.tagName === 'BUTTON') {
              e.preventDefault();
              window.open(pdfUrl, '_blank');
            }
          };
        } else {
          btnPdf.href = '#';
          btnPdf.disabled = true;
          btnPdf.classList.add('disabled');
          btnPdf.style.pointerEvents = 'none';
          btnPdf.style.opacity = '0.5';
          btnPdf.onclick = null;
        }
      }
    }

    // ล้าง Focus ก่อนปิด Modal เพื่อแก้คำเตือน Blocked aria-hidden
    if (document.activeElement) {
      document.activeElement.blur();
    }

    const modalEl = document.getElementById('disburseModal');
    const modal = bootstrap.Modal.getInstance(modalEl);
    if (modal) modal.hide();

    const isEditMode = Boolean(currentEditingLogNo);
    cancelEditMode();

    document.getElementById('successModalTitle').innerText = isRefundMode
      ? "บันทึกคืนเงินเข้าโครงการสำเร็จ!"
      : (isEditMode ? "แก้ไขรายการสำเร็จ!" : "ตัดแผนสำเร็จ!");
    document.getElementById('successLogNo').innerText = logNo;

    const successModal = new bootstrap.Modal(document.getElementById('disburseSuccessModal'));
    successModal.show();

    const currentDept = document.getElementById('selectedDeptName').innerText || 'ทั้งหมด';
    filterByDept(currentDept);

  } catch (err) {
    alert('❌ เกิดข้อผิดพลาดในการบันทึก: ' + err.message);
  } finally {
    if (btnSubmit) {
      btnSubmit.disabled = false;
      btnSubmit.innerHTML = currentEditingLogNo
        ? `<i class="bi bi-save-fill me-1"></i> บันทึกการแก้ไขเอกสาร`
        : `<i class="bi bi-file-earmark-check-fill me-1"></i> ยืนยันและสร้างเอกสาร`;
    }
  }
}

export function resetFormToMain() {
  window.location.href = "index.html";
}

export function resetAndReopenDisburse() {
  const successModal = bootstrap.Modal.getInstance(document.getElementById('disburseSuccessModal'));
  if (successModal) successModal.hide();

  if (currentSelectedActivity) {
    const projId = currentSelectedActivity.project_id || currentSelectedActivity.id;
    openDisburseModalById(projId);
  }
}

export function openEditBudgetModalById(projectId) {
  const plans = window.budgetPlansCache || [];
  const item = plans.find(p => String(p.project_id) === String(projectId) || String(p.id) === String(projectId));
  if (!item) return;

  currentEditBudgetItem = item;
  selectedEditOption = 'adjust';
  previewBudgetResult = null;

  const total = round2(item.total_budget);
  const used = round2(item.used_budget);
  const remain = item.remaining_budget !== undefined ? round2(item.remaining_budget) : round2(total - used);
  const fmt = (n) => n.toLocaleString('th-TH', { minimumFractionDigits: 2 }) + ' ฿';

  document.getElementById('editMdActivityName').innerText = `${item.activity_name} (${item.project_id})`;
  document.getElementById('editCurTotal').innerText = fmt(total);
  document.getElementById('editCurUsed').innerText = fmt(used);
  document.getElementById('editCurRemain').innerText = fmt(remain);

  document.getElementById('alertEditBudgetError').classList.add('d-none');
  document.getElementById('inpNewTotalBudget').value = total;
  document.getElementById('inpEditBudgetRemark').value = '';

  // ตั้งค่า Dropdown กลุ่มสาระ (department) ตามข้อมูลเดิมใน Firestore (ถ้ามี)
  const deptSelect = document.getElementById('inpEditBudgetDepartment');
  if (deptSelect) {
    deptSelect.value = item.department || '';
  }

  calculateEditBudgetPreview();
  bootstrap.Modal.getOrCreateInstance(document.getElementById('editBudgetModal')).show();
}

export function selectBudgetEditOption(option) {
  const chkRefund = document.getElementById('chkRefundMode');
  const chkAdjust = document.getElementById('chkAdjustLimitMode');
  const boxRefund = document.getElementById('boxRefundInput');
  const boxAdjust = document.getElementById('boxAdjustLimitInput');
  const boxPreview = document.getElementById('boxEditPreviewTable');

  if (option === 'refund' && chkRefund.checked) {
    chkAdjust.checked = false;
    selectedEditOption = 'refund';
    boxRefund.classList.remove('d-none');
    boxAdjust.classList.add('d-none');
    boxPreview.classList.remove('d-none');
    document.getElementById('inpRefundAmount').value = '';
    document.getElementById('inpRefundAmount').focus();
  } else if (option === 'adjust' && chkAdjust.checked) {
    chkRefund.checked = false;
    selectedEditOption = 'adjust';
    boxAdjust.classList.remove('d-none');
    boxRefund.classList.add('d-none');
    boxPreview.classList.remove('d-none');
    document.getElementById('inpNewTotalBudget').value = Number(currentEditBudgetItem?.total_budget || 0);
    document.getElementById('inpNewTotalBudget').focus();
  } else {
    selectedEditOption = null;
    boxRefund.classList.add('d-none');
    boxAdjust.classList.add('d-none');
    boxPreview.classList.add('d-none');
    document.getElementById('alertEditBudgetError').classList.add('d-none');
    document.getElementById('btnSaveEditBudget').disabled = true;
    return;
  }

  calculateEditBudgetPreview();
}

// คำนวณยอดทั้ง 3 ฟิลด์ให้สัมพันธ์กันแบบ Real-time
export function calculateEditBudgetPreview() {
  if (!currentEditBudgetItem) return;

  const oldTotal = round2(currentEditBudgetItem.total_budget);
  const oldUsed = round2(currentEditBudgetItem.used_budget);
  const oldRemain = round2(oldTotal - oldUsed);

  const rawInput = document.getElementById('inpNewTotalBudget').value;
  const inputTotal = round2(rawInput);

  let newTotal = oldTotal;
  let newUsed = oldUsed;
  let newRemain = oldRemain;
  let isValid = true;
  let errText = '';

  if (rawInput === '' || isNaN(Number(rawInput)) || inputTotal < 0) {
    isValid = false;
    errText = 'กรุณาระบุวงเงินตั้งไว้ใหม่ให้ถูกต้อง';
  } else if (inputTotal < oldUsed) {
    isValid = false;
    errText = `วงเงินใหม่ (${inputTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿) ต้องไม่น้อยกว่ายอดที่ใช้ไปแล้ว (${oldUsed.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿)`;
  } else {
    newTotal = inputTotal;
    newUsed = oldUsed;
    newRemain = round2(newTotal - newUsed);
  }

  const fmt = (n) => round2(n).toLocaleString('th-TH', { minimumFractionDigits: 2 });
  document.getElementById('prevOldTotal').innerText = fmt(oldTotal);
  document.getElementById('prevOldUsed').innerText = fmt(oldUsed);
  document.getElementById('prevOldRemain').innerText = fmt(oldRemain);

  document.getElementById('prevNewTotal').innerText = fmt(newTotal);
  document.getElementById('prevNewUsed').innerText = fmt(newUsed);
  document.getElementById('prevNewRemain').innerText = fmt(newRemain);

  const alertEl = document.getElementById('alertEditBudgetError');
  const btnSave = document.getElementById('btnSaveEditBudget');

  if (!isValid) {
    document.getElementById('editBudgetErrorMsg').innerText = errText;
    alertEl.classList.remove('d-none');
    btnSave.disabled = true;
    previewBudgetResult = null;
  } else {
    alertEl.classList.add('d-none');
    btnSave.disabled = false;
    previewBudgetResult = { oldTotal, oldUsed, oldRemain, newTotal, newUsed, newRemain };
  }
}

// บันทึกข้อมูลลง budget_plans (total_budget, used_budget, remaining_budget)
export async function submitEditBudgetPlan() {
  if (!currentEditBudgetItem || !previewBudgetResult) return;

  const btnSave = document.getElementById('btnSaveEditBudget');
  const departmentVal = document.getElementById('inpEditBudgetDepartment')?.value?.trim() || '';
  const remarkVal = document.getElementById('inpEditBudgetRemark')?.value?.trim() || '';

  btnSave.disabled = true;
  btnSave.innerHTML = `
    <span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
    <i class="bi bi-hourglass-split spin-hourglass me-1"></i> กำลังบันทึกข้อมูล...
  `;

  try {
    const docId = currentEditBudgetItem.id || currentEditBudgetItem.project_id;
    const planRef = doc(db, "budget_plans", docId);

    await runTransaction(db, async (transaction) => {
      const snap = await transaction.get(planRef);
      if (!snap.exists()) throw new Error("ไม่พบเอกสารโครงการในฐานข้อมูล");

      const data = snap.data();
      const dbUsed = round2(data.used_budget ?? data.budget_used ?? 0);
      const finalTotal = round2(previewBudgetResult.newTotal);

      if (finalTotal < dbUsed) {
        throw new Error(`วงเงินใหม่ (${finalTotal.toLocaleString()} ฿) น้อยกว่ายอดใช้จ่ายจริงล่าสุดในระบบ (${dbUsed.toLocaleString()} ฿)`);
      }

      const updatePayload = {
        total_budget: finalTotal,
        used_budget: dbUsed,
        remaining_budget: round2(finalTotal - dbUsed),
        department: departmentVal,
        updatedAt: serverTimestamp()
      };

      if (remarkVal) {
        updatePayload.remark = remarkVal;
      }

      transaction.update(planRef, updatePayload);
    });

    bootstrap.Modal.getInstance(document.getElementById('editBudgetModal'))?.hide();
    alert('✅ บันทึกข้อมูลและปรับวงเงินโครงการเรียบร้อยแล้ว');

    const currentDept = document.getElementById('selectedDeptName')?.innerText;
    if (currentDept && currentDept !== 'เลือกฝ่ายด้านบน') {
      await filterByDept(currentDept);
    }
  } catch (err) {
    alert('❌ เกิดข้อผิดพลาดในการบันทึก: ' + err.message);
  } finally {
    btnSave.disabled = false;
    btnSave.innerHTML = '<i class="bi bi-check-circle-fill me-1"></i> ยืนยันปรับวงเงิน';
  }
}

function round2(num) {
  return Math.round((Number(num || 0) + Number.EPSILON) * 100) / 100;
}

export function toggleLogRefundInput() {
  const chk = document.getElementById('chkLogRefund');
  const wrapper = document.getElementById('logRefundInputWrapper');
  const amtInp = document.getElementById('mdInpAmount');
  const refundInp = document.getElementById('mdInpRefundAmount');

  if (chk?.checked) {
    wrapper?.classList.remove('d-none');
    if (amtInp) amtInp.readOnly = true; // ล็อกยอดตัดจ่ายเดิมไว้ขณะกรอกยอดคืนเงิน
    if (refundInp && !refundInp.value) refundInp.focus();
  } else {
    wrapper?.classList.add('d-none');
    if (amtInp) amtInp.readOnly = false;
    if (refundInp) refundInp.value = '';
  }
  calculateDisburseBalance();
}
// ============================================================================
// 🚀 DOM READY & INITIALIZATION
// ============================================================================

document.addEventListener("DOMContentLoaded", () => {
  populateCommitteesDropdown();
});

// ============================================================================
// 🌐 GLOBAL EXPORTS
// ============================================================================
window.filterByDept = filterByDept;
window.openDisburseModalById = openDisburseModalById;
window.calculateDisburseBalance = calculateDisburseBalance;
window.submitDisbursePlanDoc = submitDisbursePlanDoc;
window.editDisburseLog = editDisburseLog;
window.cancelEditMode = cancelEditMode;
window.resetFormToMain = resetFormToMain;
window.resetAndReopenDisburse = resetAndReopenDisburse;
window.openEditBudgetModalById = openEditBudgetModalById;
window.selectBudgetEditOption = selectBudgetEditOption;
window.calculateEditBudgetPreview = calculateEditBudgetPreview;
window.submitEditBudgetPlan = submitEditBudgetPlan;
window.toggleProjectActivities = toggleProjectActivities;
window.toggleLogRefundInput = toggleLogRefundInput;
