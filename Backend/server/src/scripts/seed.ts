import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  ATTENDANCE_STATUSES,
  MARK_METHODS,
  SESSION_STATUSES,
  USER_ROLES,
} from '@flashcheck/shared';
import { STORAGE_PATHS } from '../config/env.js';
import { closeDatabase, initializeDatabase, prisma } from '../config/prisma.js';
import { recordAuditLog } from '../services/audit.service.js';
import { generateQrNonce, hashPassword } from '../utils/crypto.js';

function resolveDemoPassword(): { password: string; source: 'env' | 'generated' | 'existing_file' } {
  const fromEnv = process.env.DEMO_SEED_PASSWORD?.trim();
  if (fromEnv && fromEnv.length >= 8) {
    return { password: fromEnv, source: 'env' };
  }

  const credJsonPath = path.join(STORAGE_PATHS.data, '.demo-seed-secret.json');
  if (fs.existsSync(credJsonPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(credJsonPath, 'utf8')) as { password?: string };
      if (parsed.password) {
        return { password: parsed.password, source: 'existing_file' };
      }
    } catch {
      // Regenerate below
    }
  }

  const generated = `Demo-${crypto.randomBytes(6).toString('base64url')}!9`;
  try {
    fs.writeFileSync(credJsonPath, JSON.stringify({ password: generated }, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    });
  } catch {
    // Non-fatal on ephemeral cloud disks
  }
  return { password: generated, source: 'generated' };
}

