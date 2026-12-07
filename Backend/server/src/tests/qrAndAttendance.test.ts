import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { USER_ROLES } from '@flashcheck/shared';
import { createIsolatedTestEnv } from './testDbSetup.js';

const testEnv = await createIsolatedTestEnv();

const { createApp } = await import('../app.js');
const { closeDatabase, initializeDatabase, prisma } = await import('../config/prisma.js');
const { stopAllQrRotations } = await import('../services/qrRotation.service.js');
const { hashPassword, signQrToken } = await import('../utils/crypto.js');

const app = createApp();

describe('Dynamic QR Signing, Validation & Attendance Lifecycle', () => {
  const pass = 'QrTest!2026';
  let assignmentId = '';
  let unauthorizedAssignmentId = '';
  let enrolledStudentId = '';
  let absentStudentId = '';

  beforeAll(async () => {
    await initializeDatabase();
    const passHash = await hashPassword(pass);

    const cls = await prisma.class.create({
      data: { code: 'QR-CS', name: 'QR CS', department: 'CS', semester: 'Sem IV' },
    });
    const div = await prisma.division.create({
      data: { classId: cls.id, name: 'Div A', code: 'A' },
    });
    const subj1 = await prisma.subject.create({
      data: { code: 'QR-301', name: 'Algorithms', department: 'CS' },
    });
    const subj2 = await prisma.subject.create({
      data: { code: 'QR-302', name: 'Compilers', department: 'CS' },
    });

    const teacher1User = await prisma.user.create({
      data: {
        erpId: 'QR-FAC-1',
        email: 'qrfac1@test.local',
        fullName: 'Teacher One',
        passwordHash: passHash,
        role: USER_ROLES.TEACHER,
      },
    });
    const teacher1 = await prisma.teacher.create({
      data: { userId: teacher1User.id, erpId: teacher1User.erpId, department: 'CS' },
    });

    const teacher2User = await prisma.user.create({
      data: {
        erpId: 'QR-FAC-2',
        email: 'qrfac2@test.local',
        fullName: 'Teacher Two',
        passwordHash: passHash,
        role: USER_ROLES.TEACHER,
      },
    });
    const teacher2 = await prisma.teacher.create({
      data: { userId: teacher2User.id, erpId: teacher2User.erpId, department: 'CS' },
    });

    const assign1 = await prisma.teachingAssignment.create({
      data: { teacherId: teacher1.id, classId: cls.id, divisionId: div.id, subjectId: subj1.id },
    });
    assignmentId = assign1.id;

    const assign2 = await prisma.teachingAssignment.create({
      data: { teacherId: teacher2.id, classId: cls.id, divisionId: div.id, subjectId: subj2.id },
    });
    unauthorizedAssignmentId = assign2.id;

    // Enrolled Student 1
    const stu1User = await prisma.user.create({
      data: {
        erpId: 'QR-STU-1',
        email: 'qrstu1@test.local',
        fullName: 'Student One',
        passwordHash: passHash,
        role: USER_ROLES.STUDENT,
      },
    });
    const stu1 = await prisma.student.create({
      data: { userId: stu1User.id, erpId: stu1User.erpId, classId: cls.id, divisionId: div.id },
    });
    enrolledStudentId = stu1.id;

    // Enrolled Student 2 (will remain pending -> absent at finalization)
    const stu2User = await prisma.user.create({
      data: {
        erpId: 'QR-STU-2',
        email: 'qrstu2@test.local',
        fullName: 'Student Two',
        passwordHash: passHash,
        role: USER_ROLES.STUDENT,
      },
    });
    const stu2 = await prisma.student.create({
      data: { userId: stu2User.id, erpId: stu2User.erpId, classId: cls.id, divisionId: div.id },
    });
    absentStudentId = stu2.id;

    // Unenrolled Student 3 (not enrolled in QR-301)
    const stu3User = await prisma.user.create({
      data: {
        erpId: 'QR-STU-3',
        email: 'qrstu3@test.local',
        fullName: 'Student Unenrolled',
        passwordHash: passHash,
        role: USER_ROLES.STUDENT,
      },
    });
    await prisma.student.create({
      data: { userId: stu3User.id, erpId: stu3User.erpId, classId: cls.id, divisionId: div.id },
    });

    await prisma.enrollment.createMany({
      data: [
        { studentId: stu1.id, subjectId: subj1.id, classId: cls.id, divisionId: div.id },
        { studentId: stu2.id, subjectId: subj1.id, classId: cls.id, divisionId: div.id },
      ],
    });
  });

  afterAll(async () => {
    stopAllQrRotations();
    await closeDatabase();
    await testEnv.cleanup();
  });

  it('prevents unauthorized teaching assignment session start and enforces complete QR & finalization lifecycle', async () => {
    const teacherAgent = request.agent(app);
    await teacherAgent.post('/api/auth/login').send({
      identifier: 'QR-FAC-1',
      password: pass,
    });

    // Unauthorized assignment must fail
    const unauthStart = await teacherAgent.post('/api/teacher/sessions/start').send({
      teachingAssignmentId: unauthorizedAssignmentId,
    });
    expect(unauthStart.status).toBe(403);

    // Authorized assignment starts session & generates signed QR
    const startRes = await teacherAgent.post('/api/teacher/sessions/start').send({
      teachingAssignmentId: assignmentId,
      room: 'Room 402',
    });
    expect(startRes.status).toBe(201);
    const sessionId = startRes.body.summary.id as string;
    const validQrToken = startRes.body.qr.token as string;
    expect(startRes.body.roster).toHaveLength(2);

    const stu1Agent = request.agent(app);
    await stu1Agent.post('/api/auth/login').send({ identifier: 'QR-STU-1', password: pass });

    // 1. Tampered signature rejected
    const tamperedRes = await stu1Agent.post('/api/student/scan').send({
      qrToken: `${validQrToken.slice(0, -4)}XXXX`,
    });
    expect(tamperedRes.status).toBe(400);
    expect(tamperedRes.body.code).toBe('INVALID_QR');

    // 2. Expired QR rejected
    const sessionRow = await prisma.attendanceSession.findUniqueOrThrow({ where: { id: sessionId } });
    const expiredToken = signQrToken({
      v: 2,
      sid: sessionRow.id,
      sc: sessionRow.sessionCode,
      jti: 'expired-jti',
      nonce: sessionRow.qrNonce,
      iat: Math.floor(Date.now() / 1000) - 60,
      exp: Math.floor(Date.now() / 1000) - 10,
    });
    const expiredRes = await stu1Agent.post('/api/student/scan').send({ qrToken: expiredToken });
    expect(expiredRes.status).toBe(400);
    expect(expiredRes.body.code).toBe('EXPIRED_QR');

    // 3. Unauthorized student rejected
    const stu3Agent = request.agent(app);
    await stu3Agent.post('/api/auth/login').send({ identifier: 'QR-STU-3', password: pass });
    const unauthScan = await stu3Agent.post('/api/student/scan').send({ qrToken: validQrToken });
    expect(unauthScan.status).toBe(403);
    expect(unauthScan.body.code).toBe('UNAUTHORIZED_SESSION');

    // 4. Valid QR succeeds with idempotency key
    const idemKey = 'idem-key-student-1-scan';
    const validScan = await stu1Agent.post('/api/student/scan').send({
      qrToken: validQrToken,
      idempotencyKey: idemKey,
    });
    expect(validScan.status).toBe(201);
    expect(validScan.body.status).toBe('VERIFIED');

    // 5. Idempotency replay succeeds cleanly without creating duplicate records
    const replayScan = await stu1Agent.post('/api/student/scan').send({
      qrToken: validQrToken,
      idempotencyKey: idemKey,
    });
    expect(replayScan.status).toBe(200);
    expect(replayScan.body.alreadyProcessed).toBe(true);

    // 6. Duplicate scan without same idempotency key rejected
    const dupScan = await stu1Agent.post('/api/student/scan').send({
      qrToken: validQrToken,
      idempotencyKey: 'different-idem-key-123',
    });
    expect(dupScan.status).toBe(409);
    expect(dupScan.body.code).toBe('ALREADY_MARKED');

    // 7. Manual override to ABSENT with reason
    const manualRes = await teacherAgent.post(`/api/teacher/sessions/${sessionId}/manual-mark`).send({
      studentId: enrolledStudentId,
      status: 'ABSENT',
      reason: 'Left classroom immediately after scan',
    });
    expect(manualRes.status).toBe(200);

    // Restore back to PRESENT via manual mark for final check
    await teacherAgent.post(`/api/teacher/sessions/${sessionId}/manual-mark`).send({
      studentId: enrolledStudentId,
      status: 'PRESENT',
      reason: 'Student returned with permission',
    });

    // 8. Close session -> QR scans rejected immediately
    const closeRes = await teacherAgent.post(`/api/teacher/sessions/${sessionId}/close`);
    expect(closeRes.status).toBe(200);
    expect(closeRes.body.summary.status).toBe('CLOSED');

    const stu2Agent = request.agent(app);
    await stu2Agent.post('/api/auth/login').send({ identifier: 'QR-STU-2', password: pass });
    const closedScan = await stu2Agent.post('/api/student/scan').send({ qrToken: validQrToken });
    expect(closedScan.status).toBe(409);
    expect(closedScan.body.code).toBe('SESSION_CLOSED');

    // 9. Finalize requires confirm: true
    const unconfirmedFinalize = await teacherAgent
      .post(`/api/teacher/sessions/${sessionId}/finalize`)
      .send({});
    expect(unconfirmedFinalize.status).toBe(400);

    // 10. Confirmed finalize marks remaining pending student ABSENT and writes AuditLog
    const finalizeRes = await teacherAgent
      .post(`/api/teacher/sessions/${sessionId}/finalize`)
      .send({ confirm: true });
    expect(finalizeRes.status).toBe(200);
    expect(finalizeRes.body.summary.status).toBe('FINALIZED');

    const stu2Record = await prisma.attendanceRecord.findUniqueOrThrow({
      where: { sessionId_studentId: { sessionId, studentId: absentStudentId } },
    });
    expect(stu2Record.status).toBe('ABSENT');
    expect(stu2Record.source).toBe('AUTO_FINALIZE');

    const finalizeAudit = await prisma.auditLog.findFirst({
      where: { action: 'SESSION_FINALIZE', targetId: sessionId },
    });
    expect(finalizeAudit).not.toBeNull();
  });

  it('enforces campus geolocation radius server-side when enabled', async () => {
    await prisma.applicationSetting.upsert({
      where: { id: 'default' },
      update: {
        geolocationEnabled: true,
        campusLatitude: 19.076,
        campusLongitude: 72.8777,
        permittedRadiusMeters: 150,
      },
      create: {
        id: 'default',
        geolocationEnabled: true,
        campusLatitude: 19.076,
        campusLongitude: 72.8777,
        permittedRadiusMeters: 150,
      },
    });

    const teacherAgent = request.agent(app);
    await teacherAgent.post('/api/auth/login').send({ identifier: 'QR-FAC-1', password: pass });
    const startRes = await teacherAgent.post('/api/teacher/sessions/start').send({
      teachingAssignmentId: assignmentId,
      room: 'Geo Room',
    });
    const token = startRes.body.qr.token as string;

    const stu1Agent = request.agent(app);
    await stu1Agent.post('/api/auth/login').send({ identifier: 'QR-STU-1', password: pass });

    // Far away coordinates (> 5km away) must fail
    const farRes = await stu1Agent.post('/api/student/scan').send({
      qrToken: token,
      latitude: 19.15,
      longitude: 72.95,
    });
    expect(farRes.status).toBe(403);
    expect(farRes.body.code).toBe('LOCATION_FAILED');

    // Inside campus coordinates (~11m away) must succeed
    const nearRes = await stu1Agent.post('/api/student/scan').send({
      qrToken: token,
      latitude: 19.0761,
      longitude: 72.8777,
    });
    expect(nearRes.status).toBe(201);
    expect(nearRes.body.geoVerified).toBe(true);
  });
});
