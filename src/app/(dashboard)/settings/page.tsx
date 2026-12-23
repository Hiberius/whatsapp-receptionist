import type { Metadata } from 'next';
import Link from 'next/link';

import { PageHead } from '@/components/ui/PageHead';
import { getWorkspace } from '@/server/workspace/workspace';

export const metadata: Metadata = { title: 'Settings' };

export default async function SettingsPage() {
  const { settings } = await getWorkspace();
  const { config, services, businessHours } = settings;
  const offered = services.filter((service) => service.active).length;

  const entries = [
    {
      href: '/settings/business',
      title: 'Business and replies',
      text: config.autoReplyEnabled
        ? `${config.assistantName} replies automatically. Address, language, notice for bookings.`
        : `${config.assistantName} is not replying. Turn it on here.`,
    },
    {
      href: '/settings/services',
      title: 'Services and prices',
      text: offered === 0 ? 'None yet.' : `${offered} on offer.`,
    },
    {
      href: '/settings/business-hours',
      title: 'Opening hours',
      text: businessHours.some((hour) => hour.active)
        ? 'When appointments can be booked, breaks included.'
        : 'Not set, so no appointment can be booked.',
    },
    {
      href: '/settings/whatsapp',
      title: 'WhatsApp number',
      text: 'The number customers write to.',
    },
    {
      href: '/settings/calendar',
      title: 'Google Calendar',
      text: 'Avoid times you are already busy, and see bookings on your phone.',
    },
    {
      href: '/settings/ai',
      title: `How ${config.assistantName} writes`,
      text: 'Tone, and what to always mention.',
    },
  ];

  return (
    <>
      <PageHead title="Settings" />
      <ul className="links">
        {entries.map((entry) => (
          <li key={entry.href}>
            <Link href={entry.href}>
              <strong>{entry.title}</strong>
              <span className="muted">{entry.text}</span>
              <span aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
