'use client';

import TableScroll from '@/components/TableScroll';
import { useState, useTransition } from 'react';
import { ArrowRight, CheckCircle2, Edit2, Eye, History, Mail, MessageCircle, Phone, Plus, Trash2, Users, XCircle } from 'lucide-react';
import ConfirmDialog from '@/components/ConfirmDialog';
import CustomSelect from '@/components/CustomSelect';
import GlassCard from '@/components/GlassCard';
import PanelLink from '@/components/PanelLink';
import { useToast } from '@/components/Toast';
import { LEAD_STAGES, type Lead, type LeadStage } from '@/lib/leads';
import { usePanelRouter } from '@/lib/usePanelPath';
import { deleteLeadAction, setLeadStageAction } from './actions';
import { LeadFormModal, LeadTimelineModal } from './LeadModals';

import FilterBar, { FilterSearch, FloatingTabs } from '@/components/FilterBar';
import StatChips from '@/components/StatChips';
const STAGES = Object.entries(LEAD_STAGES) as [LeadStage, string][];
// Only active outreach stages get filter tabs. All includes every stage.
const TAB_STAGES = STAGES.filter(([key]) => key === 'new' || key === 'contacted' || key === 'call' || key === 'email');
const STAGE_COLORS: Record<LeadStage, string> = {
  new: 'bg-blue-500', contacted: 'bg-violet-500', call: 'bg-teal-500', email: 'bg-amber-500',
  discussion: 'bg-fuchsia-500', won: 'bg-green-500', lost: 'bg-red-500', closed: 'bg-slate-400',
};
const STAGE_OPTIONS = STAGES.map(([value, label]) => ({ value, label, indicatorClassName: STAGE_COLORS[value] }));

// '+919876543210' → '+91 98765 43210'
const showNumber = (e164: string) => e164.replace(/^\+91(\d{5})(\d{5})$/, '+91 $1 $2');
const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const LINK = 'text-zinc-500 hover:text-zinc-200 transition-colors';
const leadId = (n: number) => `ENQ${String(n).padStart(4, '0')}`;

type Data = { leads: Lead[]; total: number; counts: Partial<Record<LeadStage, number>> } | null;

function LeadSearch({ query, onSearch }: { query: string; onSearch: (value: string) => void }) {
  const [draft, setDraft] = useState(query);
  return (
    <form className="flex items-center gap-1" onSubmit={(event) => { event.preventDefault(); onSearch(draft.trim().slice(0, 120)); }}>
      <FilterSearch value={draft} onChange={setDraft} placeholder="Search leads" label="Search leads by name, contact, enquiry ID, city, or product" />
      <button type="submit" className="icon-btn size-[30px]!" title="Search leads" aria-label="Search leads">
        <ArrowRight className="size-3.5" />
      </button>
    </form>
  );
}

