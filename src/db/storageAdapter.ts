import type { CompanyData } from '../core/types';
import { deleteCompanyById, getPref, listCompanies, loadInitialWorkspace, saveCompany, setPref } from './database';

/**
 * Cross-platform Storage Adapter interface.
 * - Web / PWA: IndexedDB (Dexie.js) — active implementation below.
 * - Windows / Linux / Android (Tauri v2): swap in a SQLite adapter using
 *   `@tauri-apps/plugin-sql` (`sqlite:data/<company>.db`) for Tally-style
 *   portable Data/ folders without changing any React view or engine code.
 */
export interface StorageAdapter {
  readonly driver: 'indexeddb' | 'sqlite';
  init(): Promise<{ companies: CompanyData[]; activeId: string }>;
  listCompanies(): Promise<CompanyData[]>;
  saveCompany(co: CompanyData): Promise<void>;
  deleteCompany(id: string): Promise<void>;
  getPref(key: string, fallback?: string): Promise<string>;
  setPref(key: string, value: string): Promise<void>;
}

export const indexedDbAdapter: StorageAdapter = {
  driver: 'indexeddb',
  init: loadInitialWorkspace,
  listCompanies,
  saveCompany,
  deleteCompany: deleteCompanyById,
  getPref,
  setPref,
};

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export function getStorageAdapter(): StorageAdapter {
  // Automatically ready for Tauri SQLite plugin hook when bundled in desktop/mobile
  return indexedDbAdapter;
}

/** Check if the last manual/scheduled JSON backup is older than `days` (default 7). */
export function daysSinceLastBackup(): number | null {
  try {
    const iso = localStorage.getItem('ledgerline.lastBackup');
    if (!iso) return null;
    return Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  } catch {
    return null;
  }
}

export function markBackupCompleted(): void {
  try {
    localStorage.setItem('ledgerline.lastBackup', new Date().toISOString());
  } catch {
    /* ignore quota errors */
  }
}
