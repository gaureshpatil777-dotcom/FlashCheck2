import { ATTENDANCE_STATUSES, USER_ROLES } from '@flashcheck/shared';
import { prisma } from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import { hashPassword } from '../utils/crypto.js';
import { buildCsvContent, saveCsvToLocalExports } from '../utils/csv.js';
import { recordAuditLog } from './audit.service.js';
import { getOrCreateAppSettings } from './attendance.service.js';
import { getStudentHistory } from './student.service.js';

export async function listStudents(query: {
  search?: string;
  classId?: string;
  divisionId?: string;
  isActive?: string;
}) {
  const trimmed = query.search?.trim();
  const isActiveBool =
    query.isActive === 'true' ? true : query.isActive === 'false' ? false : undefined;

  const students = await prisma.student.findMany({
    where: {
      ...(query.classId ? { classId: query.classId } : {}),
      ...(query.divisionId ? { divisionId: query.divisionId } : {}),
      user: {
        ...(isActiveBool !== undefined ? { isActive: isActiveBool } : {}),
        ...(trimmed
          ? {
              OR: [
                { fullName: { contains: trimmed } },
                { erpId: { contains: trimmed } },
                { email: { contains: trimmed } },
              ],
            }
          : {}),
      },
    },
    include: {
      user: true,
      class: true,
      division: true,
      enrollments: {
        where: { isActive: true },
        include: { subject: true },
      },
      attendanceRecords: {
        select: { status: true },
      },
    },
    orderBy: { erpId: 'asc' },
  });

  return students.map((s) => {
    const total = s.attendanceRecords.length;
    const present = s.attendanceRecords.filter(
      (r) => r.status === ATTENDANCE_STATUSES.PRESENT || r.status === ATTENDANCE_STATUSES.EXCUSED,
    ).length;

    return {
      id: s.id,
      userId: s.userId,
      erpId: s.erpId,
      email: s.user.email,
      fullName: s.user.fullName,
      rollNumber: s.rollNumber,
      phone: s.phone,
      isActive: s.user.isActive,
      isDemo: s.isDemo,
      classId: s.classId,
      classCode: s.class.code,
      className: s.class.name,
      divisionId: s.divisionId,
      divisionName: s.division.name,
      subjects: s.enrollments.map((e) => ({
        enrollmentId: e.id,
        subjectId: e.subjectId,
        code: e.subject.code,
        name: e.subject.name,
      })),
      attendanceSummary: {
        present,
        total,
        percentage: total > 0 ? Math.round((present / total) * 1000) / 10 : 0,
      },
      createdAt: s.createdAt.toISOString(),
    };
  });
}

async function assertClassAndDivisionValid(classId: string, divisionId: string) {
  const division = await prisma.division.findUnique({
    where: { id: divisionId },
    include: { class: true },
  });
  if (!division || division.classId !== classId) {
    throw new AppError(
      400,
      'Selected division does not belong to the selected class.',
      'INVALID_CLASS_DIVISION',
    );
  }
  return division;
}

export async function createStudentAccount(
  actor: { userId: string; erpId: string; ipAddress?: string | null },
  input: {
    erpId: string;
    email: string;
    fullName: string;
    password: string;
    classId: string;
    divisionId: string;
    rollNumber?: string;
    phone?: string;
    subjectIds?: string[];
  },
) {
  await assertClassAndDivisionValid(input.classId, input.divisionId);
  const passwordHash = await hashPassword(input.password);

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        erpId: input.erpId,
        email: input.email,
        fullName: input.fullName,
        passwordHash,
        role: USER_ROLES.STUDENT,
        isActive: true,
      },
    });

    const student = await tx.student.create({
      data: {
        userId: user.id,
        erpId: input.erpId,
        rollNumber: input.rollNumber ?? null,
        classId: input.classId,
        divisionId: input.divisionId,
        phone: input.phone ?? null,
      },
    });

    if (input.subjectIds && input.subjectIds.length > 0) {
      const validSubjects = await tx.subject.findMany({
        where: { id: { in: input.subjectIds }, isActive: true },
        select: { id: true },
      });
      if (validSubjects.length !== input.subjectIds.length) {
        throw new AppError(400, 'One or more subjects are invalid or inactive.', 'INVALID_SUBJECT');
      }

      await tx.enrollment.createMany({
        data: validSubjects.map((sub) => ({
          studentId: student.id,
          subjectId: sub.id,
          classId: input.classId,
          divisionId: input.divisionId,
          isActive: true,
        })),
      });
    }

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: 'MANAGEMENT',
        actorErpId: actor.erpId,
        action: 'STUDENT_CREATED',
        targetType: 'Student',
        targetId: student.id,
        newState: {
          erpId: student.erpId,
          email: user.email,
          classId: input.classId,
          divisionId: input.divisionId,
        },
        ipAddress: actor.ipAddress,
      },
      tx,
    );

    return student;
  });

  return created;
}

