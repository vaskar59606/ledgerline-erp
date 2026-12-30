import Dexie, { type Table } from 'dexie';
import type { CompanyData } from '../core/types';
import { createSampleCompany } from '../core/templates';

interface PrefRow {
  key: string;
  value: string;
}

class LedgerlineDB extends Dexie {
  companies!: Table<CompanyData, string>;
  prefs!: Table<PrefRow, string>;

  constructor() {
    super('LedgerlineERP_v2');
    this.version(1).stores({
      companies: 'id, updatedAt',
      prefs: 'key',
    });
  }
}

export const db = new LedgerlineDB();

export async function listCompanies(): Promise<CompanyData[]> {
  const all = await db.companies.toArray();
  return all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function loadInitialWorkspace(): Promise<{ companies: CompanyData[]; activeId: string }> {
  let companies = await listCompanies();
  if (!companies.length) {
    const sample = createSampleCompany();
    await db.companies.put(sample);
    await db.prefs.put({ key: 'activeCompanyId', value: sample.id });
    companies = [sample];
  }
  const activePref = await db.prefs.get('activeCompanyId');
  const activeId =
    activePref && companies.some((c) => c.id === activePref.value) ? activePref.value : companies[0].id;
  return { companies, activeId };
}

export async function saveCompany(co: CompanyData): Promise<void> {
  const stamped: CompanyData = { ...co, updatedAt: new Date().toISOString() };
  await db.companies.put(stamped);
}

export async function deleteCompanyById(id: string): Promise<void> {
  await db.companies.delete(id);
}

export async function getPref(key: string, fallback = ''): Promise<string> {
  const row = await db.prefs.get(key);
  return row ? row.value : fallback;
}

export async function setPref(key: string, value: string): Promise<void> {
  await db.prefs.put({ key, value });
}

export function validateCompanyBackup(o: unknown): o is CompanyData {
  if (!o || typeof o !== 'object') return false;
  const c = o as Partial<CompanyData>;
  return Boolean(
    c.co && typeof c.co.name === 'string' &&
    Array.isArray(c.acc) && Array.isArray(c.vch) &&
    Array.isArray(c.items) && Array.isArray(c.emp)
  );
}
