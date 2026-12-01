import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { isLeadStage, LEADS_PAGE_SIZE, type CleanLeadCreate, type Lead, type LeadEvent, type LeadStage } from './leads';

// ============================================================================
// LMS School website (ThinkSpher360) — read and manage its users from LMS-Admin.
// ⛔ SERVER-SIDE ONLY (server components and 'use server' actions), like ./supabase.ts.
// WEBSITE_SUPABASE_SECRET_KEY is a dedicated secret key of the website's Supabase project,
// created for this panel only so it can be revoked on its own. Never NEXT_PUBLIC_, never logged.
// All writes go through the website's panel_* database functions, which validate and scope
// every change to one user (website migration 20261118020000_panel_user_admin.sql).
// ============================================================================

let client: SupabaseClient | null | undefined;

export function websiteDb(): SupabaseClient | null {
  if (client !== undefined) return client;
  const url = process.env.WEBSITE_SUPABASE_URL;
  const key = process.env.WEBSITE_SUPABASE_SECRET_KEY;
  client = url && key
    ? createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
    })
    : null;
  return client;
}

export const WEBSITE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** email (lower case) → website user id, for the given panel parents' emails. Empty map if the website isn't configured. */
export async function websiteUsersByEmail(emails: string[]): Promise<Map<string, string>> {
  const db = websiteDb();
  const wanted = [...new Set(emails.filter((e) => typeof e === 'string' && e.includes('@')).map((e) => e.trim().toLowerCase()))];
  const found = new Map<string, string>();
  if (!db || !wanted.length) return found;
  for (let i = 0; i < wanted.length; i += 2000) {
    const { data, error } = await db.rpc('panel_users_by_email', { p_emails: wanted.slice(i, i + 2000) });
    if (error) {
      console.error('websiteUsersByEmail failed:', error.code);
      return found;
    }
    for (const row of (data ?? []) as { user_id: string; email: string }[]) found.set(row.email, row.user_id);
  }
  return found;
}

/**
 * The website account for one email: its user id, null when there is none, or 'unavailable' when
 * the website isn't configured or didn't answer (so a caller never mistakes an outage for "no account").
 */
export async function websiteUserIdByEmail(email: string): Promise<string | null | 'unavailable'> {
  const db = websiteDb();
  if (!db) return 'unavailable';
  const wanted = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!wanted.includes('@')) return null;
  const { data, error } = await db.rpc('panel_users_by_email', { p_emails: [wanted] });
  if (error) {
    console.error('websiteUserIdByEmail failed:', error.code);
    return 'unavailable';
  }
  const row = ((data ?? []) as { user_id: string; email: string }[]).find((r) => r.email === wanted);
  return row?.user_id ?? null;
}

/** Saves a website account's name and WhatsApp number (+91…). A new number is verified again at the next login. */
export async function updateWebsiteProfile(userId: string, fullName: string, phoneE164: string): Promise<'done' | 'invalid_name' | 'invalid_phone' | 'gone' | 'failed'> {
  const db = websiteDb();
  if (!db || !WEBSITE_UUID.test(userId)) return 'failed';
  const { error } = await db.rpc('panel_update_profile', { p_user_id: userId, p_full_name: fullName, p_phone: phoneE164 });
  if (!error) return 'done';
  const reason = /invalid_name|invalid_phone|user_not_found/.exec(error.message ?? '')?.[0];
  if (reason === 'invalid_name' || reason === 'invalid_phone') return reason;
  if (reason === 'user_not_found') return 'gone';
  console.error('updateWebsiteProfile failed:', error.code);
  return 'failed';
}

/**
 * Deletes a website account and everything linked to it, payment records included, in one
 * transaction (website migration 20261127000000_panel_delete_user.sql). 'gone' if it no longer
 * exists; 'staff' if it is a school staff login, which this never deletes.
 */
export async function deleteWebsiteUser(userId: string): Promise<'deleted' | 'gone' | 'staff' | 'failed'> {
  const db = websiteDb();
  if (!db || !WEBSITE_UUID.test(userId)) return 'failed';
  const { data, error } = await db.rpc('panel_delete_user', { p_user_id: userId });
  if (error) {
    if ((error.message ?? '').includes('staff_account')) return 'staff';
    console.error('deleteWebsiteUser failed:', error.code);
    return 'failed';
  }
  return data === true ? 'deleted' : 'gone';
}

