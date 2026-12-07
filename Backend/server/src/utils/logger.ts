import fs from 'node:fs';
import path from 'node:path';
import { STORAGE_PATHS, env } from '../config/env.js';

type LogLevel = 'INFO' | 'WARN' | 'ERROR';

const logFilePath = path.join(STORAGE_PATHS.logs, 'app.log');

function writeLog(level: LogLevel, message: string, meta?: Record<string, unknown>): void {
  const timestamp = new Date().toISOString();
  const entry = {
    timestamp,
    level,
    message,
    ...(meta ? { meta } : {}),
  };

  const line = JSON.stringify(entry);
  if (!env.isTest) {
    if (level === 'ERROR') {
      console.error(`[${timestamp}] ${level}: ${message}`, meta ?? '');
    } else {
      console.log(`[${timestamp}] ${level}: ${message}`, meta ?? '');
    }
  }

  // Write local file logs only in non-Render local development
  if (!env.isRender && !env.isProduction) {
    try {
      fs.appendFileSync(logFilePath, `${line}\n`, 'utf8');
    } catch {
      // Avoid crashing request handlers if local log append fails
    }
  }
}

export const logger = {
  info: (message: string, meta?: Record<string, unknown>) => writeLog('INFO', message, meta),
  warn: (message: string, meta?: Record<string, unknown>) => writeLog('WARN', message, meta),
  error: (message: string, meta?: Record<string, unknown>) => writeLog('ERROR', message, meta),
};
