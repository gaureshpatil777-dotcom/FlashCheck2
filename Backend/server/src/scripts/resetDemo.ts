import { closeDatabase, initializeDatabase, prisma } from '../config/prisma.js';

async function resetDemoData(): Promise<void> {
  const confirmed = process.argv.includes('--confirm');
  if (!confirmed) {
    console.error(
      'Refusing to remove demo data without explicit confirmation. Re-run with: npm run db:reset-demo -- --confirm',
    );
    process.exit(1);
  }

  await initializeDatabase();

  await prisma.$transaction(async (tx) => {
    const demoSessions = await tx.attendanceSession.findMany({
      where: { isDemo: true },
      select: { id: true },
    });
    const demoSessionIds = demoSessions.map((s) => s.id);

    const demoStudents = await tx.student.findMany({
      where: { isDemo: true },
      select: { id: true, userId: true },
    });
    const demoStudentIds = demoStudents.map((s) => s.id);

    const demoTeachers = await tx.teacher.findMany({
      where: { isDemo: true },
      select: { id: true, userId: true },
    });
    const demoTeacherIds = demoTeachers.map((t) => t.id);

    const demoUsers = await tx.user.findMany({
      where: { isDemo: true },
      select: { id: true },
    });
    const demoUserIds = demoUsers.map((u) => u.id);

    await tx.attendanceCorrection.deleteMany({
      where: {
        OR: [
          { sessionId: { in: demoSessionIds } },
          { studentId: { in: demoStudentIds } },
          { correctedByUserId: { in: demoUserIds } },
        ],
      },
    });

    await tx.attendanceRecord.deleteMany({
      where: {
        OR: [
          { isDemo: true },
          { sessionId: { in: demoSessionIds } },
          { studentId: { in: demoStudentIds } },
        ],
      },
    });

    await tx.sessionRoster.deleteMany({
      where: {
        OR: [
          { sessionId: { in: demoSessionIds } },
          { studentId: { in: demoStudentIds } },
        ],
      },
    });

    await tx.attendanceSession.deleteMany({
      where: {
        OR: [
          { isDemo: true },
          { teacherId: { in: demoTeacherIds } },
        ],
      },
    });

    await tx.enrollment.deleteMany({
      where: {
        OR: [{ isDemo: true }, { studentId: { in: demoStudentIds } }],
      },
    });

    await tx.teachingAssignment.deleteMany({
      where: {
        OR: [{ isDemo: true }, { teacherId: { in: demoTeacherIds } }],
      },
    });

    await tx.student.deleteMany({ where: { isDemo: true } });
    await tx.teacher.deleteMany({ where: { isDemo: true } });
    await tx.division.deleteMany({ where: { isDemo: true } });
    await tx.class.deleteMany({ where: { isDemo: true } });
    await tx.subject.deleteMany({ where: { isDemo: true } });
    await tx.notification.deleteMany({ where: { userId: { in: demoUserIds } } });
    await tx.authSession.deleteMany({ where: { userId: { in: demoUserIds } } });
    await tx.auditLog.deleteMany({ where: { actorUserId: { in: demoUserIds } } });
    await tx.user.deleteMany({ where: { isDemo: true } });
  });

  console.log('All demo records (isDemo=true) were safely removed. Real institutional records were preserved.');
  await closeDatabase();
}

resetDemoData().catch(async (error) => {
  console.error('Demo reset failed:', error);
  await closeDatabase();
  process.exit(1);
});
