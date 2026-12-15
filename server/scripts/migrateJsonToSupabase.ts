/**
 * One-Time Idempotent Migration Script: data/database.json -> Supabase PostgreSQL
 * -------------------------------------------------------------------------------
 * Usage (after configuring SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_USER_ID):
 *   npx tsx server/scripts/migrateJsonToSupabase.ts
 *
 * Safe to re-run: uses UPSERT on primary keys so no duplicate rows are created.
 * Does NOT delete or alter data/database.json.
 */
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { getSupabaseAdmin } from '../services/supabaseClient.js';
import {
  mapSearchToRow,
  mapBusinessToRow,
  mapLeadToRow,
  mapExcelLeadToRow,
  mapReminderToRow,
  mapAppointmentToRow
} from '../services/supabaseRepository.js';

dotenv.config();

export function buildMigrationPayloads(raw: any, adminUserId: string) {
  const searches = (Object.values(raw.searches || {}) as any[]).map(s => mapSearchToRow(s, adminUserId));
  const businesses = (Object.values(raw.businesses || {}) as any[]).map(b => mapBusinessToRow(b, adminUserId));
  const leads = (Object.values(raw.leads || {}) as any[]).map(l => mapLeadToRow(l, adminUserId));
  const deletedLeads = (Object.values(raw.deletedLeads || {}) as any[]).map(d => ({
    id: d.id,
    user_id: adminUserId,
    payload: d,
    deleted_at: d.deletedAt || new Date().toISOString(),
    deleted_reason: d.deletedReason || null
  }));
  const excelLeads = (Object.values(raw.excelLeads || {}) as any[]).map(x => mapExcelLeadToRow(x, adminUserId));
  const reminders = (Object.values(raw.reminders || {}) as any[]).map(r => mapReminderToRow(r, adminUserId));
  const appointments = (Object.values(raw.appointments || {}) as any[]).map(a => mapAppointmentToRow(a, adminUserId));

  return {
    searches,
    businesses,
    leads,
    deletedLeads,
    excelLeads,
    reminders,
    appointments,
    settings: raw.settings || null
  };
}

async function upsertInChunks(admin: any, table: string, rows: any[], chunkSize = 200) {
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const { error } = await admin.from(table).upsert(chunk);
    if (error) throw new Error(`${table} chunk migration failed: ${error.message}`);
  }
}

export async function migrate() {
  const adminUserId = process.env.ADMIN_USER_ID;
  if (!adminUserId) {
    throw new Error('ADMIN_USER_ID env var (UUID of your admin user in Supabase Auth) is required.');
  }

  const dbPath = path.resolve(process.cwd(), 'data', 'database.json');
  if (!fs.existsSync(dbPath)) {
    throw new Error(`Local database not found at ${dbPath}`);
  }

  const raw = JSON.parse(fs.readFileSync(dbPath, 'utf-8'));
  const admin = getSupabaseAdmin();
  const payloads = buildMigrationPayloads(raw, adminUserId);

  console.log(`Starting migration from ${dbPath} for admin user ${adminUserId}...`);

  // 1. Ensure admin profile role is set
  const { error: profileError } = await admin.from('profiles').upsert({
    id: adminUserId,
    email: process.env.ADMIN_EMAILS?.split(',')[0]?.trim() || null,
    role: 'admin',
    is_anonymous: false,
    updated_at: new Date().toISOString()
  });
  if (profileError) {
    throw new Error(`Admin profile upsert failed: ${profileError.message}`);
  }

  // 2. Migrate searches first (businesses reference searches.id)
  if (payloads.searches.length > 0) {
    await upsertInChunks(admin, 'searches', payloads.searches);
    console.log(`✓ Migrated ${payloads.searches.length} searches.`);
  }

  // 3. Migrate businesses
  if (payloads.businesses.length > 0) {
    await upsertInChunks(admin, 'businesses', payloads.businesses);
    console.log(`✓ Migrated ${payloads.businesses.length} businesses.`);
  }

  // 4. Migrate CRM leads
  if (payloads.leads.length > 0) {
    await upsertInChunks(admin, 'leads', payloads.leads);
    console.log(`✓ Migrated ${payloads.leads.length} leads.`);
  }

  // 5. Migrate deleted leads (Recycle Bin)
  if (payloads.deletedLeads.length > 0) {
    await upsertInChunks(admin, 'deleted_leads', payloads.deletedLeads);
    console.log(`✓ Migrated ${payloads.deletedLeads.length} deleted_leads.`);
  }

  // 6. Migrate Excel leads
  if (payloads.excelLeads.length > 0) {
    await upsertInChunks(admin, 'excel_leads', payloads.excelLeads);
    console.log(`✓ Migrated ${payloads.excelLeads.length} excel_leads.`);
  }

  // 7. Migrate reminders
  if (payloads.reminders.length > 0) {
    await upsertInChunks(admin, 'reminders', payloads.reminders);
    console.log(`✓ Migrated ${payloads.reminders.length} reminders.`);
  }

  // 8. Migrate appointments (Calendar)
  if (payloads.appointments.length > 0) {
    await upsertInChunks(admin, 'appointments', payloads.appointments);
    console.log(`✓ Migrated ${payloads.appointments.length} appointments.`);
  }

  // 9. Migrate system settings (Admin-only)
  if (payloads.settings) {
    const { error } = await admin.from('system_settings').upsert({
      id: 'default',
      settings: payloads.settings,
      updated_at: new Date().toISOString()
    });
    if (error) throw new Error(`Settings migration failed: ${error.message}`);
    console.log('✓ Migrated system settings.');
  }

  console.log('Migration complete! Local data/database.json was left untouched.');
}

// Run when invoked directly via CLI
if (process.argv[1]?.includes('migrateJsonToSupabase')) {
  migrate().catch(err => {
    console.error('Migration error:', err);
    process.exit(1);
  });
}
