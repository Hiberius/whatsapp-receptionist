import type { Metadata } from 'next';

import { SitePage } from '@/components/site/SitePage';
import { overallStatus, runHealthChecks, type HealthStatus } from '@/lib/health/checks';

export const metadata: Metadata = {
  title: 'Status',
  robots: { index: false, follow: true },
};

/** Measured when the page is opened, never earlier. */
export const dynamic = 'force-dynamic';

const HEADLINES: Readonly<Record<HealthStatus, string>> = {
  ok: 'Everything is working',
  degraded: 'Something is having trouble',
  down: 'Something is not working',
  off: 'Nothing to check yet',
};

const LABELS: Readonly<Record<HealthStatus, { text: string; className: string }>> = {
  ok: { text: 'Working', className: 'tag tag-good' },
  degraded: { text: 'Having trouble', className: 'tag tag-caution' },
  down: { text: 'Not working', className: 'tag tag-call' },
  off: { text: 'Not used here', className: 'tag' },
};

export default async function StatusPage() {
  const checks = await runHealthChecks();

  return (
    <SitePage
      title={HEADLINES[overallStatus(checks)]}
      intro="Checked a moment ago, as you opened this page."
    >
      <dl className="facts" style={{ maxWidth: '40rem' }}>
        {checks.map((check) => (
          <div key={check.name}>
            <dt style={{ color: 'var(--text)' }}>{check.label}</dt>
            <dd>
              <span className={LABELS[check.status].className}>{LABELS[check.status].text}</span>
            </dd>
          </div>
        ))}
      </dl>
    </SitePage>
  );
}