export interface WebsiteOverview {
  account: {
    id: string; email: string; created_at: string; last_sign_in_at: string | null; blocked: boolean;
    full_name: string | null; phone: string | null; phone_verified_at: string | null;
  };
  classes: { id: string; plan: string | null; course: string | null; source: string; status: string; starts_at: string; ends_at: string | null; revoked_reason: string | null }[];
  orders: { id: string; status: string; total_minor: number; currency: string; created_at: string; items: string[]; payment_ids: string[] }[];
  keys: { order_id: string; panel_key_id: string | null; created_at: string; revoked_at: string | null }[];
  devices: { id: string; name: string | null; platform: string; version: string; status: string; wrap_scheme: string; first_seen_at: string | null; last_seen_at: string | null }[];
}

export async function websiteUserOverview(userId: string): Promise<WebsiteOverview | null> {
  const db = websiteDb();
  if (!db || !WEBSITE_UUID.test(userId)) return null;
  const { data, error } = await db.rpc('panel_user_overview', { p_user_id: userId });
  if (error) {
    console.error('websiteUserOverview failed:', error.code);
    return null;
  }
  return (data as WebsiteOverview | null) ?? null;
}

export interface WindowsAppRequest {
  user_id: string; email: string; full_name: string | null; phone: string | null;
  /** Where to send the .exe on WhatsApp: the number the buyer gave, or their profile number. */
  whatsapp: string | null; order_id: string;
  status: 'pending' | 'sent'; requested_at: string; sent_at: string | null; sent_by: string | null;
}

/** Website buyers' requests for the Windows app (.exe): open ones oldest first, then recently sent. Null if unavailable. */
export async function websiteAppRequests(limit = 200): Promise<WindowsAppRequest[] | null> {
  const db = websiteDb();
  if (!db) return null;
  const { data, error } = await db.rpc('panel_windows_app_requests', { p_limit: limit });
  if (error) {
    console.error('websiteAppRequests failed:', error.code);
    return null;
  }
  return (data ?? []) as WindowsAppRequest[];
}

/** Marks a buyer's open request sent. 'done', 'already' (sent before or withdrawn) or 'failed'. */
export async function markWebsiteAppSent(userId: string, adminEmail: string): Promise<'done' | 'already' | 'failed'> {
  const db = websiteDb();
  if (!db || !WEBSITE_UUID.test(userId)) return 'failed';
  const { data, error } = await db.rpc('panel_mark_windows_app_sent', { p_user_id: userId, p_admin_email: adminEmail });
  if (error) {
    console.error('markWebsiteAppSent failed:', error.code);
    return 'failed';
  }
  return data === true ? 'done' : 'already';
}

export async function websitePlans(): Promise<{ id: string; name: string }[]> {
  const db = websiteDb();
  if (!db) return [];
  const { data } = await db.from('plans').select('id, name').eq('is_active', true).order('name').limit(500);
  return (data ?? []) as { id: string; name: string }[];
}

// ---- Leads: the website's contact-form enquiries ----