export async function updateStudentAccount(
  actor: { userId: string; erpId: string; ipAddress?: string | null },
  studentId: string,
  input: {
    erpId?: string;
    email?: string;
    fullName?: string;
    classId?: string;
    divisionId?: string;
    rollNumber?: string | null;
    phone?: string | null;
    isActive?: boolean;
  },
) {
  const existing = await prisma.student.findUnique({
    where: { id: studentId },
    include: { user: true },
  });
  if (!existing) {
    throw new AppError(404, 'Student not found', 'STUDENT_NOT_FOUND');
  }

  const nextClassId = input.classId ?? existing.classId;
  const nextDivisionId = input.divisionId ?? existing.divisionId;
  await assertClassAndDivisionValid(nextClassId, nextDivisionId);

  const updated = await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: existing.userId },
      data: {
        ...(input.erpId ? { erpId: input.erpId } : {}),
        ...(input.email ? { email: input.email } : {}),
        ...(input.fullName ? { fullName: input.fullName } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });

    if (input.isActive === false) {
      await tx.authSession.updateMany({
        where: { userId: existing.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    const stu = await tx.student.update({
      where: { id: studentId },
      data: {
        ...(input.erpId ? { erpId: input.erpId } : {}),
        ...(input.rollNumber !== undefined ? { rollNumber: input.rollNumber } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        classId: nextClassId,
        divisionId: nextDivisionId,
      },
      include: { user: true, class: true, division: true },
    });

    if (input.classId || input.divisionId) {
      await tx.enrollment.updateMany({
        where: { studentId },
        data: { classId: nextClassId, divisionId: nextDivisionId },
      });
    }

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: 'MANAGEMENT',
        actorErpId: actor.erpId,
        action: 'STUDENT_UPDATED',
        targetType: 'Student',
        targetId: studentId,
        previousState: {
          erpId: existing.erpId,
          classId: existing.classId,
          divisionId: existing.divisionId,
          isActive: existing.user.isActive,
        },
        newState: {
          erpId: stu.erpId,
          classId: stu.classId,
          divisionId: stu.divisionId,
          isActive: stu.user.isActive,
        },
        ipAddress: actor.ipAddress,
      },
      tx,
    );

    return stu;
  });

  return updated;
}

export async function getStudentAttendanceHistoryForAdmin(studentId: string) {
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    include: { user: true, class: true, division: true },
  });
  if (!student) {
    throw new AppError(404, 'Student not found', 'STUDENT_NOT_FOUND');
  }
  const history = await getStudentHistory(student.userId, {});
  return {
    student: {
      id: student.id,
      erpId: student.erpId,
      fullName: student.user.fullName,
      email: student.user.email,
      isActive: student.user.isActive,
      className: student.class.name,
      divisionName: student.division.name,
    },
    ...history,
  };
}

export async function listTeachers(query: { search?: string; isActive?: string }) {
  const trimmed = query.search?.trim();
  const isActiveBool =
    query.isActive === 'true' ? true : query.isActive === 'false' ? false : undefined;

  const teachers = await prisma.teacher.findMany({
    where: {
      user: {
        ...(isActiveBool !== undefined ? { isActive: isActiveBool } : {}),
        ...(trimmed
          ? {
              OR: [
                { fullName: { contains: trimmed } },
                { erpId: { contains: trimmed } },
                { email: { contains: trimmed } },
              ],
            }
          : {}),
      },
    },
    include: {
      user: true,
      teachingAssignments: {
        where: { isActive: true },
        include: {
          class: true,
          division: true,
          subject: true,
        },
      },
      _count: {
        select: { attendanceSessions: true },
      },
    },
    orderBy: { erpId: 'asc' },
  });

  return teachers.map((t) => ({
    id: t.id,
    userId: t.userId,
    erpId: t.erpId,
    email: t.user.email,
    fullName: t.user.fullName,
    department: t.department,
    designation: t.designation,
    phone: t.phone,
    isActive: t.user.isActive,
    isDemo: t.isDemo,
    sessionsConducted: t._count.attendanceSessions,
    assignments: t.teachingAssignments.map((a) => ({
      id: a.id,
      classId: a.classId,
      classCode: a.class.code,
      className: a.class.name,
      divisionId: a.divisionId,
      divisionName: a.division.name,
      subjectId: a.subjectId,
      subjectCode: a.subject.code,
      subjectName: a.subject.name,
    })),
    createdAt: t.createdAt.toISOString(),
  }));
}

