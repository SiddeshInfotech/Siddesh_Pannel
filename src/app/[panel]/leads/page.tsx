import { notFound } from 'next/navigation';
import { getAdminSession } from '@/lib/auth';
import { isLeadStage, LEADS_PAGE_SIZE } from '@/lib/leads';
import { websiteLeads } from '@/lib/websiteDb';
import LeadsClient from './LeadsClient';

export const dynamic = 'force-dynamic';

// Contact-form enquiries from the LMS School website, as sales leads with a stage.
// LMS-Admin only: the enquiries live in the website's database.
export default async function LeadsPage(props: { searchParams: Promise<{ stage?: string; page?: string; q?: string }> }) {
  const session = await getAdminSession();
  if (!session) return null;
  if (session.panel !== 'lms') notFound();

  const params = await props.searchParams;
  const stage = isLeadStage(params.stage) ? params.stage : null;
  const query = typeof params.q === 'string' ? params.q.trim().slice(0, 120) : '';
  const page = Math.min(Math.max(Number.parseInt(params.page ?? '1', 10) || 1, 1), 10_000);
  const firstResult = await websiteLeads(stage, page, query);
  const pages = firstResult ? Math.max(Math.ceil(firstResult.total / LEADS_PAGE_SIZE), 1) : 1;
  const currentPage = Math.min(page, pages);
  const data = firstResult && currentPage !== page ? await websiteLeads(stage, currentPage, query) : firstResult;

  return <LeadsClient data={data} stage={stage} query={query} page={currentPage} pages={pages} />;
}
