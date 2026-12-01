import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createLeadAction } from '@/app/[panel]/leads/actions';

const { getAdminSession, createWebsiteLead, revalidatePath } = vi.hoisted(() => ({
  getAdminSession: vi.fn(), createWebsiteLead: vi.fn(), revalidatePath: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({ getAdminSession }));
vi.mock('@/lib/websiteDb', async (original) => ({
  ...await original<typeof import('../websiteDb')>(), createWebsiteLead,
}));
vi.mock('next/cache', () => ({ revalidatePath }));
vi.mock('@/lib/logger', () => ({ logger: { info: vi.fn() } }));

const id = '7d69942d-08df-4de7-8996-a1968649e501';
const details = { name: ' Example School ', email: 'STAFF@example.test ', phone: '98765 43210', product: 'LMS Lab - STEM Starter' };

describe('manual lead creation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAdminSession.mockResolvedValue({ panel: 'lms', email: 'admin@example.test' });
    createWebsiteLead.mockResolvedValue('saved');
  });

  it.each([null, { panel: 'lab', email: 'lab@example.test' }])('denies sessions outside LMS Admin', async session => {
    getAdminSession.mockResolvedValue(session);
    expect(await createLeadAction(id, details)).toMatchObject({ ok: false });
    expect(createWebsiteLead).not.toHaveBeenCalled();
  });

  it('validates required fields and checks enquiry choices before saving', async () => {
    expect(await createLeadAction(id, { email: 'bad', product: 'invalid' })).toMatchObject({
      ok: true, data: { errors: { name: expect.any(String), email: expect.any(String), product: expect.any(String) } },
    });
    expect(createWebsiteLead).not.toHaveBeenCalled();
  });

  it('normalizes the form and keeps the request ID and signed-in creator', async () => {
    expect(await createLeadAction(id, details)).toEqual({ ok: true, data: {} });
    expect(createWebsiteLead).toHaveBeenCalledWith(id, expect.objectContaining({
      name: 'Example School', email: 'staff@example.test', phone: '+919876543210', product: 'LMS Lab - STEM Starter',
    }), 'admin@example.test');
    expect(revalidatePath).toHaveBeenCalledWith('/[panel]/leads', 'page');
  });

  it('reports when the migration is missing without revalidating as a success', async () => {
    createWebsiteLead.mockResolvedValue('migration_required');
    expect(await createLeadAction(id, details)).toMatchObject({ ok: false, error: expect.stringContaining('website database update') });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
