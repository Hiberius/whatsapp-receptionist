#!/usr/bin/env node
/**
 * Fills a development database with one demo business: Northlight Dental.
 * The business, its owner and its customers are made up.
 *
 *   node --env-file=.env.local scripts/seed-dev.mjs
 *
 * Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. You can run it
 * again: it deletes the demo business first and leaves everything else alone.
 * It ends by printing a link that signs you in as the owner.
 */
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (process.env.NODE_ENV === 'production') {
  console.error('This is demo data: refusing to run with NODE_ENV=production.');
  process.exit(1);
}

if (!url || !serviceRoleKey) {
  console.error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.');
  process.exit(1);
}

const supabase = createClient(url, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const OWNER_EMAIL = 'owner@northlight.example';
const SLUG = 'northlight-dental-demo';
/** 360dialog identifies a business by this id: use it in test webhooks. */
const PHONE_NUMBER_ID = process.env.DEMO_PHONE_NUMBER_ID ?? 'demo-phone-number';

const services = [
  { name: 'Check-up and cleaning', duration_minutes: 45, price_cents: 12000 },
  { name: 'Teeth whitening', duration_minutes: 60, price_cents: 29000 },
  { name: 'Filling', duration_minutes: 45, price_cents: 18000 },
  { name: 'Aligner consultation', duration_minutes: 30, price_cents: 0 },
  { name: 'Emergency visit', duration_minutes: 30, price_cents: 9500 },
];

const weekdays = [1, 2, 3, 4, 5];
const businessHours = [
  ...weekdays.map((weekday) => ({ weekday, opens_at: '09:00', closes_at: '18:00' })),
  { weekday: 6, opens_at: '09:00', closes_at: '13:00' },
];

const knowledge = [
  {
    title: 'Parking and access',
    category: 'Visits',
    content:
      'Free parking behind the building, entrance on Alder Lane. The practice is on the ground floor and step-free.',
  },
  {
    title: 'Insurance and payment',
    category: 'Payment',
    content:
      'We accept cards and cash. We give every patient an itemised receipt to send to their insurer. Payment is due on the day.',
  },
  {
    title: 'Before a whitening session',
    category: 'Treatments',
    content:
      'Whitening takes one hour. A check-up in the last six months is required. Avoid coffee and red wine for 48 hours after it.',
  },
  {
    title: 'Changing an appointment',
    category: 'Visits',
    content: 'You can move or cancel free of charge up to 24 hours before the appointment.',
  },
];

const templates = [
  'appointment_confirmation',
  'appointment_reminder_24h',
  'appointment_reminder_1h',
  'appointment_cancellation',
];

async function must(label, query) {
  const { data, error } = await query;

  if (error) {
    throw new Error(`${label}: ${error.message}`);
  }

  return data;
}

async function removePreviousDemo() {
  await must('delete demo business', supabase.from('tenants').delete().eq('slug', SLUG));
  const { users } = await must('list users', supabase.auth.admin.listUsers({ perPage: 1000 }));
  const previous = users.find(({ email }) => email === OWNER_EMAIL);

  if (previous) {
    await must('delete demo owner', supabase.auth.admin.deleteUser(previous.id));
  }
}

async function main() {
  await removePreviousDemo();

  const tenant = await must(
    'create business',
    supabase
      .from('tenants')
      .insert({
        name: 'Northlight Dental',
        slug: SLUG,
        plan: 'professional',
        billing_email: OWNER_EMAIL,
        country: 'US',
        timezone: 'America/New_York',
        business_type: 'dental',
      })
      .select('id')
      .single(),
  );
  const tenant_id = tenant.id;

  await must(
    'create settings',
    supabase.from('tenant_config').insert({
      tenant_id,
      studio_name: 'Northlight Dental',
      assistant_name: 'Ava',
      city: 'Portland, Maine',
      address: '14 Alder Lane',
      phone: '+12075550100',
      email: 'hello@northlight.example',
      default_locale: 'en-US',
      currency: 'USD',
      auto_reply_enabled: true,
      human_escalation_email: OWNER_EMAIL,
    }),
  );

  const withTenant = (rows) => rows.map((row) => ({ tenant_id, ...row }));
  await must('create services', supabase.from('services').insert(withTenant(services)));
  await must('create hours', supabase.from('business_hours').insert(withTenant(businessHours)));
  await must('create knowledge', supabase.from('knowledge_base').insert(withTenant(knowledge)));
  await must(
    'create templates',
    supabase.from('whatsapp_message_templates').insert(
      withTenant(
        templates.map((name) => ({
          name,
          language_code: 'en',
          category: 'utility',
          status: 'approved',
        })),
      ),
    ),
  );
  await must(
    'connect WhatsApp',
    supabase.from('integrations').insert({
      tenant_id,
      provider: 'whatsapp_360dialog',
      external_account_id: PHONE_NUMBER_ID,
      status: 'active',
      config: { phone_number_id: PHONE_NUMBER_ID, display_phone_number: '+12075550100' },
    }),
  );

  const { user } = await must(
    'create owner',
    supabase.auth.admin.createUser({
      email: OWNER_EMAIL,
      email_confirm: true,
      app_metadata: { tenant_id, role: 'owner' },
      user_metadata: { full_name: 'Maya Ellison' },
    }),
  );
  await must(
    'link owner',
    supabase
      .from('users')
      .insert({ id: user.id, tenant_id, role: 'owner', full_name: 'Maya Ellison' }),
  );

  const { properties } = await must(
    'create sign-in link',
    supabase.auth.admin.generateLink({ type: 'magiclink', email: OWNER_EMAIL }),
  );
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
  const signIn = new URL('/auth/callback', appUrl);
  signIn.search = new URLSearchParams({
    token_hash: properties.hashed_token,
    type: 'magiclink',
  }).toString();

  console.log('Northlight Dental is ready.');
  console.log(`  Business id:      ${tenant_id}`);
  console.log(`  WhatsApp number:  ${PHONE_NUMBER_ID}`);
  console.log('  Open the dashboard (the link works once):');
  console.log(`  ${signIn}`);
}

main().catch((error) => {
  console.error(`Seed failed. ${error.message}`);
  process.exit(1);
});