/** One page of leads, newest first, with the total and per-stage counts. Null if the website is unavailable. */
export async function websiteLeads(stage: LeadStage | null, page: number, search = ''): Promise<{ leads: Lead[]; total: number; counts: Partial<Record<LeadStage, number>> } | null> {
  const db = websiteDb();
  if (!db) return null;
  const args = { p_status: stage, p_limit: LEADS_PAGE_SIZE, p_offset: (page - 1) * LEADS_PAGE_SIZE };
  const searchPage = async (includeSource: boolean) => {
    const fields = 'id,ref_no,name,email,phone,best_time,role,city,product,student_count,class_range,timeline,message,status,created_at,updated_at,panel_updated_by';
    // Escape regex metacharacters, then quote the pattern for the PostgREST OR filter.
    const pattern = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[\\"]/g, '\\$&');
    const filters = ['name', 'email', 'phone', 'city', 'product'].map((field) => `${field}.imatch."${pattern}"`);
    const reference = /^(?:ENQ\s*)?0*(\d{1,15})$/i.exec(search);
    if (reference) filters.push(`ref_no.eq.${reference[1]}`);
    const phoneDigits = /^[+\d\s()-]+$/.test(search) ? search.replace(/\D/g, '') : '';
    if (phoneDigits && phoneDigits !== search) filters.push(`phone.imatch.${phoneDigits}`);
    const enquiryQuery = () => {
      const query = db.from('contact_enquiries')
        .select(includeSource ? `${fields},source` : fields, { count: 'exact' })
        .or(filters.join(','))
        .order('created_at', { ascending: false })
        .order('id', { ascending: false });
      return stage ? query.eq('status', stage) : query;
    };
    const result = await enquiryQuery().range(args.p_offset, args.p_offset + args.p_limit - 1);
    if (args.p_offset > 0 && result.status === 416) {
      const first = await enquiryQuery().range(0, 0);
      return first.error ? first : { ...first, data: [] };
    }
    return result;
  };
  const [list, counts] = await Promise.all([
    (async () => {
      if (search) {
        const result = await searchPage(true);
        return result.error?.code === '42703' ? searchPage(false) : result;
      }
      const withSource = await db.rpc('panel_contact_enquiries_with_source', args);
      return withSource.error?.code === 'PGRST202' || withSource.error?.code === '42883'
        ? db.rpc('panel_contact_enquiries', args)
        : withSource;
    })(),
    db.rpc('panel_contact_enquiry_counts'),
  ]);
  if (list.error || counts.error) {
    console.error('websiteLeads failed:', list.error?.code ?? counts.error?.code);
    return null;
  }
  const rows = (list.data ?? []) as (Lead & { total: number })[];
  const byStage: Partial<Record<LeadStage, number>> = {};
  for (const row of (counts.data ?? []) as { status: string; total: number }[]) if (isLeadStage(row.status)) byStage[row.status] = Number(row.total);
  const unfilteredTotal = stage ? byStage[stage] ?? 0 : Object.values(byStage).reduce((sum, count) => sum + count, 0);
  const total = search ? list.count ?? 0 : Number(rows[0]?.total ?? unfilteredTotal);
  return { leads: rows, total, counts: byStage };
}

export async function createWebsiteLead(id: string, lead: CleanLeadCreate, adminEmail: string): Promise<'saved' | 'migration_required' | 'failed'> {
  const db = websiteDb();
  if (!db || !WEBSITE_UUID.test(id)) return 'failed';
  const { data, error } = await db.rpc('panel_create_enquiry', {
    p_id: id, p_name: lead.name, p_email: lead.email, p_phone: lead.phone, p_city: lead.city,
    p_role: lead.role, p_best_time: lead.best_time, p_timeline: lead.timeline, p_message: lead.message,
    p_product: lead.product, p_student_count: lead.student_count, p_class_range: lead.class_range,
    p_admin_email: adminEmail,
  });
  if (error?.code === 'PGRST202' || error?.code === '42883') return 'migration_required';
  if (error) console.error('createWebsiteLead failed:', error.code);
  return !error && data === true ? 'saved' : 'failed';
}

/** Moves a lead to a stage. False if it failed or the lead is gone. */
export async function setWebsiteLeadStage(id: string, stage: LeadStage, adminEmail: string): Promise<boolean> {
  const db = websiteDb();
  if (!db || !WEBSITE_UUID.test(id) || !isLeadStage(stage)) return false;
  const { data, error } = await db.rpc('panel_set_enquiry_stage', { p_id: id, p_status: stage, p_admin_email: adminEmail });
  if (error) {
    console.error('setWebsiteLeadStage failed:', error.code);
    return false;
  }
  return data === true;
}

/** Saves corrected lead details (already checked by cleanLeadEdit). False if it failed or the lead is gone. */
export async function updateWebsiteLead(id: string, v: { name: string; email: string; phone: string | null; city: string | null; role: string | null; best_time: string | null; timeline: string | null; message: string }, adminEmail: string): Promise<boolean> {
  const db = websiteDb();
  if (!db || !WEBSITE_UUID.test(id)) return false;
  const { data, error } = await db.rpc('panel_update_enquiry', {
    p_id: id, p_name: v.name, p_email: v.email, p_phone: v.phone, p_city: v.city, p_role: v.role,
    p_best_time: v.best_time, p_timeline: v.timeline, p_message: v.message, p_admin_email: adminEmail,
  });
  if (error) {
    console.error('updateWebsiteLead failed:', error.code);
    return false;
  }
  return data === true;
}

/** Deletes a lead and its timeline. False if it failed or the lead was already gone. */
export async function deleteWebsiteLead(id: string): Promise<boolean> {
  const db = websiteDb();
  if (!db || !WEBSITE_UUID.test(id)) return false;
  const { data, error } = await db.rpc('panel_delete_enquiry', { p_id: id });
  if (error) {
    console.error('deleteWebsiteLead failed:', error.code);
    return false;
  }
  return data === true;
}

/** A lead's timeline, oldest first. Null if it couldn't be loaded. */
export async function websiteLeadTimeline(id: string): Promise<LeadEvent[] | null> {
  const db = websiteDb();
  if (!db || !WEBSITE_UUID.test(id)) return null;
  const { data, error } = await db.rpc('panel_enquiry_timeline', { p_id: id });
  if (error) {
    console.error('websiteLeadTimeline failed:', error.code);
    return null;
  }
  return (data ?? []) as LeadEvent[];
}