export async function createTeacherAccount(
  actor: { userId: string; erpId: string; ipAddress?: string | null },
  input: {
    erpId: string;
    email: string;
    fullName: string;
    password: string;
    department: string;
    designation: string;
    phone?: string;
  },
) {
  const passwordHash = await hashPassword(input.password);

  return prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        erpId: input.erpId,
        email: input.email,
        fullName: input.fullName,
        passwordHash,
        role: USER_ROLES.TEACHER,
        isActive: true,
      },
    });

    const teacher = await tx.teacher.create({
      data: {
        userId: user.id,
        erpId: input.erpId,
        department: input.department,
        designation: input.designation,
        phone: input.phone ?? null,
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: 'MANAGEMENT',
        actorErpId: actor.erpId,
        action: 'TEACHER_CREATED',
        targetType: 'Teacher',
        targetId: teacher.id,
        newState: { erpId: teacher.erpId, email: user.email, department: teacher.department },
        ipAddress: actor.ipAddress,
      },
      tx,
    );

    return teacher;
  });
}

export async function updateTeacherAccount(
  actor: { userId: string; erpId: string; ipAddress?: string | null },
  teacherId: string,
  input: {
    erpId?: string;
    email?: string;
    fullName?: string;
    department?: string;
    designation?: string;
    phone?: string | null;
    isActive?: boolean;
  },
) {
  const existing = await prisma.teacher.findUnique({
    where: { id: teacherId },
    include: { user: true },
  });
  if (!existing) {
    throw new AppError(404, 'Teacher not found', 'TEACHER_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: existing.userId },
      data: {
        ...(input.erpId ? { erpId: input.erpId } : {}),
        ...(input.email ? { email: input.email } : {}),
        ...(input.fullName ? { fullName: input.fullName } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });

    if (input.isActive === false) {
      await tx.authSession.updateMany({
        where: { userId: existing.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    const updated = await tx.teacher.update({
      where: { id: teacherId },
      data: {
        ...(input.erpId ? { erpId: input.erpId } : {}),
        ...(input.department ? { department: input.department } : {}),
        ...(input.designation ? { designation: input.designation } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: 'MANAGEMENT',
        actorErpId: actor.erpId,
        action: 'TEACHER_UPDATED',
        targetType: 'Teacher',
        targetId: teacherId,
        previousState: { erpId: existing.erpId, isActive: existing.user.isActive },
        newState: { erpId: updated.erpId, isActive: input.isActive ?? existing.user.isActive },
        ipAddress: actor.ipAddress,
      },
      tx,
    );

    return updated;
  });
}

export async function toggleUserAccountStatus(
  actor: { userId: string; erpId: string; ipAddress?: string | null },
  targetUserId: string,
  isActive: boolean,
  reason?: string,
) {
  if (targetUserId === actor.userId && !isActive) {
    throw new AppError(400, 'You cannot deactivate your own currently signed-in management account.', 'SELF_DEACTIVATE');
  }

  const target = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!target) {
    throw new AppError(404, 'User account not found', 'USER_NOT_FOUND');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id: targetUserId },
      data: { isActive },
    });

    if (!isActive) {
      await tx.authSession.updateMany({
        where: { userId: targetUserId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: 'MANAGEMENT',
        actorErpId: actor.erpId,
        action: 'USER_STATUS_CHANGE',
        targetType: 'User',
        targetId: targetUserId,
        previousState: { isActive: target.isActive },
        newState: { isActive },
        reason: reason ?? (isActive ? 'Account activated' : 'Account deactivated'),
        ipAddress: actor.ipAddress,
      },
      tx,
    );

    return user;
  });

  return {
    id: updated.id,
    erpId: updated.erpId,
    isActive: updated.isActive,
  };
}

export async function getAcademicStructure() {
  const [classes, divisions, subjects, enrollments, assignments] = await Promise.all([
    prisma.class.findMany({
      include: {
        divisions: { orderBy: { code: 'asc' } },
        _count: { select: { students: true } },
      },
      orderBy: { code: 'asc' },
    }),
    prisma.division.findMany({
      include: {
        class: true,
        _count: { select: { students: true } },
      },
      orderBy: [{ class: { code: 'asc' } }, { code: 'asc' }],
    }),
    prisma.subject.findMany({
      orderBy: { code: 'asc' },
    }),
    prisma.enrollment.findMany({
      include: {
        student: { include: { user: true } },
        subject: true,
        class: true,
        division: true,
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.teachingAssignment.findMany({
      include: {
        teacher: { include: { user: true } },
        class: true,
        division: true,
        subject: true,
      },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  return {
    classes: classes.map((c) => ({
      id: c.id,
      code: c.code,
      name: c.name,
      department: c.department,
      semester: c.semester,
      isActive: c.isActive,
      studentCount: c._count.students,
      divisions: c.divisions,
    })),
    divisions: divisions.map((d) => ({
      id: d.id,
      name: d.name,
      code: d.code,
      classId: d.classId,
      classCode: d.class.code,
      className: d.class.name,
      isActive: d.isActive,
      studentCount: d._count.students,
    })),
    subjects,
    enrollments: enrollments.map((e) => ({
      id: e.id,
      studentId: e.studentId,
      studentErpId: e.student.erpId,
      studentName: e.student.user.fullName,
      subjectId: e.subjectId,
      subjectCode: e.subject.code,
      subjectName: e.subject.name,
      className: e.class.name,
      divisionName: e.division.name,
      isActive: e.isActive,
    })),
    assignments: assignments.map((a) => ({
      id: a.id,
      teacherId: a.teacherId,
      teacherErpId: a.teacher.erpId,
      teacherName: a.teacher.user.fullName,
      classId: a.classId,
      classCode: a.class.code,
      className: a.class.name,
      divisionId: a.divisionId,
      divisionName: a.division.name,
      subjectId: a.subjectId,
      subjectCode: a.subject.code,
      subjectName: a.subject.name,
      isActive: a.isActive,
    })),
  };
}

export async function createEnrollment(
  actor: { userId: string; erpId: string; ipAddress?: string | null },
  studentId: string,
  subjectId: string,
) {
  const [student, subject] = await Promise.all([
    prisma.student.findUnique({ where: { id: studentId }, include: { user: true } }),
    prisma.subject.findUnique({ where: { id: subjectId } }),
  ]);

  if (!student) throw new AppError(404, 'Student not found', 'STUDENT_NOT_FOUND');
  if (!subject || !subject.isActive) {
    throw new AppError(404, 'Subject not found or inactive', 'SUBJECT_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const enrollment = await tx.enrollment.create({
      data: {
        studentId: student.id,
        subjectId: subject.id,
        classId: student.classId,
        divisionId: student.divisionId,
        isActive: true,
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: 'MANAGEMENT',
        actorErpId: actor.erpId,
        action: 'ENROLLMENT_CREATED',
        targetType: 'Enrollment',
        targetId: enrollment.id,
        newState: {
          studentId: student.id,
          studentErpId: student.erpId,
          subjectId: subject.id,
          subjectCode: subject.code,
        },
        ipAddress: actor.ipAddress,
      },
      tx,
    );

    return enrollment;
  });
}

export async function createTeachingAssignment(
  actor: { userId: string; erpId: string; ipAddress?: string | null },
  input: { teacherId: string; classId: string; divisionId: string; subjectId: string },
) {
  await assertClassAndDivisionValid(input.classId, input.divisionId);
  const [teacher, subject] = await Promise.all([
    prisma.teacher.findUnique({ where: { id: input.teacherId } }),
    prisma.subject.findUnique({ where: { id: input.subjectId } }),
  ]);

  if (!teacher) throw new AppError(404, 'Teacher not found', 'TEACHER_NOT_FOUND');
  if (!subject || !subject.isActive) {
    throw new AppError(404, 'Subject not found or inactive', 'SUBJECT_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const assignment = await tx.teachingAssignment.create({
      data: {
        teacherId: input.teacherId,
        classId: input.classId,
        divisionId: input.divisionId,
        subjectId: input.subjectId,
        isActive: true,
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: 'MANAGEMENT',
        actorErpId: actor.erpId,
        action: 'TEACHING_ASSIGNMENT_CREATED',
        targetType: 'TeachingAssignment',
        targetId: assignment.id,
        newState: input,
        ipAddress: actor.ipAddress,
      },
      tx,
    );

    return assignment;
  });
}

export async function searchAttendanceRecords(filters: {
  search?: string;
  classId?: string;
  subjectId?: string;
  studentId?: string;
  status?: string;
  from?: string;
  to?: string;
}) {
  const startDate = filters.from ? new Date(`${filters.from}T00:00:00.000Z`) : undefined;
  const endDate = filters.to ? new Date(`${filters.to}T23:59:59.999Z`) : undefined;
  const trimmed = filters.search?.trim();

  const records = await prisma.attendanceRecord.findMany({
    where: {
      ...(filters.studentId ? { studentId: filters.studentId } : {}),
      ...(filters.status ? { status: filters.status as 'PRESENT' | 'ABSENT' | 'EXCUSED' } : {}),
      ...(trimmed
        ? {
            OR: [
              { student: { erpId: { contains: trimmed } } },
              { student: { user: { fullName: { contains: trimmed } } } },
              { session: { sessionCode: { contains: trimmed } } },
              { session: { subject: { code: { contains: trimmed } } } },
            ],
          }
        : {}),
      session: {
        ...(filters.classId ? { classId: filters.classId } : {}),
        ...(filters.subjectId ? { subjectId: filters.subjectId } : {}),
        ...(startDate || endDate
          ? {
              startedAt: {
                ...(startDate ? { gte: startDate } : {}),
                ...(endDate ? { lte: endDate } : {}),
              },
            }
          : {}),
      },
    },
    include: {
      student: { include: { user: true, class: true, division: true } },
      session: {
        include: {
          class: true,
          division: true,
          subject: true,
          teacher: { include: { user: true } },
        },
      },
      corrections: {
        include: { correctedBy: { select: { fullName: true, erpId: true } } },
        orderBy: { createdAt: 'desc' },
      },
    },
    orderBy: { markedAt: 'desc' },
    take: 250,
  });

  return records.map((r) => ({
    id: r.id,
    sessionId: r.sessionId,
    sessionCode: r.session.sessionCode,
    sessionStatus: r.session.status,
    sessionDate: r.session.startedAt.toISOString(),
    studentId: r.studentId,
    studentErpId: r.student.erpId,
    studentName: r.student.user.fullName,
    className: r.session.class.name,
    divisionName: r.session.division.name,
    subjectCode: r.session.subject.code,
    subjectName: r.session.subject.name,
    teacherName: r.session.teacher.user.fullName,
    status: r.status,
    source: r.source,
    markedAt: r.markedAt.toISOString(),
    note: r.note,
    geoVerified: r.geoVerified,
    distanceMeters: r.distanceMeters,
    corrections: r.corrections.map((c) => ({
      id: c.id,
      previousStatus: c.previousStatus,
      newStatus: c.newStatus,
      reason: c.reason,
      correctedByName: c.correctedBy.fullName,
      correctedByErpId: c.correctedBy.erpId,
      createdAt: c.createdAt.toISOString(),
    })),
  }));
}

export async function listAuditLogs(filters: {
  userId?: string;
  role?: string;
  action?: string;
  targetType?: string;
  from?: string;
  to?: string;
  search?: string;
}) {
  const startDate = filters.from ? new Date(`${filters.from}T00:00:00.000Z`) : undefined;
  const endDate = filters.to ? new Date(`${filters.to}T23:59:59.999Z`) : undefined;
  const trimmed = filters.search?.trim();

  const logs = await prisma.auditLog.findMany({
    where: {
      ...(filters.userId ? { actorUserId: filters.userId } : {}),
      ...(filters.role ? { actorRole: filters.role } : {}),
      ...(filters.action ? { action: filters.action } : {}),
      ...(filters.targetType ? { targetType: filters.targetType } : {}),
      ...(startDate || endDate
        ? {
            createdAt: {
              ...(startDate ? { gte: startDate } : {}),
              ...(endDate ? { lte: endDate } : {}),
            },
          }
        : {}),
      ...(trimmed
        ? {
            OR: [
              { action: { contains: trimmed } },
              { targetId: { contains: trimmed } },
              { actorErpId: { contains: trimmed } },
              { reason: { contains: trimmed } },
            ],
          }
        : {}),
    },
    include: {
      actor: { select: { fullName: true, email: true, erpId: true, role: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 300,
  });

  return logs.map((l) => ({
    id: l.id,
    actorUserId: l.actorUserId,
    actorName: l.actor?.fullName ?? 'System',
    actorRole: l.actorRole ?? l.actor?.role ?? 'SYSTEM',
    actorErpId: l.actorErpId ?? l.actor?.erpId ?? '',
    action: l.action,
    targetType: l.targetType,
    targetId: l.targetId,
    previousState: l.previousState,
    newState: l.newState,
    reason: l.reason,
    ipAddress: l.ipAddress,
    createdAt: l.createdAt.toISOString(),
  }));
}

export async function generateManagementReport(
  actor: { userId: string; erpId: string; ipAddress?: string | null },
  params: {
    reportType: 'daily' | 'monthly' | 'class' | 'subject' | 'student' | 'teacher';
    classId?: string;
    subjectId?: string;
    from?: string;
    to?: string;
    saveExport?: boolean;
  },
) {
  const startDate = params.from ? new Date(`${params.from}T00:00:00.000Z`) : undefined;
  const endDate = params.to ? new Date(`${params.to}T23:59:59.999Z`) : undefined;

  const records = await prisma.attendanceRecord.findMany({
    where: {
      session: {
        ...(params.classId ? { classId: params.classId } : {}),
        ...(params.subjectId ? { subjectId: params.subjectId } : {}),
        ...(startDate || endDate
          ? {
              startedAt: {
                ...(startDate ? { gte: startDate } : {}),
                ...(endDate ? { lte: endDate } : {}),
              },
            }
          : {}),
      },
    },
    include: {
      student: { include: { user: true, class: true, division: true } },
      session: {
        include: {
          class: true,
          division: true,
          subject: true,
          teacher: { include: { user: true } },
        },
      },
    },
    orderBy: { session: { startedAt: 'desc' } },
  });

  let headers: string[] = [];
  let rows: Array<Array<string | number>> = [];

  if (params.reportType === 'daily' || params.reportType === 'monthly') {
    const sliceLen = params.reportType === 'daily' ? 10 : 7;
    const grouped = new Map<string, { present: number; absent: number; excused: number; total: number }>();
    for (const r of records) {
      const key = r.session.startedAt.toISOString().slice(0, sliceLen);
      const item = grouped.get(key) ?? { present: 0, absent: 0, excused: 0, total: 0 };
      item.total += 1;
      if (r.status === ATTENDANCE_STATUSES.PRESENT) item.present += 1;
      else if (r.status === ATTENDANCE_STATUSES.EXCUSED) item.excused += 1;
      else item.absent += 1;
      grouped.set(key, item);
    }
    headers = [params.reportType === 'daily' ? 'Date' : 'Month', 'Present', 'Excused', 'Absent', 'Total', 'Attendance %'];
    rows = Array.from(grouped.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([period, g]) => [
        period,
        g.present,
        g.excused,
        g.absent,
        g.total,
        g.total > 0 ? Math.round(((g.present + g.excused) / g.total) * 1000) / 10 : 0,
      ]);
  } else if (params.reportType === 'class' || params.reportType === 'subject') {
    const grouped = new Map<string, { code: string; name: string; present: number; absent: number; total: number }>();
    for (const r of records) {
      const key =
        params.reportType === 'class'
          ? `${r.session.class.code}:${r.session.division.name}`
          : r.session.subject.code;
      const name =
        params.reportType === 'class'
          ? `${r.session.class.name} (${r.session.division.name})`
          : r.session.subject.name;
      const item = grouped.get(key) ?? { code: key, name, present: 0, absent: 0, total: 0 };
      item.total += 1;
      if (r.status === ATTENDANCE_STATUSES.PRESENT || r.status === ATTENDANCE_STATUSES.EXCUSED) {
        item.present += 1;
      } else {
        item.absent += 1;
      }
      grouped.set(key, item);
    }
    headers = ['Code', 'Name', 'Present/Excused', 'Absent', 'Total', 'Attendance %'];
    rows = Array.from(grouped.values()).map((g) => [
      g.code,
      g.name,
      g.present,
      g.absent,
      g.total,
      g.total > 0 ? Math.round((g.present / g.total) * 1000) / 10 : 0,
    ]);
  } else if (params.reportType === 'student') {
    const grouped = new Map<
      string,
      { erpId: string; name: string; classInfo: string; present: number; absent: number; total: number }
    >();
    for (const r of records) {
      const item = grouped.get(r.studentId) ?? {
        erpId: r.student.erpId,
        name: r.student.user.fullName,
        classInfo: `${r.student.class.code} • ${r.student.division.name}`,
        present: 0,
        absent: 0,
        total: 0,
      };
      item.total += 1;
      if (r.status === ATTENDANCE_STATUSES.PRESENT || r.status === ATTENDANCE_STATUSES.EXCUSED) {
        item.present += 1;
      } else {
        item.absent += 1;
      }
      grouped.set(r.studentId, item);
    }
    headers = ['ERP ID', 'Student Name', 'Class & Division', 'Present/Excused', 'Absent', 'Total', 'Attendance %'];
    rows = Array.from(grouped.values()).map((g) => [
      g.erpId,
      g.name,
      g.classInfo,
      g.present,
      g.absent,
      g.total,
      g.total > 0 ? Math.round((g.present / g.total) * 1000) / 10 : 0,
    ]);
  } else {
    const sessions = await prisma.attendanceSession.findMany({
      where: {
        ...(params.classId ? { classId: params.classId } : {}),
        ...(params.subjectId ? { subjectId: params.subjectId } : {}),
        ...(startDate || endDate
          ? {
              startedAt: {
                ...(startDate ? { gte: startDate } : {}),
                ...(endDate ? { lte: endDate } : {}),
              },
            }
          : {}),
      },
      include: {
        teacher: { include: { user: true } },
        class: true,
        division: true,
        subject: true,
        rosters: { select: { status: true } },
      },
      orderBy: { startedAt: 'desc' },
    });
    headers = ['Session Code', 'Teacher', 'Subject', 'Class & Division', 'Status', 'Date', 'Present', 'Total', 'Attendance %'];
    rows = sessions.map((s) => {
      const total = s.rosters.length;
      const present = s.rosters.filter((r) => r.status === 'PRESENT' || r.status === 'EXCUSED').length;
      return [
        s.sessionCode,
        s.teacher.user.fullName,
        `${s.subject.code} - ${s.subject.name}`,
        `${s.class.code} ${s.division.name}`,
        s.status,
        s.startedAt.toISOString(),
        present,
        total,
        total > 0 ? Math.round((present / total) * 1000) / 10 : 0,
      ];
    });
  }

  if (params.saveExport) {
    const csvContent = buildCsvContent(headers, rows);
    const saved = saveCsvToLocalExports(`report_${params.reportType}`, csvContent);
    await recordAuditLog({
      actorUserId: actor.userId,
      actorRole: 'MANAGEMENT',
      actorErpId: actor.erpId,
      action: 'REPORT_EXPORTED',
      targetType: 'Report',
      newState: { reportType: params.reportType, filename: saved.filename, rowCount: rows.length },
      ipAddress: actor.ipAddress,
    });
    return { headers, rows, filename: saved.filename, csvContent };
  }

  return { headers, rows };
}

export async function updateAppSettings(
  actor: { userId: string; erpId: string; ipAddress?: string | null },
  input: {
    institutionName?: string;
    campusLatitude?: number;
    campusLongitude?: number;
    permittedRadiusMeters?: number;
    geolocationEnabled?: boolean;
    qrRotationSeconds?: number;
    lowAttendanceThreshold?: number;
  },
) {
  const current = await getOrCreateAppSettings();
  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.applicationSetting.update({
      where: { id: 'default' },
      data: {
        ...input,
        updatedByUserId: actor.userId,
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: 'MANAGEMENT',
        actorErpId: actor.erpId,
        action: 'SETTINGS_UPDATE',
        targetType: 'ApplicationSetting',
        targetId: 'default',
        previousState: current,
        newState: next,
        ipAddress: actor.ipAddress,
      },
      tx,
    );

    return next;
  });

  return updated;
}
