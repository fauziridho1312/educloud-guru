import { doc, setDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type { GtkProfile, WorkspaceState } from '../types/edu';

function sanitizeId(raw: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return clean || 'item_1';
}

function clampStr(val: unknown, maxLen: number): string {
  return String(val ?? '').slice(0, maxLen);
}

export async function syncProfileToFirestore(uid: string, profile: GtkProfile): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return;
  }
  const safeUid = sanitizeId(uid);
  const path = `users/${safeUid}/profile/main`;
  try {
    await setDoc(doc(db, 'users', safeUid, 'profile', 'main'), {
      uid: safeUid,
      email: clampStr(profile.email, 200),
      fullName: clampStr(profile.fullName || 'Guru Indonesia', 200),
      nipNuptk: clampStr(profile.nipNuptk, 64),
      schoolName: clampStr(profile.schoolName, 200),
      faseKelas: clampStr(profile.faseKelas, 100),
      subject: clampStr(profile.subject, 100),
      spreadsheetId: clampStr(profile.spreadsheetId || '', 200),
      spreadsheetUrl: clampStr(profile.spreadsheetUrl || '', 500),
      updatedAt: new Date().toISOString().slice(0, 64),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export type FirestoreEntityType =
  | 'class'
  | 'student'
  | 'journal'
  | 'attendance'
  | 'gtkAttendance'
  | 'document'
  | 'quiz'
  | 'grade'
  | 'gradebookConfig'
  | 'schedule'
  | 'anecdotalNote'
  | 'scoreHistory'
  | 'interactiveQuiz'
  | 'learningMaterial';

export async function syncRecordToFirestore(
  uid: string,
  entityType: FirestoreEntityType,
  recordKey: string | number,
  title: string,
  payload: Record<string, unknown>
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return;
  }
  const safeUid = sanitizeId(uid);
  const recordId = sanitizeId(`${entityType}_${recordKey}`);
  const path = `users/${safeUid}/records/${recordId}`;
  try {
    await setDoc(doc(db, 'users', safeUid, 'records', recordId), {
      ownerUid: safeUid,
      entityType,
      recordId,
      title: clampStr(title, 300),
      payload,
      updatedAt: new Date().toISOString().slice(0, 64),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncPublicSharedToFirestore(
  uid: string,
  shareCode: string,
  kind: 'quiz' | 'material',
  title: string,
  payload: Record<string, unknown>
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return;
  }
  const safeCode = sanitizeId(shareCode);
  const path = `publicShared/${safeCode}`;
  try {
    await setDoc(doc(db, 'publicShared', safeCode), {
      ownerUid: sanitizeId(uid),
      shareCode: safeCode,
      kind,
      title: clampStr(title, 300),
      payload,
      updatedAt: new Date().toISOString().slice(0, 64),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncFullWorkspaceToFirestore(
  uid: string,
  workspace: WorkspaceState
): Promise<{ syncedCount: number }> {
  await syncProfileToFirestore(uid, workspace.profile);
  let syncedCount = 1;

  const jobs: Array<Promise<void>> = [];

  workspace.classes.forEach((cls) => {
    jobs.push(syncRecordToFirestore(uid, 'class', cls.id, cls.name, { ...cls }));
  });
  workspace.students.forEach((st) => {
    jobs.push(syncRecordToFirestore(uid, 'student', st.id, st.fullName, { ...st }));
  });
  workspace.journals.forEach((j) => {
    jobs.push(
      syncRecordToFirestore(uid, 'journal', j.id, j.topic, {
        ...j,
        photoUrl: clampStr(j.photoUrl, 1000).startsWith('data:') ? '[embedded-media]' : j.photoUrl,
      })
    );
  });
  workspace.attendance.forEach((a, idx) => {
    jobs.push(syncRecordToFirestore(uid, 'attendance', a.id ?? `${a.journalId}_${a.studentId}_${idx}`, a.date, { ...a }));
  });
  workspace.gtkAttendance.forEach((g) => {
    jobs.push(syncRecordToFirestore(uid, 'gtkAttendance', g.id, g.date, { ...g }));
  });
  workspace.documents.forEach((d) => {
    jobs.push(syncRecordToFirestore(uid, 'document', d.id, d.title, { ...d }));
  });
  workspace.quizzes.forEach((q) => {
    jobs.push(syncRecordToFirestore(uid, 'quiz', q.id, q.title, { ...q }));
  });
  workspace.grades.forEach((gr, idx) => {
    jobs.push(syncRecordToFirestore(uid, 'grade', gr.id ?? `${gr.classId}_${gr.studentId}_${idx}`, gr.subject, { ...gr }));
  });
  workspace.gradebookConfigs.forEach((cfg) => {
    jobs.push(syncRecordToFirestore(uid, 'gradebookConfig', cfg.classId, cfg.subject, { ...cfg }));
  });
  workspace.schedules.forEach((sch) => {
    jobs.push(syncRecordToFirestore(uid, 'schedule', sch.id, sch.plannedTopic, { ...sch }));
  });
  workspace.anecdotalNotes.forEach((n) => {
    jobs.push(syncRecordToFirestore(uid, 'anecdotalNote', n.id, n.category, { ...n }));
  });
  workspace.scoreHistory.forEach((sh) => {
    jobs.push(syncRecordToFirestore(uid, 'scoreHistory', sh.id, sh.materialTitle, { ...sh }));
  });
  workspace.interactiveQuizzes.forEach((iq) => {
    jobs.push(syncRecordToFirestore(uid, 'interactiveQuiz', iq.id, iq.title, { ...iq }));
    jobs.push(syncPublicSharedToFirestore(uid, iq.shareCode, 'quiz', iq.title, { ...iq }));
  });
  workspace.learningMaterials.forEach((mat) => {
    jobs.push(syncRecordToFirestore(uid, 'learningMaterial', mat.id, mat.title, { ...mat }));
    jobs.push(syncPublicSharedToFirestore(uid, mat.shareCode, 'material', mat.title, { ...mat }));
  });

  await Promise.all(jobs);
  syncedCount += jobs.length;
  return { syncedCount };
}
