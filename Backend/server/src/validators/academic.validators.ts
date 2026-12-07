import { z } from 'zod';

export const createClassSchema = z.object({
  code: z.string().trim().min(2).max(24).toUpperCase(),
  name: z.string().trim().min(2).max(120),
  department: z.string().trim().min(2).max(120),
  semester: z.string().trim().min(1).max(40),
});

export const updateClassSchema = createClassSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const createDivisionSchema = z.object({
  classId: z.string().min(1),
  name: z.string().trim().min(1).max(40),
  code: z.string().trim().min(1).max(16).toUpperCase(),
});

export const updateDivisionSchema = z.object({
  name: z.string().trim().min(1).max(40).optional(),
  code: z.string().trim().min(1).max(16).toUpperCase().optional(),
  isActive: z.boolean().optional(),
});

export const createSubjectSchema = z.object({
  code: z.string().trim().min(2).max(24).toUpperCase(),
  name: z.string().trim().min(2).max(120),
  department: z.string().trim().min(2).max(120),
  credits: z.number().int().min(1).max(12).default(4),
});

export const updateSubjectSchema = createSubjectSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const createStudentSchema = z.object({
  erpId: z.string().trim().min(3).max(40).toUpperCase(),
  email: z.string().trim().email().toLowerCase(),
  fullName: z.string().trim().min(2).max(120),
  password: z.string().min(8).max(128),
  classId: z.string().min(1),
  divisionId: z.string().min(1),
  rollNumber: z.string().trim().max(32).optional(),
  phone: z.string().trim().max(32).optional(),
  subjectIds: z.array(z.string().min(1)).optional(),
});

export const updateStudentSchema = z.object({
  erpId: z.string().trim().min(3).max(40).toUpperCase().optional(),
  email: z.string().trim().email().toLowerCase().optional(),
  fullName: z.string().trim().min(2).max(120).optional(),
  classId: z.string().min(1).optional(),
  divisionId: z.string().min(1).optional(),
  rollNumber: z.string().trim().max(32).nullable().optional(),
  phone: z.string().trim().max(32).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const createTeacherSchema = z.object({
  erpId: z.string().trim().min(3).max(40).toUpperCase(),
  email: z.string().trim().email().toLowerCase(),
  fullName: z.string().trim().min(2).max(120),
  password: z.string().min(8).max(128),
  department: z.string().trim().min(2).max(120),
  designation: z.string().trim().min(2).max(80).default('Faculty'),
  phone: z.string().trim().max(32).optional(),
});

export const updateTeacherSchema = z.object({
  erpId: z.string().trim().min(3).max(40).toUpperCase().optional(),
  email: z.string().trim().email().toLowerCase().optional(),
  fullName: z.string().trim().min(2).max(120).optional(),
  department: z.string().trim().min(2).max(120).optional(),
  designation: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().max(32).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const createEnrollmentSchema = z.object({
  studentId: z.string().min(1),
  subjectId: z.string().min(1),
});

export const createTeachingAssignmentSchema = z.object({
  teacherId: z.string().min(1),
  classId: z.string().min(1),
  divisionId: z.string().min(1),
  subjectId: z.string().min(1),
});

export const toggleUserStatusSchema = z.object({
  isActive: z.boolean(),
  reason: z.string().trim().max(300).optional(),
});
