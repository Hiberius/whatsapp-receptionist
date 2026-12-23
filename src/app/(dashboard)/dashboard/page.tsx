import type { Metadata } from 'next';
import Link from 'next/link';

import { PeopleList } from '@/components/dashboard/PeopleList';
import { VisitList } from '@/components/dashboard/VisitList';
import { PageHead } from '@/components/ui/PageHead';
import { dayKey } from '@/lib/i18n/format';
import { addDays, readAgenda, type AgendaDay } from '@/server/appointments/agenda';
import { createConversationInboxService } from '@/server/conversations/inbox';
import { createUsageLimitsService, type UsageSnapshot } from '@/server/usage/limits';
import { getWorkspace, type Workspace } from '@/server/workspace/workspace';

export const metadata: Metadata = { title: 'Today' };

const AGENDA_DAYS = 14;
const DAYS_SHOWN = 2;
const RECENT_LIMIT = 6;

export default async function TodayPage() {
  const workspace = await getWorkspace();
  const { session, settings, format } = workspace;
  const inbox = createConversationInboxService();

  const [waiting, recent, agenda, usage] = await Promise.all([
    inbox.listConversations({ session, filters: { status: 'escalated', limit: 20 } }),
    inbox.listConversations({ session, filters: { limit: 20 } }),
    readAgenda({ tenantId: session.tenantId, timezone: format.timezone, days: AGENDA_DAYS }),
    createUsageLimitsService().getDashboardSnapshot({ session }),
  ]);

  const now = Date.now();
  const assistantName = settings.config.assistantName;
  const waitingCount = waiting.conversations.length;
  const others = recent.conversations
    .filter((conversation) => conversation.status !== 'escalated')
    .slice(0, RECENT_LIMIT);
  const isNew = recent.conversations.length === 0;

  return (
    <>
      <PageHead title={format.day(new Date(now))}>{describeAssistant(workspace, usage)}</PageHead>

      {waitingCount > 0 ? (
        <section className="waiting section" aria-labelledby="waiting-title">
          <h2 id="waiting-title">
            {waitingCount === 1
              ? 'One customer is waiting for you'
              : `${waitingCount} customers are waiting for you`}
          </h2>
          <PeopleList
            conversations={waiting.conversations}
            assistantName={assistantName}
            format={format}
            now={now}
            showState={false}
          />
        </section>
      ) : null}

      {isNew ? <FirstSteps workspace={workspace} /> : null}

      <section className="section" aria-labelledby="agenda-title">
        <div className="section-head">
          <h2 id="agenda-title">Next appointments</h2>
          <Link href="/calendar">Open the calendar</Link>
        </div>
        {agenda.length === 0 ? (
          <p className="muted">Nothing booked in the next two weeks.</p>
        ) : (
          agenda.slice(0, DAYS_SHOWN).map((day) => (
            <div key={day.key} className="day">
              <h3 className="day-date">{dayTitle(day, workspace, now)}</h3>
              <VisitList appointments={day.appointments} format={format} />
            </div>
          ))
        )}
      </section>

      {others.length > 0 ? (
        <section className="section" aria-labelledby="recent-title">
          <div className="section-head">
            <h2 id="recent-title">Recent conversations</h2>
            <Link href="/conversations">See all</Link>
          </div>
          <PeopleList
            conversations={others}
            assistantName={assistantName}
            format={format}
            now={now}
          />
        </section>
      ) : null}
    </>
  );
}

function FirstSteps({ workspace }: { readonly workspace: Workspace }) {
  const { settings } = workspace;
  const steps = [
    {
      href: '/settings/whatsapp',
      title: 'Connect WhatsApp',
      text: 'Until a number is connected, no message can reach the assistant.',
    },
    {
      href: '/settings/services',
      title: 'Services and prices',
      text:
        settings.services.length > 0
          ? `${settings.services.length} saved so far.`
          : 'What you offer, how long it takes, what it costs.',
    },
    {
      href: '/settings/business-hours',
      title: 'Opening hours',
      text:
        settings.businessHours.length > 0
          ? 'Saved. Appointments are only offered inside them.'
          : 'Without them there is no free time to offer.',
    },
    {
      href: '/settings/business',
      title: 'Turn on replies',
      text: settings.config.autoReplyEnabled
        ? 'The assistant is already allowed to reply.'
        : 'The assistant reads messages but stays silent until you say so.',
    },
  ];

  return (
    <section className="section" aria-labelledby="steps-title">
      <div className="section-head">
        <h2 id="steps-title">Before the first customer writes</h2>
      </div>
      <ol className="links">
        {steps.map((step) => (
          <li key={step.href}>
            <Link href={step.href}>
              <strong>{step.title}</strong>
              <span className="muted">{step.text}</span>
              <span aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

function describeAssistant({ settings, format }: Workspace, usage: UsageSnapshot): string {
  const { assistantName, autoReplyEnabled } = settings.config;
  const { used, limit } = usage.conversations;
  const count = `${format.number(used)} of ${format.number(limit)} conversations used this month.`;

  if (!usage.autoReplyAllowed) {
    return `${assistantName} has stopped replying: the plan has reached its limit. ${count}`;
  }

  return autoReplyEnabled
    ? `${assistantName} is replying to customers. ${count}`
    : `${assistantName} is not replying: automatic replies are off in Settings. ${count}`;
}

function dayTitle(day: AgendaDay, { format }: Workspace, now: number): string {
  const today = dayKey(new Date(now), format.timezone);
  const date = format.shortDay(day.appointments[0]?.scheduledAt ?? new Date(now));

  if (day.key === today) return 'Today';
  if (day.key === addDays(today, 1)) return `Tomorrow, ${date}`;

  return date;
}