export default function LeadsClient({ data, stage, query, page, pages }: { data: Data; stage: LeadStage | null; query: string; page: number; pages: number }) {
  const router = usePanelRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const [editing, setEditing] = useState<Lead | null>(null);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<Lead | null>(null);
  const [timelineFor, setTimelineFor] = useState<Lead | null>(null);
  const all = Object.values(data?.counts ?? {}).reduce((sum, n) => sum + (n ?? 0), 0);
  const href = (s: LeadStage | null, p = 1, q = query) => `/leads?${new URLSearchParams({ ...(s ? { stage: s } : {}), ...(p > 1 ? { page: String(p) } : {}), ...(q ? { q } : {}) })}`;

  const move = (lead: Lead, next: string) => {
    if (next === lead.status) return;
    setBusy(lead.id);
    startTransition(async () => {
      const result = await setLeadStageAction(lead.id, next);
      setBusy(null);
      if (!result.ok) return toast(result.error, 'error');
      toast(`${leadId(lead.ref_no)} moved to ${LEAD_STAGES[next as LeadStage]}.`, 'success');
      router.refresh();
    });
  };

  const remove = async () => {
    if (!deleting) return;
    const result = await deleteLeadAction(deleting.id);
    if (!result.ok) return toast(result.error, 'error');
    toast(`${leadId(deleting.ref_no)} deleted.`, 'success');
    setDeleting(null);
    router.refresh();
  };

  return (
    <div className="space-y-[14px] max-w-7xl mx-auto relative">

      <div className="flex flex-col gap-3">
        <div className="flex justify-between items-center gap-4">
          <h2 className="shrink-0 text-2xl font-bold text-foreground">Leads</h2>
          <StatChips>
            <span className="stat-chip"><Users className="w-3.5 h-3.5 text-accent-violet" /> All leads <span className="stat-chip-value">{all}</span></span>
            <span className="stat-chip"><Eye className="w-3.5 h-3.5 text-amber-500" /> To view <span className="stat-chip-value">{data?.counts.new ?? 0}</span></span>
            <span className="stat-chip"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Won <span className="stat-chip-value">{data?.counts.won ?? 0}</span></span>
            <span className="stat-chip"><XCircle className="w-3.5 h-3.5 text-rose-500" /> Lost <span className="stat-chip-value">{data?.counts.lost ?? 0}</span></span>
          </StatChips>
        </div>

        <FilterBar tabs={
          <FloatingTabs label="Lead stages" selected={stage ?? 'all'}>
            <PanelLink href={href(null)} className="filter-tab" aria-current={stage === null ? 'page' : undefined}>
              All <span className="filter-tab-count">{all}</span>
            </PanelLink>
            {TAB_STAGES.map(([key, label]) => (
              <PanelLink key={key} href={href(key)} className="filter-tab" aria-current={stage === key ? 'page' : undefined}>
                {label} <span className="filter-tab-count">{data?.counts[key] ?? 0}</span>
              </PanelLink>
            ))}
          </FloatingTabs>
        }>
          <LeadSearch key={query} query={query} onSearch={(value) => router.replace(href(stage, 1, value), { scroll: false })} />
          <button type="button" onClick={() => setAdding(true)} aria-label="Add Lead" title="Add Lead" className="btn btn-secondary">
            <Plus className="size-3.5" />
            <span className="@max-[440px]:hidden">Add Lead</span>
          </button>
        </FilterBar>
      </div>

      <GlassCard className="!p-0">
        <TableScroll>
          <table className="data-table data-table-rich">
            <thead>
              <tr>
                <th>Lead</th>
                <th>Contact</th>
                <th>Person</th>
                <th>Enquiry</th>
                <th>Raised</th>
                <th>Stage</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {(data?.leads ?? []).map((lead) => (
                <tr key={lead.id}>
                  <td>
                    <span className="block cell-strong">{lead.name}</span>
                    <div className="cell-sub flex items-center gap-2">
                      <span className="cell-mono">{leadId(lead.ref_no)}</span>
                      {lead.source === 'generated' ? (
                        <span className="rounded-full border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[10px] font-semibold text-violet-400">Generated</span>
                      ) : (
                        <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-400">Website</span>
                      )}
                    </div>
                  </td>
                  <td>
                    {lead.phone && (
                      <span className="flex items-center gap-2">
                        <span className="cell-mono">{showNumber(lead.phone)}</span>
                        <a href={`tel:${lead.phone}`} className={LINK} title="Call" aria-label={`Call ${lead.phone}`}><Phone className="w-3.5 h-3.5" /></a>
                        <a href={`https://wa.me/${lead.phone.replace(/^\+/, '')}`} target="_blank" rel="noopener noreferrer" className={LINK} title="Open WhatsApp chat" aria-label={`Open WhatsApp chat with ${lead.phone}`}>
                          <MessageCircle className="w-3.5 h-3.5" />
                        </a>
                      </span>
                    )}
                    <a href={`mailto:${lead.email}`} className="flex items-center gap-1.5 cell-sub hover:text-zinc-200" title="Send email">
                      <Mail className="w-3 h-3 shrink-0" />{lead.email}
                    </a>
                    {lead.best_time && <span className="block cell-sub">Call: {lead.best_time}</span>}
                  </td>
                  <td>
                    <span className="block">{lead.role ?? '—'}</span>
                    <span className="block cell-sub">{[lead.city, lead.student_count && `${lead.student_count} students`, lead.class_range].filter(Boolean).join(' · ') || '—'}</span>
                  </td>
                  <td className="!whitespace-normal">
                    <span className="block">{lead.product ?? '—'}</span>
                    {lead.timeline && <span className="block cell-sub">Starting {lead.timeline}</span>}
                    {lead.message && <span className="block cell-sub line-clamp-2" title={lead.message}>{lead.message}</span>}
                  </td>
                  <td><span className="cell-sub">{when(lead.created_at)}</span></td>
                  <td>
                    <div className={`w-32 ${busy !== null ? 'pointer-events-none opacity-60' : ''}`}>
                      <CustomSelect portal size="sm" value={lead.status} onChange={(next) => move(lead, next)} options={STAGE_OPTIONS} />
                    </div>
                    {lead.updated_at && <span className="block cell-sub" title={lead.panel_updated_by ?? undefined}>{busy === lead.id ? 'Saving…' : when(lead.updated_at)}</span>}
                  </td>
                  <td className="text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button type="button" onClick={() => setEditing(lead)} className="icon-btn" title="Edit"><Edit2 className="w-3.5 h-3.5" /></button>
                      <button type="button" onClick={() => setTimelineFor(lead)} className="icon-btn" title="Timeline"><History className="w-3.5 h-3.5" /></button>
                      <button type="button" onClick={() => setDeleting(lead)} className="icon-btn icon-btn-danger" title="Delete"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </td>
                </tr>
              ))}
              {(data === null || data.leads.length === 0) && (
                <tr>
                  <td colSpan={7} className="!h-auto !whitespace-normal text-center !py-10 text-zinc-500">
                    {data === null ? 'Could not load leads from the website. Try again in a minute.' : query ? 'No leads match your search.' : 'No leads here yet.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </TableScroll>
      </GlassCard>

      {adding && <LeadFormModal key="add" onClose={() => setAdding(false)} onSaved={() => {
        setAdding(false);
        if (page > 1 || (stage !== null && stage !== 'new')) router.replace('/leads');
        else router.refresh();
      }} />}
      {editing && <LeadFormModal key={editing.id} lead={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); router.refresh(); }} />}
      {timelineFor && <LeadTimelineModal key={timelineFor.id} lead={timelineFor} onClose={() => setTimelineFor(null)} />}
      <ConfirmDialog
        open={deleting !== null}
        title="Delete lead?"
        body={deleting && <p>{leadId(deleting.ref_no)} · {deleting.name} and its timeline will be removed. This can&apos;t be undone.</p>}
        confirmLabel="Delete"
        danger
        onConfirm={remove}
        onClose={() => setDeleting(null)}
      />

      {pages > 1 && (
        <div className="flex items-center justify-end gap-2 text-xs text-zinc-400">
          {page > 1 && <PanelLink href={href(stage, page - 1)} className="btn btn-secondary !h-8 !px-3 !text-xs">Previous</PanelLink>}
          <span>Page {page} of {pages}</span>
          {page < pages && <PanelLink href={href(stage, page + 1)} className="btn btn-secondary !h-8 !px-3 !text-xs">Next</PanelLink>}
        </div>
      )}
    </div>
  );
}