export async function seedDemoData(options: { closeOnFinish?: boolean } = {}): Promise<void> {
  const closeOnFinish = options.closeOnFinish ?? true;
  await initializeDatabase();

  const { password: demoPassword, source: passwordSource } = resolveDemoPassword();
  const demoHash = await hashPassword(demoPassword);

  // Ensure default ApplicationSetting exists
  await prisma.applicationSetting.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      institutionName: 'FlashCheck V2 Institute of Technology',
      campusLatitude: 19.076,
      campusLongitude: 72.8777,
      permittedRadiusMeters: 200,
      geolocationEnabled: false,
      qrRotationSeconds: 15,
      lowAttendanceThreshold: 75,
    },
  });

  // 1. Demo Management Account (idempotent; never resets existing passwords)
  const adminErp = 'ADM-2026-0001';
  let adminUser = await prisma.user.findUnique({ where: { erpId: adminErp } });
  const createdNewDemoUsers = !adminUser;
  if (!adminUser) {
    adminUser = await prisma.user.create({
      data: {
        erpId: adminErp,
        email: 'admin@flashcheck.local',
        fullName: 'Dr. Elena Vance',
        passwordHash: demoHash,
        role: USER_ROLES.MANAGEMENT,
        isActive: true,
        isDemo: true,
      },
    });
  }

  // 2. Academic Classes & Divisions
  const classDefs = [
    { code: 'CSE-IV', name: 'B.Tech Computer Science', department: 'Computer Science', semester: 'Sem IV' },
    { code: 'DS-IV', name: 'B.Tech Data Science', department: 'Data Science', semester: 'Sem IV' },
    { code: 'ME-IV', name: 'B.Tech Mechanical Engineering', department: 'Mechanical Engineering', semester: 'Sem IV' },
  ];

  const classes = new Map<string, { id: string; code: string; name: string }>();
  for (const c of classDefs) {
    const cls = await prisma.class.upsert({
      where: { code: c.code },
      update: {},
      create: { ...c, isActive: true, isDemo: true },
    });
    classes.set(c.code, cls);
  }

  const divisions = new Map<string, { id: string; classId: string; name: string; code: string }>();
  for (const [classCode, cls] of classes.entries()) {
    for (const divCode of ['A', 'B']) {
      if (classCode !== 'CSE-IV' && divCode === 'B') continue;
      const divName = `Div ${divCode}`;
      const div = await prisma.division.upsert({
        where: { classId_code: { classId: cls.id, code: divCode } },
        update: {},
        create: {
          classId: cls.id,
          name: divName,
          code: divCode,
          isActive: true,
          isDemo: true,
        },
      });
      divisions.set(`${classCode}:${divCode}`, div);
    }
  }

  // 3. Subjects
  const subjectDefs = [
    { code: 'CS-301', name: 'Data Structures', department: 'Computer Science', credits: 4 },
    { code: 'CS-302', name: 'Operating Systems', department: 'Computer Science', credits: 4 },
    { code: 'CS-303', name: 'Computer Networks', department: 'Computer Science', credits: 3 },
    { code: 'CS-304', name: 'Database Management Systems', department: 'Computer Science', credits: 4 },
    { code: 'DS-201', name: 'Statistical Machine Learning', department: 'Data Science', credits: 4 },
    { code: 'ME-201', name: 'Applied Thermodynamics', department: 'Mechanical Engineering', credits: 4 },
  ];

  const subjects = new Map<string, { id: string; code: string; name: string }>();
  for (const s of subjectDefs) {
    const subj = await prisma.subject.upsert({
      where: { code: s.code },
      update: {},
      create: { ...s, isActive: true, isDemo: true },
    });
    subjects.set(s.code, subj);
  }

  // 4. Demo Teachers
  const teacherDefs = [
    {
      erpId: 'FAC-2026-0108',
      email: 'elena.vance@flashcheck.local',
      fullName: 'Prof. Elena Vance',
      department: 'Computer Science',
      designation: 'Associate Professor',
    },
    {
      erpId: 'FAC-2026-0112',
      email: 'rajesh.kulkarni@flashcheck.local',
      fullName: 'Dr. Rajesh Kulkarni',
      department: 'Computer Science',
      designation: 'Professor',
    },
    {
      erpId: 'FAC-2026-0119',
      email: 'maya.deshmukh@flashcheck.local',
      fullName: 'Prof. Maya Deshmukh',
      department: 'Mechanical Engineering',
      designation: 'Assistant Professor',
    },
  ];

  const teachers = new Map<string, { id: string; userId: string; erpId: string }>();
  for (const t of teacherDefs) {
    let user = await prisma.user.findUnique({ where: { erpId: t.erpId } });
    if (!user) {
      user = await prisma.user.create({
        data: {
          erpId: t.erpId,
          email: t.email,
          fullName: t.fullName,
          passwordHash: demoHash,
          role: USER_ROLES.TEACHER,
          isActive: true,
          isDemo: true,
        },
      });
    }
    const teacher = await prisma.teacher.upsert({
      where: { userId: user.id },
      update: {},
      create: {
        userId: user.id,
        erpId: t.erpId,
        department: t.department,
        designation: t.designation,
        isDemo: true,
      },
    });
    teachers.set(t.erpId, teacher);
  }

  // 5. Teaching Assignments
  const assignmentSpecs = [
    { teacherErp: 'FAC-2026-0108', classCode: 'CSE-IV', divCode: 'A', subjectCode: 'CS-301' },
    { teacherErp: 'FAC-2026-0108', classCode: 'CSE-IV', divCode: 'A', subjectCode: 'CS-304' },
    { teacherErp: 'FAC-2026-0112', classCode: 'CSE-IV', divCode: 'A', subjectCode: 'CS-302' },
    { teacherErp: 'FAC-2026-0112', classCode: 'CSE-IV', divCode: 'A', subjectCode: 'CS-303' },
    { teacherErp: 'FAC-2026-0108', classCode: 'CSE-IV', divCode: 'B', subjectCode: 'CS-301' },
    { teacherErp: 'FAC-2026-0112', classCode: 'DS-IV', divCode: 'A', subjectCode: 'DS-201' },
    { teacherErp: 'FAC-2026-0119', classCode: 'ME-IV', divCode: 'A', subjectCode: 'ME-201' },
  ];

  const assignments = new Map<
    string,
    { id: string; teacherId: string; classId: string; divisionId: string; subjectId: string }
  >();
  for (const spec of assignmentSpecs) {
    const teacher = teachers.get(spec.teacherErp)!;
    const cls = classes.get(spec.classCode)!;
    const div = divisions.get(`${spec.classCode}:${spec.divCode}`)!;
    const subj = subjects.get(spec.subjectCode)!;

    const assignment = await prisma.teachingAssignment.upsert({
      where: {
        teacherId_classId_divisionId_subjectId: {
          teacherId: teacher.id,
          classId: cls.id,
          divisionId: div.id,
          subjectId: subj.id,
        },
      },
      update: {},
      create: {
        teacherId: teacher.id,
        classId: cls.id,
        divisionId: div.id,
        subjectId: subj.id,
        isActive: true,
        isDemo: true,
      },
    });
    assignments.set(`${spec.classCode}:${spec.divCode}:${spec.subjectCode}`, assignment);
  }

  // 6. Demo Students
  const studentDefs = [
    { erpId: '2023CS101', email: 'aarav.sharma@flashcheck.local', fullName: 'Aarav Sharma', classCode: 'CSE-IV', divCode: 'A', roll: '01', attendanceBias: 0.92 },
    { erpId: '2023CS104', email: 'diya.patel@flashcheck.local', fullName: 'Diya Patel', classCode: 'CSE-IV', divCode: 'A', roll: '02', attendanceBias: 0.95 },
    { erpId: '2023CS109', email: 'rohan.verma@flashcheck.local', fullName: 'Rohan Verma', classCode: 'CSE-IV', divCode: 'A', roll: '03', attendanceBias: 0.85 },
    { erpId: '2023CS112', email: 'meera.nair@flashcheck.local', fullName: 'Meera Nair', classCode: 'CSE-IV', divCode: 'A', roll: '04', attendanceBias: 0.88 },
    { erpId: '2023CS115', email: 'kabir.joshi@flashcheck.local', fullName: 'Kabir Joshi', classCode: 'CSE-IV', divCode: 'A', roll: '05', attendanceBias: 0.68 },
    { erpId: '2023CS118', email: 'ananya.rao@flashcheck.local', fullName: 'Ananya Rao', classCode: 'CSE-IV', divCode: 'A', roll: '06', attendanceBias: 0.82 },
    { erpId: '2023CS121', email: 'vivaan.mehta@flashcheck.local', fullName: 'Vivaan Mehta', classCode: 'CSE-IV', divCode: 'B', roll: '01', attendanceBias: 0.90 },
    { erpId: '2023CS124', email: 'sanya.iyer@flashcheck.local', fullName: 'Sanya Iyer', classCode: 'CSE-IV', divCode: 'B', roll: '02', attendanceBias: 0.72 },
    { erpId: '2023DS201', email: 'liam.oconnor@flashcheck.local', fullName: "Liam O'Connor", classCode: 'DS-IV', divCode: 'A', roll: '01', attendanceBias: 0.89 },
    { erpId: '2023DS204', email: 'priya.nair@flashcheck.local', fullName: 'Priya Nair', classCode: 'DS-IV', divCode: 'A', roll: '02', attendanceBias: 0.66 },
    { erpId: '2023ME301', email: 'marcus.holloway@flashcheck.local', fullName: 'Marcus Holloway', classCode: 'ME-IV', divCode: 'A', roll: '01', attendanceBias: 0.62 },
    { erpId: '2023ME304', email: 'sofia.chen@flashcheck.local', fullName: 'Sofia Chen', classCode: 'ME-IV', divCode: 'A', roll: '02', attendanceBias: 0.71 },
  ];

  const studentsByClassDiv = new Map<
    string,
    Array<{ id: string; userId: string; erpId: string; bias: number }>
  >();

  for (const stu of studentDefs) {
    const cls = classes.get(stu.classCode)!;
    const div = divisions.get(`${stu.classCode}:${stu.divCode}`)!;

    let user = await prisma.user.findUnique({ where: { erpId: stu.erpId } });
    if (!user) {
      user = await prisma.user.create({
        data: {
          erpId: stu.erpId,
          email: stu.email,
          fullName: stu.fullName,
          passwordHash: demoHash,
          role: USER_ROLES.STUDENT,
          isActive: true,
          isDemo: true,
        },
      });
    }

    const student = await prisma.student.upsert({
      where: { userId: user.id },
      update: {},
      create: {
        userId: user.id,
        erpId: stu.erpId,
        rollNumber: stu.roll,
        classId: cls.id,
        divisionId: div.id,
        isDemo: true,
      },
    });

    const subjectCodesForClass =
      stu.classCode === 'CSE-IV' && stu.divCode === 'A'
        ? ['CS-301', 'CS-302', 'CS-303', 'CS-304']
        : stu.classCode === 'CSE-IV' && stu.divCode === 'B'
          ? ['CS-301']
          : stu.classCode === 'DS-IV'
            ? ['DS-201']
            : ['ME-201'];

    for (const sCode of subjectCodesForClass) {
      const subj = subjects.get(sCode)!;
      await prisma.enrollment.upsert({
        where: {
          studentId_subjectId: { studentId: student.id, subjectId: subj.id },
        },
        update: {},
        create: {
          studentId: student.id,
          subjectId: subj.id,
          classId: cls.id,
          divisionId: div.id,
          isActive: true,
          isDemo: true,
        },
      });
    }

    const bucketKey = `${stu.classCode}:${stu.divCode}`;
    const list = studentsByClassDiv.get(bucketKey) ?? [];
    list.push({ id: student.id, userId: user.id, erpId: stu.erpId, bias: stu.attendanceBias });
    studentsByClassDiv.set(bucketKey, list);
  }

  // 7. Realistic Historical Finalized Sessions for Analytics (idempotent via unique sessionCode)
  const historicalTemplates = [
    { key: 'CSE-IV:A:CS-301', room: 'Room 402', daysAgo: 21 },
    { key: 'CSE-IV:A:CS-302', room: 'Hall A-12', daysAgo: 19 },
    { key: 'CSE-IV:A:CS-303', room: 'Room 305', daysAgo: 17 },
    { key: 'CSE-IV:A:CS-304', room: 'Lab 201', daysAgo: 15 },
    { key: 'DS-IV:A:DS-201', room: 'Lab 104', daysAgo: 14 },
    { key: 'ME-IV:A:ME-201', room: 'Block C-11', daysAgo: 13 },
    { key: 'CSE-IV:A:CS-301', room: 'Room 402', daysAgo: 11 },
    { key: 'CSE-IV:A:CS-302', room: 'Hall A-12', daysAgo: 9 },
    { key: 'CSE-IV:B:CS-301', room: 'Room 404', daysAgo: 8 },
    { key: 'CSE-IV:A:CS-304', room: 'Lab 201', daysAgo: 6 },
    { key: 'DS-IV:A:DS-201', room: 'Lab 104', daysAgo: 5 },
    { key: 'ME-IV:A:ME-201', room: 'Block C-11', daysAgo: 4 },
    { key: 'CSE-IV:A:CS-301', room: 'Room 402', daysAgo: 3 },
    { key: 'CSE-IV:A:CS-303', room: 'Room 305', daysAgo: 2 },
    { key: 'CSE-IV:A:CS-302', room: 'Hall A-12', daysAgo: 1 },
    { key: 'CSE-IV:A:CS-304', room: 'Lab 201', daysAgo: 0 },
  ];

  const now = new Date();
  let firstRecordForCorrection: { id: string; sessionId: string; studentId: string; status: string } | null = null;

  for (let idx = 0; idx < historicalTemplates.length; idx += 1) {
    const tpl = historicalTemplates[idx]!;
    const [classCode, divCode, subjectCode] = tpl.key.split(':') as [string, string, string];
    const assignment = assignments.get(tpl.key)!;
    const rosterStudents = studentsByClassDiv.get(`${classCode}:${divCode}`) ?? [];

    const sessionDate = new Date(now);
    sessionDate.setDate(now.getDate() - tpl.daysAgo);
    sessionDate.setHours(9 + (idx % 4), 15, 0, 0);

    const sessionCode = `DEMO-FC-${subjectCode}-${divCode}-${String(idx + 1).padStart(2, '0')}`;
    const existingSession = await prisma.attendanceSession.findUnique({ where: { sessionCode } });
    if (existingSession) continue;

    const closedAt = new Date(sessionDate.getTime() + 45 * 60 * 1000);
    const createdSession = await prisma.attendanceSession.create({
      data: {
        sessionCode,
        teacherId: assignment.teacherId,
        teachingAssignmentId: assignment.id,
        classId: assignment.classId,
        divisionId: assignment.divisionId,
        subjectId: assignment.subjectId,
        room: tpl.room,
        status: SESSION_STATUSES.FINALIZED,
        qrRotationIntervalSec: 15,
        qrNonce: generateQrNonce(),
        startedAt: sessionDate,
        closedAt,
        finalizedAt: closedAt,
        isDemo: true,
      },
    });

    for (let sIdx = 0; sIdx < rosterStudents.length; sIdx += 1) {
      const st = rosterStudents[sIdx]!;
      const hashMod = ((idx * 37 + sIdx * 17 + 11) % 100) / 100;
      const isPresent = hashMod <= st.bias;
      const isExcused = !isPresent && (idx + sIdx) % 9 === 0;
      const status = isPresent
        ? ATTENDANCE_STATUSES.PRESENT
        : isExcused
          ? ATTENDANCE_STATUSES.EXCUSED
          : ATTENDANCE_STATUSES.ABSENT;
      const method = isPresent
        ? sIdx % 5 === 1
          ? MARK_METHODS.MANUAL
          : MARK_METHODS.QR
        : isExcused
          ? MARK_METHODS.MANUAL
          : MARK_METHODS.AUTO_FINALIZE;

      const markedAt = new Date(sessionDate.getTime() + (sIdx + 1) * 42 * 1000);

      await prisma.sessionRoster.create({
        data: {
          sessionId: createdSession.id,
          studentId: st.id,
          status: status as 'PRESENT' | 'ABSENT' | 'EXCUSED',
          markedMethod: method,
          markedAt,
          markedByUserId: isPresent && method === MARK_METHODS.QR ? st.userId : adminUser.id,
          overrideReason: method === MARK_METHODS.MANUAL ? 'Verified by faculty' : null,
        },
      });

      const rec = await prisma.attendanceRecord.create({
        data: {
          sessionId: createdSession.id,
          studentId: st.id,
          status,
          source: method,
          markedAt,
          markedByUserId: isPresent && method === MARK_METHODS.QR ? st.userId : adminUser.id,
          note:
            method === MARK_METHODS.QR
              ? 'Verified via dynamic QR token'
              : method === MARK_METHODS.AUTO_FINALIZE
                ? 'Marked absent upon session finalization'
                : 'Medical / Academic excuse',
          isDemo: true,
        },
      });

      if (!firstRecordForCorrection && status === ATTENDANCE_STATUSES.EXCUSED) {
        firstRecordForCorrection = {
          id: rec.id,
          sessionId: createdSession.id,
          studentId: st.id,
          status,
        };
      }
    }
  }

  const existingCorrectionCount = await prisma.attendanceCorrection.count();
  if (existingCorrectionCount === 0 && firstRecordForCorrection) {
    await prisma.attendanceCorrection.create({
      data: {
        attendanceRecordId: firstRecordForCorrection.id,
        sessionId: firstRecordForCorrection.sessionId,
        studentId: firstRecordForCorrection.studentId,
        previousStatus: ATTENDANCE_STATUSES.ABSENT,
        newStatus: ATTENDANCE_STATUSES.EXCUSED,
        reason: 'Approved hackathon participation duty leave',
        correctedByUserId: adminUser.id,
      },
    });
  }

  if (createdNewDemoUsers) {
    await recordAuditLog({
      actorUserId: adminUser.id,
      actorRole: USER_ROLES.MANAGEMENT,
      actorErpId: adminUser.erpId,
      action: 'DEMO_SEED_EXECUTED',
      targetType: 'System',
      newState: { seededAt: new Date().toISOString() },
    });
  }

  if (createdNewDemoUsers || passwordSource === 'env') {
    const credentialsDoc = [
      'FlashCheck V2 — Demo Login Credentials',
      '======================================',
      `Shared Demo Password: ${demoPassword}`,
      '',
      'MANAGEMENT / ADMIN:',
      '  ERP ID: ADM-2026-0001   | Email: admin@flashcheck.local',
      '',
      'TEACHERS:',
      '  ERP ID: FAC-2026-0108   | Email: elena.vance@flashcheck.local   (CS-301, CS-304)',
      '  ERP ID: FAC-2026-0112   | Email: rajesh.kulkarni@flashcheck.local (CS-302, CS-303, DS-201)',
      '  ERP ID: FAC-2026-0119   | Email: maya.deshmukh@flashcheck.local (ME-201)',
      '',
      'STUDENTS:',
      '  ERP ID: 2023CS101       | Email: aarav.sharma@flashcheck.local  (CSE-IV Div A)',
      '  ERP ID: 2023CS104       | Email: diya.patel@flashcheck.local    (CSE-IV Div A)',
      '  ERP ID: 2023CS115       | Email: kabir.joshi@flashcheck.local   (CSE-IV Div A)',
      '  ERP ID: 2023DS201       | Email: liam.oconnor@flashcheck.local  (DS-IV Div A)',
      '  ERP ID: 2023ME301       | Email: marcus.holloway@flashcheck.local (ME-IV Div A)',
    ].join('\n');

    try {
      const outFile = path.join(STORAGE_PATHS.data, 'DEMO_CREDENTIALS.txt');
      fs.writeFileSync(outFile, credentialsDoc, { encoding: 'utf8', mode: 0o600 });
    } catch {
      // Non-fatal on ephemeral filesystems
    }

    console.log(`\n${credentialsDoc}\n`);
  } else {
    console.log('Demo seed verified: existing demo records preserved without password modification.');
  }

  if (closeOnFinish) {
    await closeDatabase();
  }
}

const entrypointPath = process.argv[1];
const isEntrypoint =
  typeof entrypointPath === 'string' &&
  entrypointPath.length > 0 &&
  pathToFileURL(path.resolve(entrypointPath)).href === import.meta.url;

if (isEntrypoint) {
  seedDemoData().catch(async (error) => {
    console.error('Demo seed failed:', error);
    await closeDatabase();
    process.exit(1);
  });
}
