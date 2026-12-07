import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { USER_ROLES } from '@flashcheck/shared';
import { createIsolatedTestEnv } from './testDbSetup.js';

const testEnv = await createIsolatedTestEnv();

const { createApp } = await import('../app.js');
const { closeDatabase, initializeDatabase, prisma } = await import('../config/prisma.js');
const { hashPassword } = await import('../utils/crypto.js');

const app = createApp();

describe('Authentication, Sessions & Role-Based Authorization', () => {
  const testPass = 'TestPass!2026';

  beforeAll(async () => {
    await initializeDatabase();
    const passHash = await hashPassword(testPass);

    const cls = await prisma.class.create({
      data: { code: 'TST-CS', name: 'Test CS', department: 'CS', semester: 'Sem IV' },
    });
    const div = await prisma.division.create({
      data: { classId: cls.id, name: 'Div A', code: 'A' },
    });

    const studentUser = await prisma.user.create({
      data: {
        erpId: 'TST-STU-01',
        email: 'stu01@test.local',
        fullName: 'Test Student',
        passwordHash: passHash,
        role: USER_ROLES.STUDENT,
      },
    });
    await prisma.student.create({
      data: {
        userId: studentUser.id,
        erpId: studentUser.erpId,
        classId: cls.id,
        divisionId: div.id,
      },
    });

    const teacherUser = await prisma.user.create({
      data: {
        erpId: 'TST-FAC-01',
        email: 'fac01@test.local',
        fullName: 'Test Teacher',
        passwordHash: passHash,
        role: USER_ROLES.TEACHER,
      },
    });
    await prisma.teacher.create({
      data: {
        userId: teacherUser.id,
        erpId: teacherUser.erpId,
        department: 'CS',
      },
    });

    await prisma.user.create({
      data: {
        erpId: 'TST-ADM-01',
        email: 'adm01@test.local',
        fullName: 'Test Admin',
        passwordHash: passHash,
        role: USER_ROLES.MANAGEMENT,
      },
    });
  });

  afterAll(async () => {
    await closeDatabase();
    await testEnv.cleanup();
  });

  it('rejects invalid credentials with 401', async () => {
    const res = await request(app).post('/api/auth/login').send({
      identifier: 'TST-STU-01',
      password: 'WrongPassword123',
      role: USER_ROLES.STUDENT,
    });
    expect(res.status).toBe(401);
  });

  it('logs in via ERP ID, sets HTTP-only cookie, returns user without passwordHash, and enforces role RBAC', async () => {
    const agent = request.agent(app);

    const loginRes = await agent.post('/api/auth/login').send({
      identifier: 'TST-STU-01',
      password: testPass,
      role: USER_ROLES.STUDENT,
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.headers['set-cookie']?.[0]).toContain('HttpOnly');
    expect(loginRes.body.user.erpId).toBe('TST-STU-01');
    expect(loginRes.body.user.passwordHash).toBeUndefined();

    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.role).toBe(USER_ROLES.STUDENT);

    // Student must be blocked from teacher and management endpoints
    const teacherRes = await agent.get('/api/teacher/dashboard');
    expect(teacherRes.status).toBe(403);

    const mgmtRes = await agent.get('/api/management/dashboard');
    expect(mgmtRes.status).toBe(403);

    // Logout revokes session
    const logoutRes = await agent.post('/api/auth/logout');
    expect(logoutRes.status).toBe(200);

    const afterLogoutMe = await agent.get('/api/auth/me');
    expect(afterLogoutMe.status).toBe(401);
  });

  it('rejects expired sessions', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({
      identifier: 'fac01@test.local',
      password: testPass,
    });

    // Expire all auth sessions in DB
    await prisma.authSession.updateMany({
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const res = await agent.get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('SESSION_EXPIRED');
  });

  it('rejects login for deactivated accounts', async () => {
    await prisma.user.update({
      where: { erpId: 'TST-STU-01' },
      data: { isActive: false },
    });

    const res = await request(app).post('/api/auth/login').send({
      identifier: 'TST-STU-01',
      password: testPass,
    });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('ACCOUNT_INACTIVE');
  });
});
