import type { Metadata } from 'next';

import { KnowledgeDocumentForm } from '@/components/dashboard/KnowledgeDocumentForm';
import { KnowledgeNote } from '@/components/dashboard/KnowledgeNote';
import { LoadFailed } from '@/components/ui/LoadFailed';
import { PageHead } from '@/components/ui/PageHead';
import { logger } from '@/lib/logging/logger';
import {
  createKnowledgeBaseDocumentService,
  type KnowledgeBaseDocument,
} from '@/server/knowledge-base/documents';
import { getWorkspace } from '@/server/workspace/workspace';

export const metadata: Metadata = { title: 'Knowledge' };

const DOCUMENT_LIMIT = 100;

export default async function KnowledgePage() {
  const { session, canManage, settings, format } = await getWorkspace();
  const { assistantName } = settings.config;
  let documents: readonly KnowledgeBaseDocument[];

  try {
    documents = await createKnowledgeBaseDocumentService().listDocuments({
      session,
      filters: { limit: DOCUMENT_LIMIT },
    });
  } catch (error) {
    logger.error({ err: error, tenantId: session.tenantId }, 'Knowledge: notes not loaded');

    return <LoadFailed what="your notes" retryHref="/knowledge" />;
  }

  return (
    <>
      <PageHead title={`What ${assistantName} knows`}>
        {assistantName} already has your services, prices and opening hours. Add what a new
        colleague would have to ask you: cancellations, parking, payment, what to bring.
      </PageHead>

      <div className="halves">
        <section aria-labelledby="notes-title">
          <div className="section-head">
            <h2 id="notes-title">Notes</h2>
          </div>
          {documents.length === 0 ? (
            <p className="muted">
              Nothing here yet. Start with the question you answer most often on the phone.
            </p>
          ) : (
            <ul className="links">
              {documents.map((item) => (
                <KnowledgeNote
                  key={item.id}
                  note={{
                    id: item.id,
                    title: item.title,
                    content: item.content,
                    category: item.category,
                  }}
                  active={item.active}
                  changedOn={format.date(item.updatedAt)}
                  canManage={canManage}
                  assistantName={assistantName}
                />
              ))}
            </ul>
          )}
        </section>

        {canManage ? (
          <section className="panel stack" aria-labelledby="new-note-title">
            <h2 id="new-note-title">Add a note</h2>
            <KnowledgeDocumentForm assistantName={assistantName} />
          </section>
        ) : null}
      </div>
    </>
  );
}
