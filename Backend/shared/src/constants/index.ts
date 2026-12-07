export const USER_ROLES = {
  STUDENT: 'STUDENT',
  TEACHER: 'TEACHER',
  MANAGEMENT: 'MANAGEMENT',
} as const;

export type UserRole = (typeof USER_ROLES)[keyof typeof USER_ROLES];

export const SESSION_STATUSES = {
  ACTIVE: 'ACTIVE',
  CLOSED: 'CLOSED',
  FINALIZED: 'FINALIZED',
} as const;

export type SessionStatus = (typeof SESSION_STATUSES)[keyof typeof SESSION_STATUSES];

export const ROSTER_STATUSES = {
  PENDING: 'PENDING',
  PRESENT: 'PRESENT',
  ABSENT: 'ABSENT',
  EXCUSED: 'EXCUSED',
} as const;

export type RosterStatus = (typeof ROSTER_STATUSES)[keyof typeof ROSTER_STATUSES];

export const ATTENDANCE_STATUSES = {
  PRESENT: 'PRESENT',
  ABSENT: 'ABSENT',
  EXCUSED: 'EXCUSED',
} as const;

export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[keyof typeof ATTENDANCE_STATUSES];

export const MARK_METHODS = {
  QR: 'QR',
  MANUAL: 'MANUAL',
  AUTO_FINALIZE: 'AUTO_FINALIZE',
  ADMIN_CORRECTION: 'ADMIN_CORRECTION',
} as const;

export type MarkMethod = (typeof MARK_METHODS)[keyof typeof MARK_METHODS];

export const DEFAULT_QR_ROTATION_SECONDS = 15;
export const DEFAULT_LOW_ATTENDANCE_THRESHOLD = 75;
export const SESSION_COOKIE_NAME = 'flashcheck_sid';

export const SOCKET_EVENTS = {
  JOIN_SESSION: 'session:join',
  LEAVE_SESSION: 'session:leave',
  QR_ROTATED: 'session:qr_rotated',
  ROSTER_UPDATED: 'session:roster_updated',
  ATTENDANCE_RECORDED: 'session:attendance_recorded',
  SESSION_CLOSED: 'session:closed',
  SESSION_FINALIZED: 'session:finalized',
  NOTIFICATION_NEW: 'notification:new',
} as const;

export const QR_SCAN_ERROR_CODES = {
  EXPIRED_QR: 'EXPIRED_QR',
  INVALID_QR: 'INVALID_QR',
  ALREADY_MARKED: 'ALREADY_MARKED',
  UNAUTHORIZED_SESSION: 'UNAUTHORIZED_SESSION',
  SESSION_CLOSED: 'SESSION_CLOSED',
  LOCATION_FAILED: 'LOCATION_FAILED',
  LOCATION_REQUIRED: 'LOCATION_REQUIRED',
  ACCOUNT_INACTIVE: 'ACCOUNT_INACTIVE',
} as const;

export type QrScanErrorCode = (typeof QR_SCAN_ERROR_CODES)[keyof typeof QR_SCAN_ERROR_CODES];
