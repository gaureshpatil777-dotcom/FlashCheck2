import type {
  AttendanceStatus,
  MarkMethod,
  RosterStatus,
  SessionStatus,
  UserRole,
} from '../constants/index.js';

export interface AuthUserDTO {
  id: string;
  erpId: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  avatarUrl: string | null;
  studentProfile?: {
    id: string;
    classId: string;
    className: string;
    classCode: string;
    divisionId: string;
    divisionName: string;
    rollNumber: string | null;
    semester: string;
  } | null;
  teacherProfile?: {
    id: string;
    department: string;
    designation: string;
  } | null;
}

export interface QrTokenPayloadDTO {
  sessionId: string;
  sessionCode: string;
  token: string;
  tokenId: string;
  issuedAt: string;
  expiresAt: string;
  rotationSeconds: number;
  qrDataUrl?: string;
}

export interface RosterItemDTO {
  id: string;
  studentId: string;
  erpId: string;
  fullName: string;
  rollNumber: string | null;
  status: RosterStatus;
  markedMethod: MarkMethod | null;
  markedAt: string | null;
  overrideReason: string | null;
}

export interface SessionSummaryDTO {
  id: string;
  sessionCode: string;
  status: SessionStatus;
  room: string | null;
  qrRotationIntervalSec: number;
  startedAt: string;
  closedAt: string | null;
  finalizedAt: string | null;
  classInfo: {
    id: string;
    code: string;
    name: string;
    semester: string;
  };
  divisionInfo: {
    id: string;
    name: string;
    code: string;
  };
  subjectInfo: {
    id: string;
    code: string;
    name: string;
  };
  teacherInfo: {
    id: string;
    fullName: string;
    erpId: string;
  };
  counts: {
    total: number;
    present: number;
    pending: number;
    absent: number;
    excused: number;
    attendancePercentage: number;
  };
}

export interface ActivityFeedItemDTO {
  id: string;
  studentId: string;
  erpId: string;
  fullName: string;
  status: AttendanceStatus | RosterStatus;
  method: MarkMethod;
  timestamp: string;
  note: string | null;
}

export interface AppSettingsDTO {
  id: string;
  institutionName: string;
  campusLatitude: number;
  campusLongitude: number;
  permittedRadiusMeters: number;
  geolocationEnabled: boolean;
  qrRotationSeconds: number;
  lowAttendanceThreshold: number;
  updatedAt: string;
}

export interface NotificationDTO {
  id: string;
  title: string;
  message: string;
  type: 'INFO' | 'SUCCESS' | 'WARNING' | 'ALERT';
  isRead: boolean;
  createdAt: string;
}

export interface HealthResponseDTO {
  status: 'ok';
  service: string;
  version: string;
  database: 'connected' | 'disconnected';
  timestamp: string;
}
