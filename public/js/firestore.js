// public/js/firestore.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { 
    getFirestore, 
    doc, 
    getDoc, 
    updateDoc,
    onSnapshot,
    collection, 
    query, 
    where, 
    getDocs,
    setDoc,
    serverTimestamp 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// Firebase Web Configuration
const firebaseConfig = {
    apiKey: "AIzaSyAKSRFvMlS-ZYgnGw8Ik3F34NUU9udw9tw",
    authDomain: "studio-1060072528-ff5ab.firebaseapp.com",
    projectId: "studio-1060072528-ff5ab",
    storageBucket: "studio-1060072528-ff5ab.firebasestorage.app",
    messagingSenderId: "311847661185",
    appId: "1:311847661185:web:94a67d92acc656c3b2e780"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
window.db = db;

// ============================================================================
// 🔄 AUTO FORCE RELOAD ON NEW DEPLOY (ตรวจสอบเวอร์ชันระบบ kbs-pay)
// ============================================================================
const APP_BUILD_VERSION = "02122026-v1"; // 👈 เปลี่ยนเลขนี้ให้ตรงกับ Firestore ก่อน Deploy

onSnapshot(doc(db, "system_config", "app_version"), async (docSnap) => {
  if (!docSnap.exists()) return;
  const latestVersion = String(docSnap.data().version || "").trim();
  const reloadKey = `reloaded_for_${latestVersion}`;

  if (latestVersion && latestVersion !== APP_BUILD_VERSION && !sessionStorage.getItem(reloadKey)) {
    console.warn(`🔄 พบอัปเดตระบบใหม่ (${APP_BUILD_VERSION} -> ${latestVersion}) กำลังล้างแคชและรีเฟรช...`);
    sessionStorage.setItem(reloadKey, "true");

    // ล้าง Cache Storage ของเบราว์เซอร์ (ถ้ามี)
    if ("caches" in window) {
      try {
        const cacheNames = await caches.keys();
        await Promise.all(cacheNames.map((name) => caches.delete(name)));
      } catch (e) {
        console.warn("Clear cache warning:", e);
      }
    }

    // เติม ?v=เลขเวอร์ชัน เพื่อบังคับให้ LINE Browser / Chrome โหลดไฟล์ HTML ใหม่จาก Server
    const url = new URL(window.location.href);
    url.searchParams.set("v", latestVersion);
    window.location.replace(url.toString());
  }
});
/**
 * ตรวจสอบสิทธิ์ผู้ใช้งานจาก LINE User ID ใน collection 'committees'
 */
export async function getCommitteeByLineId(lineUserId) {
    try {
        const q = query(
            collection(db, "committees"), 
            where("line_user_id", "==", lineUserId),
            where("status", "==", "done")
        );
        const querySnapshot = await getDocs(q);

        if (!querySnapshot.empty) {
            const docSnap = querySnapshot.docs[0];
            return {
                docId: docSnap.id,
                ...docSnap.data()
            };
        }
        return null;
    } catch (error) {
        console.error("❌ ค้นหา committee จาก line_user_id ล้มเหลว:", error);
        return null;
    }
}

/**
 * ดึงรายชื่อบุคลากร/กรรมการที่ยังไม่ได้ลงทะเบียน (status != 'done' และยังไม่มี line_user_id)
 */
export async function getUnregisteredCommittees() {
    try {
        const querySnapshot = await getDocs(collection(db, "committees"));
        const list = [];
        querySnapshot.forEach((docSnap) => {
            const data = docSnap.data();
            if (data.status !== "done" && !data.line_user_id) {
                list.push({
                    docId: docSnap.id,
                    name: data.name,
                    role: data.role || "staff"
                });
            }
        });
        return list;
    } catch (error) {
        console.error("❌ ดึงรายชื่อกรรมการล้มเหลว:", error);
        return [];
    }
}

/**
 * ผูกบัญชี LINE ID กับรายชื่อบุคลากร และอัปเดต status เป็น 'done'
 */
export async function registerCommitteeLineId(docId, lineUserId) {
    try {
        const committeeRef = doc(db, "committees", docId);
        await updateDoc(committeeRef, {
            line_user_id: lineUserId,
            status: "done",
            updated_at: serverTimestamp()
        });
        
        const updatedSnap = await getDoc(committeeRef);
        return {
            docId: updatedSnap.id,
            ...updatedSnap.data()
        };
    } catch (error) {
        console.error("❌ ผูกบัญชี LINE ล้มเหลว:", error);
        throw error;
    }
}

/**
 * บันทึก Audit Log ลง Firestore collection 'audit_logs'
 */
export async function insertAuditLog(actionType, detailsTxt, lineUserObj) {
    try {
        const logDocId = `LOG_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
        const logRef = doc(db, "audit_logs", logDocId);

        await setDoc(logRef, {
            timestamp: serverTimestamp(),
            action: actionType,
            details: detailsTxt,
            user_id: lineUserObj ? lineUserObj.id : "System",
            user_name: lineUserObj ? lineUserObj.name : "Unknown",
            user_picture: lineUserObj ? lineUserObj.picture : ""
        });
        console.log(`✅ Audit Log Saved: [${actionType}] ${detailsTxt}`);
    } catch (error) {
        console.error("❌ บันทึก Audit Log ล้มเหลว:", error);
    }
}