import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  History,
  Plus,
  Power,
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import { StatusChip } from '../../components/common/StatusChip';
import { WorkspaceLayout } from '../../layouts/WorkspaceLayout';
import { ApiError, apiFetch } from '../../services/api';
import { MANAGEMENT_NAV_ITEMS, MANAGEMENT_PROFILE_ROUTE } from './managementNav';

interface StudentRow {
  id: string;
  userId: string;
  erpId: string;
  email: string;
  fullName: string;
  rollNumber: string | null;
  phone: string | null;
  isActive: boolean;
  classId: string;
  classCode: string;
  className: string;
  divisionId: string;
  divisionName: string;
  subjects: Array<{ enrollmentId: string; subjectId: string; code: string; name: string }>;
  attendanceSummary: { present: number; total: number; percentage: number };
}

interface TeacherRow {
  id: string;
  userId: string;
  erpId: string;
  email: string;
  fullName: string;
  department: string;
  designation: string;
  isActive: boolean;
  sessionsConducted: number;
  assignments: Array<{
    id: string;
    classCode: string;
    divisionName: string;
    subjectCode: string;
    subjectName: string;
  }>;
}

interface AcademicsResponse {
  classes: Array<{
    id: string;
    code: string;
    name: string;
    department: string;
    semester: string;
    isActive: boolean;
    studentCount: number;
    divisions: Array<{ id: string; name: string; code: string }>;
  }>;
  divisions: Array<{
    id: string;
    name: string;
    code: string;
    classId: string;
    classCode: string;
    className: string;
    studentCount: number;
  }>;
  subjects: Array<{
    id: string;
    code: string;
    name: string;
    department: string;
    credits: number;
    isActive: boolean;
  }>;
  enrollments: Array<{
    id: string;
    studentErpId: string;
    studentName: string;
    subjectCode: string;
    subjectName: string;
    className: string;
    divisionName: string;
    isActive: boolean;
  }>;
  assignments: Array<{
    id: string;
    teacherErpId: string;
    teacherName: string;
    classCode: string;
    divisionName: string;
    subjectCode: string;
    subjectName: string;
    isActive: boolean;
  }>;
}

