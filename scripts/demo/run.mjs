/**
 * Shows the app with something in it: one made-up dental practice, seven customers
 * and their conversations. No WhatsApp number needed.
 *
 *   npm run dev      in one terminal
 *   npm run demo     in another
 *
 * You can run it again: the demo business is replaced, the rest is left alone.
 */
import { createClient } from '@supabase/supabase-js';

import { createBusiness, createSignInLink } from './business.mjs';
import { playConversations } from './conversations.mjs';

const {
  NEXT_PUBLIC_SUPABASE_URL: databaseUrl,
  SUPABASE_SERVICE_ROLE_KEY: serviceRoleKey,
  NEXT_PUBLIC_APP_URL: appUrl = 'http://localhost:3000',
  WHATSAPP_WEBHOOK_HEADER_NAME: headerName = 'x-webhook-secret',
  WHATSAPP_WEBHOOK_HEADER_SECRET: headerSecret = '',
} = process.env;

function stop(reason) {
  console.error(reason);
  process.exit(1);
}

const isAppRunning = () =>
  fetch(new URL('/api/health', appUrl)).then(
    ({ ok }) => ok,
    () => false,
  );

if (process.env.NODE_ENV === 'production') stop('This is demo data: not in production.');
if (!databaseUrl || !serviceRoleKey) {
  stop('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local first.');
}
if (process.env.AI_AUTOREPLY_ENABLED !== 'true') {
  stop('Set AI_AUTOREPLY_ENABLED="true" in .env.local and restart the app, or nobody answers.');
}
if (!(await isAppRunning())) stop(`The app does not answer on ${appUrl}. Start it: npm run dev`);

const supabase = createClient(databaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

try {
  const tenantId = await createBusiness(supabase);
  await playConversations(supabase, tenantId, { appUrl, headerName, headerSecret });

  console.log('Northlight Dental is open. This link signs you in, once:');
  console.log(await createSignInLink(supabase, appUrl));
} catch (error) {
  stop(`The demo stopped. ${error.message}`);
}
