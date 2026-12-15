import nodemailer from 'nodemailer';
import { db } from '../db.js';
import { ReminderRecord, LeadRecord, SystemSettings } from '../types.js';
import { isSupabaseConfigured, getSupabaseAdmin } from './supabaseClient.js';
import { mapReminderRow, mapLeadRow } from './supabaseRepository.js';

function useSupabaseScheduler(): boolean {
  return Boolean(isSupabaseConfigured() && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

async function fetchPendingReminders(): Promise<ReminderRecord[]> {
  if (!useSupabaseScheduler()) {
    return db.getAllReminders().filter(r => r.status === 'PENDING');
  }
  const admin = getSupabaseAdmin();
  const { data, error } = await admin
    .from('reminders')
    .select('*')
    .eq('status', 'PENDING');
  if (error) throw new Error(error.message);
  return (data || []).map(mapReminderRow);
}

async function updateReminderState(
  id: string,
  updates: Partial<ReminderRecord>
): Promise<void> {
  if (!useSupabaseScheduler()) {
    db.updateReminder(id, updates);
    return;
  }
  const admin = getSupabaseAdmin();
  const dbUpdates: Record<string, any> = {};
  if (updates.status !== undefined) {
    // Schema CHECK allows PENDING, COMPLETED, CANCELED; map EXPIRED -> CANCELED
    dbUpdates.status = updates.status === 'EXPIRED' ? 'CANCELED' : updates.status;
  }
  if (updates.emailDeliveryStatus !== undefined) dbUpdates.email_delivery_status = updates.emailDeliveryStatus;
  if (updates.emailDeliveryError !== undefined) dbUpdates.email_delivery_error = updates.emailDeliveryError;
  if (updates.emailSentAt !== undefined) dbUpdates.email_sent_at = updates.emailSentAt;
  if (updates.completedAt !== undefined) dbUpdates.completed_at = updates.completedAt;

  const { error } = await admin.from('reminders').update(dbUpdates).eq('id', id);
  if (error) {
    console.warn(`[Scheduler] Failed to persist reminder ${id} update:`, error.message);
  }
}

async function fetchLeadForReminder(leadId: string): Promise<LeadRecord | undefined> {
  if (!useSupabaseScheduler()) {
    return db.getLead(leadId);
  }
  const admin = getSupabaseAdmin();
  const { data } = await admin.from('leads').select('*').eq('id', leadId).maybeSingle();
  return data ? mapLeadRow(data) : undefined;
}

async function fetchSchedulerSettings(): Promise<Partial<SystemSettings>> {
  if (!useSupabaseScheduler()) {
    return db.getSettings();
  }
  const admin = getSupabaseAdmin();
  const { data } = await admin.from('system_settings').select('settings').eq('id', 'default').maybeSingle();
  return (data?.settings as Partial<SystemSettings>) || db.getSettings();
}

const CHECK_INTERVAL_MS = 30000; // Check every 30 seconds
const MAX_CATCHUP_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours

let schedulerTimer: NodeJS.Timeout | null = null;

export async function checkDueReminders(): Promise<void> {
  try {
    const allReminders = await fetchPendingReminders();
    const now = new Date();
    const nowTime = now.getTime();

    for (const reminder of allReminders) {
      if (reminder.status !== 'PENDING') continue;

      const dueTime = new Date(reminder.dueDateTimeIso).getTime();
      if (isNaN(dueTime)) continue;

      // Check if reminder is due
      if (dueTime <= nowTime) {
        const overdueMs = nowTime - dueTime;

        // If older than 24 hours, mark as EXPIRED (CANCELED in Supabase) to avoid flooding old notifications
        if (overdueMs > MAX_CATCHUP_WINDOW_MS) {
          console.log(`[Scheduler] Reminder "${reminder.title}" (${reminder.id}) is older than 24h. Marking as EXPIRED.`);
          await updateReminderState(reminder.id, {
            status: 'EXPIRED',
            emailDeliveryStatus: reminder.emailNotification ? 'FAILED' : 'NOT_ATTEMPTED',
            emailDeliveryError: 'Reminder expired (> 24 hours overdue before processing)'
          });
          continue;
        }

        // If emailNotification is requested and not yet sent
        if (reminder.emailNotification && reminder.emailDeliveryStatus !== 'SENT') {
          await dispatchReminderEmail(reminder);
        }
      }
    }
  } catch (err: any) {
    console.error('[Scheduler Error] Error in checkDueReminders:', err);
  }
}

async function dispatchReminderEmail(reminder: ReminderRecord): Promise<void> {
  const recipient = reminder.recipientEmail || 'devaliaizaz@gmail.com';
  const lead = await fetchLeadForReminder(reminder.leadId);

  const escapeHtml = (str: string | undefined): string => {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  };

  const safeTitle = escapeHtml(reminder.title);
  const safeCompany = escapeHtml(reminder.companyName);
  const safeContact = escapeHtml(reminder.contactName || lead?.ownerName || 'Key Contact');
  const safePhone = escapeHtml(reminder.phone || lead?.phone || 'N/A');
  const safeWebsite = escapeHtml(lead?.website || 'N/A');
  const safeDesc = escapeHtml(reminder.description || 'Follow-up as planned in SalesPulse CRM.');
  const safeType = escapeHtml(reminder.type);
  const safeTimeZone = escapeHtml(reminder.timeZone || 'Asia/Karachi');

  console.log(`\n🔔 [REMINDER TRIGGERED] Due follow-up for "${reminder.companyName}" (${reminder.title})`);
  console.log(`Target Recipient: ${recipient} | Timezone: ${safeTimeZone}`);

  const settings = await fetchSchedulerSettings();
  const smtpHost = process.env.SMTP_HOST || settings.smtpHost || 'smtp.gmail.com';
  const smtpUser = process.env.SMTP_USER || settings.smtpUser || '';
  const smtpPass = process.env.SMTP_PASS || settings.smtpPass || '';
  const smtpPort = Number(process.env.SMTP_PORT || settings.smtpPort || 465);
  const smtpSecure = process.env.SMTP_SECURE !== undefined 
    ? process.env.SMTP_SECURE === 'true' 
    : (settings.smtpSecure !== undefined ? settings.smtpSecure : smtpPort === 465);

  const hasSmtp = Boolean(smtpHost && smtpUser && smtpPass);

  if (hasSmtp) {
    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpSecure,
        auth: {
          user: smtpUser,
          pass: smtpPass
        }
      });

      const mailOptions = {
        from: `"SalesPulse CRM Reminders" <${smtpUser}>`,
        to: recipient,
        subject: `⏰ [CRM REMINDER] ${safeType}: ${safeCompany} - ${safeTitle}`,
        html: `
          <div style="font-family: Arial, sans-serif; background-color: #0b0f19; color: #f8fafc; padding: 28px; border-radius: 12px; max-width: 620px; border: 1px solid #1e293b;">
            <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid #334155; padding-bottom: 16px; margin-bottom: 20px;">
              <span style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; background-color: #2563eb; color: #ffffff; padding: 4px 10px; border-radius: 6px;">
                SalesPulse Follow-up Alert
              </span>
              <span style="font-size: 12px; color: #94a3b8; font-family: monospace;">
                ${safeTimeZone}
              </span>
            </div>

            <h2 style="color: #38bdf8; margin: 0 0 8px 0; font-size: 20px;">${safeTitle}</h2>
            <p style="color: #cbd5e1; font-size: 14px; margin: 0 0 20px 0; line-height: 1.5;">${safeDesc}</p>

            <table style="width: 100%; border-collapse: collapse; margin-top: 16px; background-color: #0f172a; border-radius: 8px; overflow: hidden;">
              <tr style="border-bottom: 1px solid #1e293b;">
                <td style="padding: 10px 14px; color: #94a3b8; font-size: 13px; font-weight: bold; width: 140px;">Company:</td>
                <td style="padding: 10px 14px; color: #ffffff; font-size: 14px; font-weight: bold;">${safeCompany}</td>
              </tr>
              <tr style="border-bottom: 1px solid #1e293b;">
                <td style="padding: 10px 14px; color: #94a3b8; font-size: 13px; font-weight: bold;">Contact Name:</td>
                <td style="padding: 10px 14px; color: #f8fafc; font-size: 13px;">${safeContact}</td>
              </tr>
              <tr style="border-bottom: 1px solid #1e293b;">
                <td style="padding: 10px 14px; color: #94a3b8; font-size: 13px; font-weight: bold;">Phone Number:</td>
                <td style="padding: 10px 14px; color: #38bdf8; font-size: 13px; font-family: monospace; font-weight: bold;">
                  <a href="tel:${safePhone}" style="color: #38bdf8; text-decoration: none;">${safePhone}</a>
                </td>
              </tr>
              <tr style="border-bottom: 1px solid #1e293b;">
                <td style="padding: 10px 14px; color: #94a3b8; font-size: 13px; font-weight: bold;">Scheduled Time:</td>
                <td style="padding: 10px 14px; color: #facc15; font-size: 13px; font-weight: bold;">
                  ${reminder.dueDate} at ${reminder.dueTime} (${safeTimeZone})
                </td>
              </tr>
              <tr style="border-bottom: 1px solid #1e293b;">
                <td style="padding: 10px 14px; color: #94a3b8; font-size: 13px; font-weight: bold;">Reminder Type:</td>
                <td style="padding: 10px 14px; color: #4ade80; font-size: 13px; font-weight: bold;">${safeType}</td>
              </tr>
              ${safeWebsite !== 'N/A' ? `
              <tr>
                <td style="padding: 10px 14px; color: #94a3b8; font-size: 13px; font-weight: bold;">Website:</td>
                <td style="padding: 10px 14px; color: #60a5fa; font-size: 13px;">
                  <a href="${safeWebsite.startsWith('http') ? safeWebsite : 'http://' + safeWebsite}" target="_blank" style="color: #60a5fa; text-decoration: underline;">${safeWebsite}</a>
                </td>
              </tr>
              ` : ''}
            </table>

            <div style="margin-top: 24px; padding-top: 16px; border-top: 1px solid #334155; display: flex; justify-content: space-between; align-items: center;">
              <p style="font-size: 11px; color: #64748b; margin: 0;">
                Sent automatically by SalesPulse AI Cold Calling CRM Scheduler.
              </p>
              <a href="tel:${safePhone}" style="display: inline-block; background-color: #10b981; color: #ffffff; text-decoration: none; font-weight: bold; font-size: 12px; padding: 8px 16px; border-radius: 6px;">
                📞 Call Now (${safePhone})
              </a>
            </div>
          </div>
        `
      };

      await transporter.sendMail(mailOptions);
      console.log(`✅ [Scheduler] SMTP reminder email delivered to ${recipient}`);

      await updateReminderState(reminder.id, {
        emailDeliveryStatus: 'SENT',
        emailSentAt: new Date().toISOString()
      });
    } catch (err: any) {
      console.error(`❌ [Scheduler] SMTP delivery failed for reminder ${reminder.id}:`, err.message);
      await updateReminderState(reminder.id, {
        emailDeliveryStatus: 'FAILED',
        emailDeliveryError: err.message
      });
    }
  } else {
    console.log(`ℹ️ [Scheduler Notice] Reminder due for "${reminder.companyName}". Email queued for ${recipient}. To receive live inbox delivery, configure SMTP_HOST, SMTP_USER, and SMTP_PASS in .env.`);
    await updateReminderState(reminder.id, {
      emailDeliveryStatus: 'UNCONFIGURED',
      emailDeliveryError: 'SMTP credentials not configured in server environment'
    });
  }
}

export function initReminderScheduler(): void {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
  }

  console.log('⏰ SalesPulse CRM Reminder Scheduler initialized (checking every 30s)...');
  
  // Run immediately on boot to handle catch-up
  checkDueReminders();

  // Set recurring ticker
  schedulerTimer = setInterval(checkDueReminders, CHECK_INTERVAL_MS);
}
