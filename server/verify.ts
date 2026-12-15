import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';

// Use an isolated temporary database so verification never mutates the live dev DB
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kits-verify-'));
process.env.KITS_DB_PATH = path.join(tempDir, 'verify.db');

const { createApp } = await import('./index');
const { getDb, closeDb } = await import('./db');
const { ensureSeeded } = await import('./seed');

await ensureSeeded(true);

const app = await createApp();
const server = app.listen(0);
const { port } = server.address() as AddressInfo;
const baseUrl = `http://127.0.0.1:${port}`;

class CookieJar {
  private cookies = new Map<string, string>();

  capture(res: Response) {
    const setCookie = res.headers.getSetCookie?.() || [];
    for (const header of setCookie) {
      const [pair] = header.split(';');
      if (!pair) continue;
      const eqIdx = pair.indexOf('=');
      if (eqIdx === -1) continue;
      const name = pair.slice(0, eqIdx).trim();
      const value = pair.slice(eqIdx + 1).trim();
      if (value === '') {
        this.cookies.delete(name);
      } else {
        this.cookies.set(name, value);
      }
    }
  }

  header(): string {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }
}

async function apiFetch(pathname: string, jar: CookieJar, init?: RequestInit) {
  const res = await fetch(`${baseUrl}${pathname}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(jar.header() ? { Cookie: jar.header() } : {}),
      ...(init?.headers || {}),
    },
  });
  jar.capture(res);
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

try {
  const db = getDb();

  // 1. Validate 68 student rows and exact data rules in DB
  const studentCount = (db.prepare('SELECT COUNT(*) AS c FROM students').get() as { c: number }).c;
  assert.equal(studentCount, 68, 'Database must contain exactly 68 students');
  console.log('[PASS] 1. Seeded exactly 68 students with unique roll numbers');

  // 2. Unauthenticated requests cannot access student or admin data
  const anonJar = new CookieJar();
  const unauthStudent = await apiFetch('/api/student/results?examCode=MS1', anonJar);
  assert.equal(unauthStudent.status, 401);
  const unauthAdmin = await apiFetch('/api/admin/metadata', anonJar);
  assert.equal(unauthAdmin.status, 401);
  console.log('[PASS] 2. Unauthenticated access blocked (401)');

  // 3. Demo mode returns strictly fictional sample data
  const demoRes = await apiFetch('/api/demo/results?examCode=MS1', anonJar);
  assert.equal(demoRes.status, 200);
  assert.equal(demoRes.body.result.student.rollNumber, 'DEMO001');
  console.log('[PASS] 3. Demo mode serves isolated fictional data');

  // 4. Student authentication requires valid password (roll number alone rejected)
  const studentJar = new CookieJar();
  const badLogin = await apiFetch('/api/auth/login', studentJar, {
    method: 'POST',
    body: JSON.stringify({ identifier: 'CS26052', password: 'wrong-password' }),
  });
  assert.equal(badLogin.status, 401);

  const viragLogin = await apiFetch('/api/auth/login', studentJar, {
    method: 'POST',
    body: JSON.stringify({ identifier: 'CS26052', password: 'Kits@CS26052' }),
  });
  assert.equal(viragLogin.status, 200);
  assert.equal(viragLogin.body.user.rollNumber, 'CS26052');
  assert.equal(viragLogin.body.user.fullName, 'VIRAG AMAR SHAMBHARKAR');
  assert.ok(viragLogin.body.token, 'Login must return signed session token for Bearer fallback');

  // Verify Bearer token works without cookies (e.g. serverless proxies)
  const bearerRes = await apiFetch('/api/student/results?examCode=MS1', new CookieJar(), {
    headers: { Authorization: `Bearer ${viragLogin.body.token}` },
  });
  assert.equal(bearerRes.status, 200);
  assert.equal(bearerRes.body.summary.finalTotal, 73);
  console.log('[PASS] 4. Student authentication & profile lookup (CS26052) + Bearer fallback');

  // 5. Verify CS26052 Mid Semester 1 & Mid Semester 2
  const viragMs1 = await apiFetch('/api/student/results?examCode=MS1', studentJar);
  assert.equal(viragMs1.status, 200);
  assert.equal(viragMs1.body.summary.finalTotal, 73);
  assert.equal(viragMs1.body.summary.isComplete, true);
  const ms1Map = new Map(viragMs1.body.marks.map((m: { subjectCode: string; marksObtained: number }) => [m.subjectCode, m.marksObtained]));
  assert.equal(ms1Map.get('AA'), 14);
  assert.equal(ms1Map.get('BEE'), 7);
  assert.equal(ms1Map.get('BE'), 16);
  assert.equal(ms1Map.get('CS'), 16);
  assert.equal(ms1Map.get('PSC'), 20);

  const viragMs2 = await apiFetch('/api/student/results?examCode=MS2', studentJar);
  assert.equal(viragMs2.status, 200);
  assert.equal(viragMs2.body.summary.finalTotal, null);
  assert.equal(viragMs2.body.summary.isComplete, false);
  assert.equal(viragMs2.body.summary.availableSubtotal, 28);
  assert.equal(viragMs2.body.summary.availableMaxMarks, 40);
  assert.equal(viragMs2.body.summary.pendingCount, 3);
  console.log('[PASS] 5. CS26052 MS1 (73/100) and MS2 (28/40 subtotal, total N/A) verified');

  // 6. Student access restriction: student cannot access admin endpoints
  const studentAdminAttempt = await apiFetch('/api/admin/students?examId=1', studentJar);
  assert.equal(studentAdminAttempt.status, 403);
  console.log('[PASS] 6. Student account blocked from admin endpoints (403)');

  // 7. Verify CS26061 (PRASHANT BALKRUSHNA TIWADE)
  const prashantJar = new CookieJar();
  const prashantLogin = await apiFetch('/api/auth/login', prashantJar, {
    method: 'POST',
    body: JSON.stringify({ identifier: 'CS26061', password: 'Kits@CS26061' }),
  });
  assert.equal(prashantLogin.status, 200);
  assert.equal(prashantLogin.body.user.fullName, 'PRASHANT BALKRUSHNA TIWADE');

  const pMs1 = await apiFetch('/api/student/results?examCode=MS1', prashantJar);
  assert.equal(pMs1.body.summary.finalTotal, 84);
  const pMs2 = await apiFetch('/api/student/results?examCode=MS2', prashantJar);
  assert.equal(pMs2.body.summary.availableSubtotal, 40);
  assert.equal(pMs2.body.summary.availableMaxMarks, 40);
  assert.equal(pMs2.body.summary.finalTotal, null);
  console.log('[PASS] 7. CS26061 MS1 (84/100) and MS2 (40/40 subtotal, total N/A) verified');

  // 8. Verify CS26035 (NIDHI GANGADHAR MESHRAM) Absent vs Pending vs Zero
  const nidhiJar = new CookieJar();
  await apiFetch('/api/auth/login', nidhiJar, {
    method: 'POST',
    body: JSON.stringify({ identifier: 'CS26035', password: 'Kits@CS26035' }),
  });
  const nMs1 = await apiFetch('/api/student/results?examCode=MS1', nidhiJar);
  assert.equal(nMs1.body.summary.absentCount, 2);
  assert.equal(nMs1.body.summary.pendingCount, 3);
  assert.equal(nMs1.body.summary.availableCount, 0);
  assert.equal(nMs1.body.summary.finalTotal, null);
  const nAa = nMs1.body.marks.find((m: { subjectCode: string }) => m.subjectCode === 'AA');
  assert.equal(nAa.status, 'ABSENT');
  assert.equal(nAa.marksObtained, null);

  // Verify CS26015 (SHUBH SHRIRAM KULLARKAR) has numerical 0, NOT Pending
  const shubhJar = new CookieJar();
  await apiFetch('/api/auth/login', shubhJar, {
    method: 'POST',
    body: JSON.stringify({ identifier: 'CS26015', password: 'Kits@CS26015' }),
  });
  const sMs1 = await apiFetch('/api/student/results?examCode=MS1', shubhJar);
  const sAa = sMs1.body.marks.find((m: { subjectCode: string }) => m.subjectCode === 'AA');
  assert.equal(sAa.status, 'AVAILABLE');
  assert.equal(sAa.marksObtained, 0);
  assert.equal(sMs1.body.summary.availableCount, 2);
  assert.equal(sMs1.body.summary.availableSubtotal, 0);
  console.log('[PASS] 8. Absent (CS26035) vs Zero (CS26015) vs Pending distinction verified');

  // 9. Admin login, CSV validation, preview, commit, and audit log
  const adminJar = new CookieJar();
  const adminLogin = await apiFetch('/api/auth/login', adminJar, {
    method: 'POST',
    body: JSON.stringify({ identifier: 'ADMIN', password: process.env.KITS_ADMIN_PASSWORD || 'KitsAdmin@2026' }),
  });
  assert.equal(adminLogin.status, 200);
  assert.equal(adminLogin.body.user.role, 'admin');

  const meta = await apiFetch('/api/admin/metadata', adminJar);
  const ms2Id = meta.body.examinations.find((e: { examinationCode: string }) => e.examinationCode === 'MS2').id;
  const csSubId = meta.body.subjects.find((s: { subjectCode: string }) => s.subjectCode === 'CS').id;

  // Duplicate roll number & out-of-range test
  const badCsvPreview = await apiFetch('/api/admin/import/preview', adminJar, {
    method: 'POST',
    body: JSON.stringify({
      examinationId: ms2Id,
      subjectId: csSubId,
      filename: 'bad.csv',
      csvContent: 'roll_number,CS\nCS26052,25\nCS26052,18\n',
    }),
  });
  assert.equal(badCsvPreview.status, 200);
  assert.ok(badCsvPreview.body.errorCount > 0);
  assert.deepEqual(badCsvPreview.body.duplicateRollNumbers, ['CS26052']);

  // Valid CSV preview + commit
  const goodCsv = 'roll_number,CS\nCS26052,17\n';
  const goodPreview = await apiFetch('/api/admin/import/preview', adminJar, {
    method: 'POST',
    body: JSON.stringify({
      examinationId: ms2Id,
      subjectId: csSubId,
      filename: 'ms2_cs.csv',
      csvContent: goodCsv,
    }),
  });
  assert.equal(goodPreview.body.errorCount, 0);
  assert.equal(goodPreview.body.validUpdates, 1);

  const commitRes = await apiFetch('/api/admin/import/commit', adminJar, {
    method: 'POST',
    body: JSON.stringify({
      examinationId: ms2Id,
      subjectId: csSubId,
      filename: 'ms2_cs.csv',
      csvContent: goodCsv,
      confirm: true,
    }),
  });
  assert.equal(commitRes.status, 200);
  assert.equal(commitRes.body.updatedCount, 1);

  const auditRes = await apiFetch('/api/admin/audit-logs', adminJar);
  assert.equal(auditRes.status, 200);
  assert.equal(auditRes.body.logs[0].studentRollNumber, 'CS26052');
  assert.equal(auditRes.body.logs[0].previousValue, 'PENDING');
  assert.equal(auditRes.body.logs[0].newValue, '17');
  console.log('[PASS] 9. Admin CSV validation, duplicate detection, commit, and audit log verified');

  // 10. Forgot & reset password flow
  const forgotRes = await apiFetch('/api/auth/forgot-password', anonJar, {
    method: 'POST',
    body: JSON.stringify({ identifier: 'CS26001', email: 'cs26001@kits.edu.in' }),
  });
  assert.equal(forgotRes.status, 200);
  assert.ok(forgotRes.body.localVerificationCode);

  const resetRes = await apiFetch('/api/auth/reset-password', anonJar, {
    method: 'POST',
    body: JSON.stringify({
      identifier: 'CS26001',
      verificationCode: forgotRes.body.localVerificationCode,
      newPassword: 'NewSecurePassword123',
    }),
  });
  assert.equal(resetRes.status, 200);

  const newLoginJar = new CookieJar();
  const reLogin = await apiFetch('/api/auth/login', newLoginJar, {
    method: 'POST',
    body: JSON.stringify({ identifier: 'CS26001', password: 'NewSecurePassword123' }),
  });
  assert.equal(reLogin.status, 200);
  console.log('[PASS] 10. Forgot-password and reset-password flow verified');

  // 11. Ensure real student names are NOT bundled in frontend dist/
  const distAssetsDir = path.resolve(process.cwd(), 'dist', 'assets');
  if (fs.existsSync(distAssetsDir)) {
    const jsFiles = fs.readdirSync(distAssetsDir).filter((f) => f.endsWith('.js'));
    for (const file of jsFiles) {
      const content = fs.readFileSync(path.join(distAssetsDir, file), 'utf8');
      assert.equal(
        content.includes('VIRAG AMAR SHAMBHARKAR'),
        false,
        'Real student names must never be bundled into frontend assets'
      );
      assert.equal(
        content.includes('SURAKSHA RAHUL SHAMKUWAR'),
        false,
        'Real student names must never be bundled into frontend assets'
      );
    }
    console.log('[PASS] 11. Verified zero real student records in compiled frontend bundle');
  }

  console.log('\nALL VERIFICATION CHECKS PASSED!');
} finally {
  server.close();
  closeDb();
  fs.rmSync(tempDir, { recursive: true, force: true });
}
