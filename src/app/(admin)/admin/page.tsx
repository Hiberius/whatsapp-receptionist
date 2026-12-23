import type { Metadata } from 'next';

import { PageHead } from '@/components/ui/PageHead';
import { createDisplayFormatter } from '@/lib/i18n/format';
import { listBusinesses, type AdminBusiness } from '@/server/admin/businesses';

export const metadata: Metadata = { title: 'Businesses' };

const STATUS_LABELS: Readonly<Record<string, string>> = {
  active: 'Active',
  suspended: 'Suspended',
  expired: 'Trial ended',
  cancelled: 'Cancelled',
};

export default async function AdminPage() {
  const businesses = await listBusinesses();
  const format = createDisplayFormatter({ locale: 'en-US', timezone: 'UTC', currency: 'EUR' });

  return (
    <>
      <PageHead title="Businesses">
        Every account on this installation. Their conversations are not visible from here.
      </PageHead>
      {businesses.length === 0 ? (
        <p className="muted">Nobody has signed up yet.</p>
      ) : (
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Plan</th>
                <th scope="col">Status</th>
                <th scope="col">Since</th>
              </tr>
            </thead>
            <tbody>
              {businesses.map((business) => (
                <tr key={business.id}>
                  <td>
                    <strong>{business.name}</strong>
                  </td>
                  <td style={{ textTransform: 'capitalize' }}>{business.plan}</td>
                  <td>{describeStatus(business, format.date)}</td>
                  <td className="numbers">{format.date(business.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function describeStatus(business: AdminBusiness, date: (value: string) => string): string {
  return business.deletedAt
    ? `Asked to be deleted on ${date(business.deletedAt)}`
    : (STATUS_LABELS[business.status] ?? business.status);
}
