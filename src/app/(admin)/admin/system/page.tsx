import type { Metadata } from 'next';
import Link from 'next/link';

import { PageHead } from '@/components/ui/PageHead';
import { createDisplayFormatter } from '@/lib/i18n/format';
import { APP_VERSION } from '@/lib/version';
import { readConfiguration, readQueues } from '@/server/admin/system';

import vercelConfig from '../../../../../vercel.json';

export const metadata: Metadata = { title: 'System' };

export default async function AdminSystemPage() {
  const [groups, queues] = await Promise.all([readConfiguration(), readQueues()]);
  const now = Date.now();
  const format = createDisplayFormatter({ locale: 'en-US', timezone: 'UTC', currency: 'EUR' });

  return (
    <>
      <PageHead title="System">
        Version {APP_VERSION}. Whether the services answer is on the{' '}
        <Link href="/status">status page</Link>.
      </PageHead>

      <section className="section" aria-labelledby="queues-title">
        <h2 id="queues-title">Queues</h2>
        <div className="table-scroll" style={{ marginTop: '0.75rem' }}>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Queue</th>
                <th scope="col">Waiting</th>
                <th scope="col">Failed</th>
                <th scope="col">Last worked</th>
              </tr>
            </thead>
            <tbody>
              {queues.map((queue, index) =>
                queue === null ? (
                  <tr key={index}>
                    <td colSpan={4}>The database did not answer.</td>
                  </tr>
                ) : (
                  <tr key={queue.name}>
                    <td>{queue.name}</td>
                    <td className="numbers">{format.number(queue.waiting)}</td>
                    <td className="numbers">
                      {queue.failed > 0 ? (
                        <span className="tag tag-call">{format.number(queue.failed)}</span>
                      ) : (
                        0
                      )}
                    </td>
                    <td>{queue.lastAttemptAt ? format.ago(queue.lastAttemptAt, now) : 'Never'}</td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="section" aria-labelledby="config-title">
        <h2 id="config-title">Configuration</h2>
        <p className="muted" style={{ marginTop: '0.25rem' }}>
          Whether each variable has a value. The values are never shown.
        </p>
        <dl className="facts" style={{ marginTop: '0.75rem' }}>
          {groups.map((group) => {
            const missing = group.items.filter((item) => !item.isSet);
            const isOff = missing.length === group.items.length;

            return (
              <div key={group.title}>
                <dt style={{ color: 'var(--text)' }}>{group.title}</dt>
                <dd>
                  {missing.length === 0 ? (
                    <span className="tag tag-good">Set</span>
                  ) : isOff && !group.required ? (
                    <span className="tag">Not used</span>
                  ) : (
                    <>
                      <span className="tag tag-call">Incomplete</span>{' '}
                      <span className="muted small">
                        Missing {missing.map((item) => item.key).join(', ')}
                      </span>
                    </>
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      </section>

      <section className="section" aria-labelledby="jobs-title">
        <h2 id="jobs-title">Scheduled jobs</h2>
        <p className="muted" style={{ marginTop: '0.25rem' }}>
          As written in <code>vercel.json</code>, in UTC. Elsewhere, your own scheduler has to call
          them.
        </p>
        <dl className="facts" style={{ marginTop: '0.75rem' }}>
          {vercelConfig.crons.map((cron) => (
            <div key={cron.path}>
              <dt>{cron.path.split('/').at(-1)}</dt>
              <dd>
                <code>{cron.schedule}</code>
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}
