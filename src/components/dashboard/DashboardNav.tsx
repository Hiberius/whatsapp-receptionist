'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import {
  BillingIcon,
  CalendarIcon,
  ConversationsIcon,
  DeskIcon,
  KnowledgeIcon,
  SettingsIcon,
} from '@/components/ui/icons';

const SECTIONS = [
  { href: '/dashboard', label: 'Today', icon: DeskIcon },
  { href: '/conversations', label: 'Conversations', icon: ConversationsIcon },
  { href: '/calendar', label: 'Calendar', icon: CalendarIcon },
  { href: '/knowledge', label: 'Knowledge', icon: KnowledgeIcon },
  { href: '/settings', label: 'Settings', icon: SettingsIcon },
  { href: '/billing', label: 'Billing', icon: BillingIcon },
] as const;

export function DashboardNav({ waitingCount }: { readonly waitingCount: number }) {
  const pathname = usePathname();

  return (
    <nav className="shell-nav" aria-label="Dashboard">
      {SECTIONS.map(({ href, label, icon: SectionIcon }) => (
        <Link
          key={href}
          href={href}
          className="shell-link"
          aria-current={isInside(pathname, href) ? 'page' : undefined}
        >
          <SectionIcon />
          {label}
          {href === '/conversations' && waitingCount > 0 ? (
            <span className="shell-count">
              {waitingCount}
              <span className="sr-only"> waiting for a person</span>
            </span>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}

function isInside(pathname: string | null, href: string): boolean {
  return pathname === href || (pathname?.startsWith(`${href}/`) ?? false);
}
