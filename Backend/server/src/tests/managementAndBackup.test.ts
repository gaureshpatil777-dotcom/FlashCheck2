import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { USER_ROLES } from '@flashcheck/shared';
import { createIsolatedTestEnv } from './testDbSetup.js';

const testEnv = await createIsolatedTestEnv();

const { createApp } = await import('../app.js');
const { closeDatabase, initializeDatabase, prisma } = await import('../config/prisma.js');
const { createLocalBackup, restoreLocalBackup } = await import('../services/backup.service.js');
const { hashPassword } = await import('../utils/crypto.js');

const app = createApp();

describe('Management, Corrections, Data Integrity & Backup/Restore', () => {
  const pass = 'MgmtPass!2026';
  let classId = '';
  let divisionId = '';
  let subjectId = '';
  let adminAgent: ReturnType<typeof request.agent>;

  beforeAll(async () => {
    await initializeDatabase();
    const passHash = await hashPassword(pass);

    const cls = await prisma.class.create({
      data: { code: 'MG-CS', name: 'Mgmt CS', department: 'CS', semester: 'Sem IV' },
    });
    classId = cls.id;

    const div = await prisma.division.create({
      data: { classId: cls.id, name: 'Div A', code: 'A' },
    });
    divisionId = div.id;

    const subj = await prisma.subject.create({
      data: { code: 'MG-101', name: 'Software Engineering', department: 'CS' },
    });
    subjectId = subj.id;

    await prisma.user.create({
      data: {
        erpId: 'MG-ADM-01',
        email: 'mgadm@test.local',
        fullName: 'Mgmt Admin',
        passwordHash: passHash,
        role: USER_ROLES.MANAGEMENT,
      },
    });

    adminAgent = request.agent(app);
    await adminAgent.post('/api/auth/login').send({
      identifier: 'MG-ADM-01',
      password: pass,
      role: USER_ROLES.MANAGEMENT,
    });
  });

  afterAll(async () => {
    await closeDatabase();
    await testEnv.cleanup();
  });

  it('enforces unique ERP IDs, preserves attendance after deactivation, and audits corrections', async () => {
    const stuRes = await adminAgent.post('/api/management/students').send({
      erpId: 'MG-STU-101',
      email: 'mgstu101@test.local',
      fullName: 'Managed Student',
      password: pass,
      classId,
      divisionId,
      subjectIds: [subjectId],
    });
    expect(stuRes.status).toBe(201);
    const studentId = stuRes.body.student.id as string;
    const studentUserId = stuRes.body.student.userId as string;

    // Duplicate ERP ID must be rejected with 409
    const dupRes = await adminAgent.post('/api/management/students').send({
      erpId: 'MG-STU-101',
      email: 'other@test.local',
      fullName: 'Duplicate ERP',
      password: pass,
      classId,
      divisionId,
    });
    expect(dupRes.status).toBe(409);

    // Create teacher & assignment & record
    const teaRes = await adminAgent.post('/api/management/teachers').send({
      erpId: 'MG-TEA-01',
      email: 'mgtea@test.local',
      fullName: 'Managed Teacher',
      password: pass,
      department: 'CS',
      designation: 'Professor',
    });
    expect(teaRes.status).toBe(201);
    const teacherId = teaRes.body.teacher.id as string;

    const assignRes = await adminAgent.post('/api/management/academics/assignments').send({
      teacherId,
      classId,
      divisionId,
      subjectId,
    });
    expect(assignRes.status).toBe(201);

    const session = await prisma.attendanceSession.create({
      data: {
        sessionCode: 'MG-SESS-01',
        teacherId,
        teachingAssignmentId: assignRes.body.assignment.id,
        classId,
        divisionId,
        subjectId,
        status: 'FINALIZED',
        qrNonce: 'nonce123',
      },
    });
    await prisma.sessionRoster.create({
      data: {
        sessionId: session.id,
        studentId,
        status: 'ABSENT',
        markedMethod: 'AUTO_FINALIZE',
      },
    });
    const record = await prisma.attendanceRecord.create({
      data: {
        sessionId: session.id,
        studentId,
        status: 'ABSENT',
        source: 'AUTO_FINALIZE',
      },
    });

    // Correction requires explanation
    const badCorrection = await adminAgent
      .post(`/api/management/attendance/${record.id}/correct`)
      .send({ status: 'PRESENT', reason: 'no' });
    expect(badCorrection.status).toBe(400);

    // Valid correction preserves previous state and creates audit log
    const goodCorrection = await adminAgent
      .post(`/api/management/attendance/${record.id}/correct`)
      .send({
        status: 'EXCUSED',
        reason: 'Approved medical documentation submitted',
      });
    expect(goodCorrection.status).toBe(200);
    expect(goodCorrection.body.correction.previousStatus).toBe('ABSENT');
    expect(goodCorrection.body.correction.newStatus).toBe('EXCUSED');

    // Deactivate student account -> historical attendance record must remain intact
    const deactRes = await adminAgent.patch(`/api/management/users/${studentUserId}/status`).send({
      isActive: false,
      reason: 'Graduated',
    });
    expect(deactRes.status).toBe(200);

    const persistedRecord = await prisma.attendanceRecord.findUnique({ where: { id: record.id } });
    expect(persistedRecord).not.toBeNull();
    expect(persistedRecord?.status).toBe('EXCUSED');
  });

  it('exposes lightweight /health endpoint and restores PostgreSQL JSON snapshots accurately', async () => {
    const healthRes = await request(app).get('/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.status).toBe('ok');
    expect(healthRes.body.database).toBe('connected');

    const beforeSubj = await prisma.subject.create({
      data: { code: 'BK-101', name: 'Backup Subject', department: 'CS' },
    });

    const backup = await createLocalBackup();

    // Mutate DB after snapshot
    await prisma.subject.create({
      data: { code: 'BK-AFTER', name: 'Post Backup Subject', department: 'CS' },
    });
    expect(await prisma.subject.findUnique({ where: { code: 'BK-AFTER' } })).not.toBeNull();

    // Restore snapshot -> BK-AFTER should vanish, BK-101 must persist
    await restoreLocalBackup(backup.filename);

    expect(await prisma.subject.findUnique({ where: { code: beforeSubj.code } })).not.toBeNull();
    expect(await prisma.subject.findUnique({ where: { code: 'BK-AFTER' } })).toBeNull();
  });
});