export function ManagementDirectoryPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'students' | 'teachers' | 'academics'>('students');
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [formErr, setFormErr] = useState<string | null>(null);

  // Student create modal
  const [showAddStudent, setShowAddStudent] = useState(false);
  const [stuForm, setStuForm] = useState({
    erpId: '',
    email: '',
    fullName: '',
    password: '',
    classId: '',
    divisionId: '',
    rollNumber: '',
    subjectIds: [] as string[],
  });

  // Student history modal
  const [historyStudentId, setHistoryStudentId] = useState<string | null>(null);

  // Teacher create modal
  const [showAddTeacher, setShowAddTeacher] = useState(false);
  const [teaForm, setTeaForm] = useState({
    erpId: '',
    email: '',
    fullName: '',
    password: '',
    department: 'Computer Science',
    designation: 'Assistant Professor',
  });

  // Academic creation forms
  const [classForm, setClassForm] = useState({ code: '', name: '', department: '', semester: 'Sem IV' });
  const [divForm, setDivForm] = useState({ classId: '', name: '', code: '' });
  const [subjForm, setSubjForm] = useState({ code: '', name: '', department: '', credits: 4 });
  const [enrollForm, setEnrollForm] = useState({ studentId: '', subjectId: '' });
  const [assignForm, setAssignForm] = useState({
    teacherId: '',
    classId: '',
    divisionId: '',
    subjectId: '',
  });

  const stuParams = new URLSearchParams();
  if (search.trim()) stuParams.set('search', search.trim());
  if (classFilter) stuParams.set('classId', classFilter);

  const { data: studentsData } = useQuery({
    queryKey: ['mgmt-students', search, classFilter],
    queryFn: () =>
      apiFetch<{ students: StudentRow[] }>(
        `/api/management/students${stuParams.toString() ? `?${stuParams.toString()}` : ''}`,
      ),
  });

  const { data: teachersData } = useQuery({
    queryKey: ['mgmt-teachers', search],
    queryFn: () =>
      apiFetch<{ teachers: TeacherRow[] }>(
        `/api/management/teachers${search.trim() ? `?search=${encodeURIComponent(search.trim())}` : ''}`,
      ),
  });

  const { data: academics } = useQuery({
    queryKey: ['mgmt-academics'],
    queryFn: () => apiFetch<AcademicsResponse>('/api/management/academics'),
  });

  const { data: studentHistory } = useQuery({
    queryKey: ['mgmt-student-history', historyStudentId],
    enabled: Boolean(historyStudentId),
    queryFn: () =>
      apiFetch<{
        student: { erpId: string; fullName: string; className: string; divisionName: string };
        summary: { percentage: number; present: number; absent: number; total: number };
        records: Array<{
          id: string;
          sessionCode: string;
          subjectCode: string;
          subjectName: string;
          status: string;
          sessionDate: string;
        }>;
      }>(`/api/management/students/${historyStudentId}/history`),
  });

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['mgmt-students'] });
    void queryClient.invalidateQueries({ queryKey: ['mgmt-teachers'] });
    void queryClient.invalidateQueries({ queryKey: ['mgmt-academics'] });
    void queryClient.invalidateQueries({ queryKey: ['management-dashboard'] });
  };

  const toggleUserStatusMutation = useMutation({
    mutationFn: (payload: { userId: string; isActive: boolean }) =>
      apiFetch(`/api/management/users/${payload.userId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          isActive: payload.isActive,
          reason: payload.isActive ? 'Reactivated by management' : 'Deactivated by management',
        }),
      }),
    onSuccess: invalidateAll,
  });

  const createStudentMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/management/students', {
        method: 'POST',
        body: JSON.stringify(stuForm),
      }),
    onSuccess: () => {
      setShowAddStudent(false);
      setStuForm({
        erpId: '',
        email: '',
        fullName: '',
        password: '',
        classId: '',
        divisionId: '',
        rollNumber: '',
        subjectIds: [],
      });
      setFormErr(null);
      invalidateAll();
    },
    onError: (err) => setFormErr(err instanceof ApiError ? err.message : 'Failed to create student'),
  });

  const createTeacherMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/management/teachers', {
        method: 'POST',
        body: JSON.stringify(teaForm),
      }),
    onSuccess: () => {
      setShowAddTeacher(false);
      setTeaForm({
        erpId: '',
        email: '',
        fullName: '',
        password: '',
        department: 'Computer Science',
        designation: 'Assistant Professor',
      });
      setFormErr(null);
      invalidateAll();
    },
    onError: (err) => setFormErr(err instanceof ApiError ? err.message : 'Failed to create teacher'),
  });

  const createAcademicMutation = useMutation({
    mutationFn: (req: { url: string; body: unknown }) =>
      apiFetch(req.url, { method: 'POST', body: JSON.stringify(req.body) }),
    onSuccess: () => {
      setFormErr(null);
      invalidateAll();
    },
    onError: (err) => setFormErr(err instanceof ApiError ? err.message : 'Academic update failed'),
  });

  const selectedStudentClass = academics?.classes.find((c) => c.id === stuForm.classId);
  const selectedAssignClass = academics?.classes.find((c) => c.id === assignForm.classId);

  return (
    <WorkspaceLayout
      roleTitle="Smart Attendance"
      brandIcon="shield"
      navItems={MANAGEMENT_NAV_ITEMS}
      profileRoute={MANAGEMENT_PROFILE_ROUTE}
      headerTitle={
        <h1 className="font-headline-md text-headline-md text-on-surface">
          Students, Faculty &amp; Academics
        </h1>
      }
    >
      <div className="space-y-space-lg">
        {/* Top Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg bg-surface-container-low p-1 border border-outline-variant/20">
            {(
              [
                ['students', 'Students'],
                ['teachers', 'Teachers'],
                ['academics', 'Academic Structure'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setTab(k);
                  setFormErr(null);
                }}
                className={`px-4 py-2 rounded-md font-label-md text-sm transition-all ${
                  tab === k
                    ? 'bg-primary-container text-on-primary-container font-semibold'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {tab !== 'academics' && (
              <div className="relative w-64">
                <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, ERP ID, email..."
                  className="w-full h-10 pl-9 pr-3 rounded-lg bg-surface-container-low border border-outline-variant/30 text-sm text-on-surface"
                />
              </div>
            )}

            {tab === 'students' && (
              <>
                <select
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  className="h-10 rounded-lg bg-surface-container-low border border-outline-variant/30 text-sm text-on-surface"
                >
                  <option value="">All Classes</option>
                  {academics?.classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setFormErr(null);
                    setShowAddStudent(true);
                  }}
                  className="inline-flex items-center gap-2 px-4 h-10 rounded-lg bg-primary-container text-on-primary-container font-label-lg font-semibold"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Add Student</span>
                </button>
              </>
            )}

            {tab === 'teachers' && (
              <button
                type="button"
                onClick={() => {
                  setFormErr(null);
                  setShowAddTeacher(true);
                }}
                className="inline-flex items-center gap-2 px-4 h-10 rounded-lg bg-primary-container text-on-primary-container font-label-lg font-semibold"
              >
                <UserPlus className="w-4 h-4" />
                <span>Add Teacher</span>
              </button>
            )}
          </div>
        </div>

        {/* STUDENTS TAB */}
        {tab === 'students' && (
          <div className="rounded-xl bg-surface-container-low border border-outline-variant/20 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-container border-b border-outline-variant/20 font-label-md text-on-surface-variant">
                  <tr>
                    <th className="px-4 py-3">ERP ID</th>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Class &amp; Division</th>
                    <th className="px-4 py-3">Enrolled Subjects</th>
                    <th className="px-4 py-3">Attendance</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/15 text-sm">
                  {(studentsData?.students ?? []).map((stu) => (
                    <tr key={stu.id} className="hover:bg-surface-container/40">
                      <td className="px-4 py-3 font-mono-data text-primary">{stu.erpId}</td>
                      <td className="px-4 py-3">
                        <div className="text-on-surface font-medium">{stu.fullName}</div>
                        <div className="text-xs text-on-surface-variant">{stu.email}</div>
                      </td>
                      <td className="px-4 py-3 text-on-surface">
                        {stu.classCode} • {stu.divisionName}
                      </td>
                      <td className="px-4 py-3 text-xs text-on-surface-variant">
                        {stu.subjects.map((sub) => sub.code).join(', ') || 'None'}
                      </td>
                      <td className="px-4 py-3 font-mono-data text-on-surface tabular-nums">
                        {stu.attendanceSummary.percentage}% ({stu.attendanceSummary.present}/
                        {stu.attendanceSummary.total})
                      </td>
                      <td className="px-4 py-3">
                        <StatusChip
                          label={stu.isActive ? 'ACTIVE' : 'INACTIVE'}
                          tone={stu.isActive ? 'success' : 'danger'}
                        />
                      </td>
                      <td className="px-4 py-3 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => setHistoryStudentId(stu.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-outline-variant/30 text-on-surface hover:border-primary/40"
                        >
                          <History className="w-3.5 h-3.5" />
                          <span>History</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            toggleUserStatusMutation.mutate({
                              userId: stu.userId,
                              isActive: !stu.isActive,
                            })
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs ${
                            stu.isActive
                              ? 'border-error/40 text-error hover:bg-error-container/20'
                              : 'border-secondary/40 text-secondary hover:bg-secondary/10'
                          }`}
                        >
                          <Power className="w-3.5 h-3.5" />
                          <span>{stu.isActive ? 'Deactivate' : 'Activate'}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TEACHERS TAB */}
        {tab === 'teachers' && (
          <div className="rounded-xl bg-surface-container-low border border-outline-variant/20 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-container border-b border-outline-variant/20 font-label-md text-on-surface-variant">
                  <tr>
                    <th className="px-4 py-3">ERP ID</th>
                    <th className="px-4 py-3">Faculty</th>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3">Assignments</th>
                    <th className="px-4 py-3">Sessions</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/15 text-sm">
                  {(teachersData?.teachers ?? []).map((t) => (
                    <tr key={t.id} className="hover:bg-surface-container/40">
                      <td className="px-4 py-3 font-mono-data text-primary">{t.erpId}</td>
                      <td className="px-4 py-3">
                        <div className="text-on-surface font-medium">{t.fullName}</div>
                        <div className="text-xs text-on-surface-variant">{t.email}</div>
                      </td>
                      <td className="px-4 py-3 text-on-surface">
                        <div>{t.department}</div>
                        <div className="text-xs text-on-surface-variant">{t.designation}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-on-surface-variant">
                        {t.assignments
                          .map((a) => `${a.subjectCode} (${a.classCode} ${a.divisionName})`)
                          .join(', ') || 'No assignments'}
                      </td>
                      <td className="px-4 py-3 font-mono-data text-on-surface">
                        {t.sessionsConducted}
                      </td>
                      <td className="px-4 py-3">
                        <StatusChip
                          label={t.isActive ? 'ACTIVE' : 'INACTIVE'}
                          tone={t.isActive ? 'success' : 'danger'}
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            toggleUserStatusMutation.mutate({
                              userId: t.userId,
                              isActive: !t.isActive,
                            })
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs ${
                            t.isActive
                              ? 'border-error/40 text-error hover:bg-error-container/20'
                              : 'border-secondary/40 text-secondary hover:bg-secondary/10'
                          }`}
                        >
                          <Power className="w-3.5 h-3.5" />
                          <span>{t.isActive ? 'Deactivate' : 'Activate'}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ACADEMICS TAB */}
        {tab === 'academics' && academics && (
          <div className="space-y-space-lg">
            {formErr && (
              <div className="p-3 rounded-lg bg-error-container/25 border border-error/40 text-error text-sm">
                {formErr}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-gutter">
              {/* Create Class */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  createAcademicMutation.mutate({
                    url: '/api/management/academics/classes',
                    body: classForm,
                  });
                }}
                className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-4 space-y-3"
              >
                <h3 className="font-headline-sm text-sm text-on-surface flex items-center gap-2">
                  <Plus className="w-4 h-4 text-primary" /> Create Class
                </h3>
                <input
                  required
                  placeholder="Code (e.g. ECE-IV)"
                  value={classForm.code}
                  onChange={(e) => setClassForm({ ...classForm, code: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
                />
                <input
                  required
                  placeholder="Class Name"
                  value={classForm.name}
                  onChange={(e) => setClassForm({ ...classForm, name: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    placeholder="Department"
                    value={classForm.department}
                    onChange={(e) => setClassForm({ ...classForm, department: e.target.value })}
                    className="h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
                  />
                  <input
                    required
                    placeholder="Semester"
                    value={classForm.semester}
                    onChange={(e) => setClassForm({ ...classForm, semester: e.target.value })}
                    className="h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2 rounded-lg bg-primary-container text-on-primary-container font-semibold text-sm"
                >
                  Save Class
                </button>
              </form>

              {/* Create Division */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  createAcademicMutation.mutate({
                    url: '/api/management/academics/divisions',
                    body: divForm,
                  });
                }}
                className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-4 space-y-3"
              >
                <h3 className="font-headline-sm text-sm text-on-surface flex items-center gap-2">
                  <Plus className="w-4 h-4 text-primary" /> Create Division
                </h3>
                <select
                  required
                  value={divForm.classId}
                  onChange={(e) => setDivForm({ ...divForm, classId: e.target.value })}
                  className="w-full h-9 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
                >
                  <option value="">Select Class...</option>
                  {academics.classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
                <input
                  required
                  placeholder="Division Name (e.g. Div C)"
                  value={divForm.name}
                  onChange={(e) => setDivForm({ ...divForm, name: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
                />
                <input
                  required
                  placeholder="Code (e.g. C)"
                  value={divForm.code}
                  onChange={(e) => setDivForm({ ...divForm, code: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
                />
                <button
                  type="submit"
                  className="w-full py-2 rounded-lg bg-primary-container text-on-primary-container font-semibold text-sm"
                >
                  Save Division
                </button>
              </form>

              {/* Create Subject */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  createAcademicMutation.mutate({
                    url: '/api/management/academics/subjects',
                    body: subjForm,
                  });
                }}
                className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-4 space-y-3"
              >
                <h3 className="font-headline-sm text-sm text-on-surface flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-secondary" /> Create Subject
                </h3>
                <input
                  required
                  placeholder="Code (e.g. CS-401)"
                  value={subjForm.code}
                  onChange={(e) => setSubjForm({ ...subjForm, code: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
                />
                <input
                  required
                  placeholder="Subject Name"
                  value={subjForm.name}
                  onChange={(e) => setSubjForm({ ...subjForm, name: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    placeholder="Department"
                    value={subjForm.department}
                    onChange={(e) => setSubjForm({ ...subjForm, department: e.target.value })}
                    className="h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
                  />
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={subjForm.credits}
                    onChange={(e) => setSubjForm({ ...subjForm, credits: Number(e.target.value) })}
                    className="h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2 rounded-lg bg-primary-container text-on-primary-container font-semibold text-sm"
                >
                  Save Subject
                </button>
              </form>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter">
              {/* Enroll Student in Subject */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  createAcademicMutation.mutate({
                    url: '/api/management/academics/enrollments',
                    body: enrollForm,
                  });
                }}
                className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-4 space-y-3"
              >
                <h3 className="font-headline-sm text-sm text-on-surface">
                  Enroll Student in Subject ({academics.enrollments.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    required
                    value={enrollForm.studentId}
                    onChange={(e) => setEnrollForm({ ...enrollForm, studentId: e.target.value })}
                    className="h-9 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
                  >
                    <option value="">Select Student...</option>
                    {(studentsData?.students ?? []).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.erpId} — {s.fullName}
                      </option>
                    ))}
                  </select>
                  <select
                    required
                    value={enrollForm.subjectId}
                    onChange={(e) => setEnrollForm({ ...enrollForm, subjectId: e.target.value })}
                    className="h-9 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
                  >
                    <option value="">Select Subject...</option>
                    {academics.subjects.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.code} — {sub.name}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-primary-container text-on-primary-container font-semibold text-sm"
                >
                  Assign Enrollment
                </button>
              </form>

              {/* Assign Teacher */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  createAcademicMutation.mutate({
                    url: '/api/management/academics/assignments',
                    body: assignForm,
                  });
                }}
                className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-4 space-y-3"
              >
                <h3 className="font-headline-sm text-sm text-on-surface">
                  Create Teaching Assignment ({academics.assignments.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    required
                    value={assignForm.teacherId}
                    onChange={(e) => setAssignForm({ ...assignForm, teacherId: e.target.value })}
                    className="h-9 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
                  >
                    <option value="">Select Teacher...</option>
                    {(teachersData?.teachers ?? []).map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.erpId} — {t.fullName}
                      </option>
                    ))}
                  </select>
                  <select
                    required
                    value={assignForm.subjectId}
                    onChange={(e) => setAssignForm({ ...assignForm, subjectId: e.target.value })}
                    className="h-9 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
                  >
                    <option value="">Select Subject...</option>
                    {academics.subjects.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.code} — {sub.name}
                      </option>
                    ))}
                  </select>
                  <select
                    required
                    value={assignForm.classId}
                    onChange={(e) =>
                      setAssignForm({ ...assignForm, classId: e.target.value, divisionId: '' })
                    }
                    className="h-9 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
                  >
                    <option value="">Select Class...</option>
                    {academics.classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                  <select
                    required
                    value={assignForm.divisionId}
                    onChange={(e) => setAssignForm({ ...assignForm, divisionId: e.target.value })}
                    className="h-9 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
                  >
                    <option value="">Select Division...</option>
                    {(selectedAssignClass?.divisions ?? []).map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-primary-container text-on-primary-container font-semibold text-sm"
                >
                  Create Assignment
                </button>
              </form>
            </div>
          </div>
        )}
      </div>

      {/* Add Student Modal */}
      {showAddStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <div className="max-w-lg w-full rounded-xl bg-surface-container-low border border-outline-variant/30 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-headline-sm text-on-surface">Create Student Account</h3>
              <button type="button" onClick={() => setShowAddStudent(false)}>
                <X className="w-4 h-4 text-on-surface-variant" />
              </button>
            </div>
            {formErr && (
              <div className="p-2.5 rounded-lg bg-error-container/25 border border-error/40 text-error text-sm">
                {formErr}
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createStudentMutation.mutate();
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  placeholder="ERP ID (e.g. 2026CS199)"
                  value={stuForm.erpId}
                  onChange={(e) => setStuForm({ ...stuForm, erpId: e.target.value })}
                  className="h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
                />
                <input
                  placeholder="Roll Number"
                  value={stuForm.rollNumber}
                  onChange={(e) => setStuForm({ ...stuForm, rollNumber: e.target.value })}
                  className="h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
                />
              </div>
              <input
                required
                placeholder="Full Name"
                value={stuForm.fullName}
                onChange={(e) => setStuForm({ ...stuForm, fullName: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
              />
              <input
                required
                type="email"
                placeholder="Institutional Email"
                value={stuForm.email}
                onChange={(e) => setStuForm({ ...stuForm, email: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
              />
              <input
                required
                type="password"
                minLength={8}
                placeholder="Initial Password (min 8 chars)"
                value={stuForm.password}
                onChange={(e) => setStuForm({ ...stuForm, password: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  required
                  value={stuForm.classId}
                  onChange={(e) =>
                    setStuForm({ ...stuForm, classId: e.target.value, divisionId: '' })
                  }
                  className="h-9 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
                >
                  <option value="">Select Class...</option>
                  {academics?.classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
                <select
                  required
                  value={stuForm.divisionId}
                  onChange={(e) => setStuForm({ ...stuForm, divisionId: e.target.value })}
                  className="h-9 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
                >
                  <option value="">Select Division...</option>
                  {(selectedStudentClass?.divisions ?? []).map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddStudent(false)}
                  className="px-4 py-2 rounded-lg border border-outline-variant/30 text-on-surface-variant"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createStudentMutation.isPending}
                  className="px-4 py-2 rounded-lg bg-primary-container text-on-primary-container font-semibold"
                >
                  {createStudentMutation.isPending ? 'Creating...' : 'Create Student'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Teacher Modal */}
      {showAddTeacher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <div className="max-w-lg w-full rounded-xl bg-surface-container-low border border-outline-variant/30 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-headline-sm text-on-surface">Create Teacher Account</h3>
              <button type="button" onClick={() => setShowAddTeacher(false)}>
                <X className="w-4 h-4 text-on-surface-variant" />
              </button>
            </div>
            {formErr && (
              <div className="p-2.5 rounded-lg bg-error-container/25 border border-error/40 text-error text-sm">
                {formErr}
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createTeacherMutation.mutate();
              }}
              className="space-y-3"
            >
              <input
                required
                placeholder="Faculty ERP ID (e.g. FAC-2026-0199)"
                value={teaForm.erpId}
                onChange={(e) => setTeaForm({ ...teaForm, erpId: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
              />
              <input
                required
                placeholder="Full Name"
                value={teaForm.fullName}
                onChange={(e) => setTeaForm({ ...teaForm, fullName: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
              />
              <input
                required
                type="email"
                placeholder="Institutional Email"
                value={teaForm.email}
                onChange={(e) => setTeaForm({ ...teaForm, email: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
              />
              <input
                required
                type="password"
                minLength={8}
                placeholder="Initial Password (min 8 chars)"
                value={teaForm.password}
                onChange={(e) => setTeaForm({ ...teaForm, password: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  placeholder="Department"
                  value={teaForm.department}
                  onChange={(e) => setTeaForm({ ...teaForm, department: e.target.value })}
                  className="h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
                />
                <input
                  required
                  placeholder="Designation"
                  value={teaForm.designation}
                  onChange={(e) => setTeaForm({ ...teaForm, designation: e.target.value })}
                  className="h-9 px-3 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-sm text-on-surface"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddTeacher(false)}
                  className="px-4 py-2 rounded-lg border border-outline-variant/30 text-on-surface-variant"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createTeacherMutation.isPending}
                  className="px-4 py-2 rounded-lg bg-primary-container text-on-primary-container font-semibold"
                >
                  {createTeacherMutation.isPending ? 'Creating...' : 'Create Teacher'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Student Attendance History Modal */}
      {historyStudentId && studentHistory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <div className="max-w-xl w-full rounded-xl bg-surface-container-low border border-outline-variant/30 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-headline-sm text-on-surface">
                  {studentHistory.student.fullName} ({studentHistory.student.erpId})
                </h3>
                <p className="text-xs text-on-surface-variant">
                  {studentHistory.student.className} • {studentHistory.student.divisionName} —{' '}
                  {studentHistory.summary.percentage}% ({studentHistory.summary.present}/
                  {studentHistory.summary.total})
                </p>
              </div>
              <button type="button" onClick={() => setHistoryStudentId(null)}>
                <X className="w-4 h-4 text-on-surface-variant" />
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto divide-y divide-outline-variant/15 border border-outline-variant/20 rounded-lg">
              {studentHistory.records.map((r) => (
                <div key={r.id} className="px-3 py-2 flex items-center justify-between text-sm">
                  <div>
                    <div className="text-on-surface">
                      {r.subjectCode} — {r.subjectName}
                    </div>
                    <div className="font-mono-data text-xs text-on-surface-variant">
                      {r.sessionCode} • {new Date(r.sessionDate).toLocaleDateString()}
                    </div>
                  </div>
                  <StatusChip
                    label={r.status}
                    tone={r.status === 'ABSENT' ? 'danger' : 'success'}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </WorkspaceLayout>
  );
}
