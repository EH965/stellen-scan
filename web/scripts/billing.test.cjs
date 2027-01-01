// Offline tests against the actual TypeScript routes, with Stripe and Supabase replaced by in-memory doubles.
// Never load .env.local or make a network request. Run: npm run test:billing
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const load = (file, mocks = {}) => {
  const source = fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', outputText)(name => {
    if (name === 'server-only') return {};
    if (Object.hasOwn(mocks, name)) return mocks[name];
    throw new Error(`Unmocked dependency: ${name}`);
  }, module, module.exports);
  return module.exports;
};
process.env.STRIPE_PRICE_MONAT = 'price_month_test';
process.env.STRIPE_PRICE_QUARTAL = 'price_quarter_test';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_fake';
const plans = load('lib/plans.ts');
const next = { NextResponse: { redirect: (url, status) => ({ url, status }), json: (body, options) => ({ body, status: options?.status ?? 200 }) } };
const legal = { LEGAL: { smallBusiness: true, email: 'test@example.invalid' }, VAT_NOTE: 'test' };
const user = { id: 'user-test', email: 'test@example.invalid' };

function checkout({ status = 'none', subscriptions = [], sessions = [], price = 1490, dbError = null } = {}) {
  const calls = [];
  const stripe = { prices: { retrieve: async () => ({ active: true, currency: 'eur', unit_amount: price, recurring: { interval: 'month', interval_count: 1 } }) },
    subscriptions: { list: async () => ({ data: subscriptions }) }, checkout: { sessions: {
      list: async () => ({ data: sessions }), expire: async id => calls.push(['expire', id]),
      create: async (params, options) => { calls.push(['create', params, options]); return { url: 'https://checkout.stripe.test/session' }; },
    } } };
  const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: { status, stripe_customer_id: 'cus_test', comp: false }, error: dbError }) };
  const route = load('app/api/checkout/route.ts', { 'next/server': next, '@/lib/plans': plans, '@/lib/legal': legal,
    '@/lib/supabase/server': { getUser: async () => ({ user }) }, '@/lib/supabase/service': { createServiceClient: () => ({ from: () => query }) },
    '@/lib/stripe': { getStripe: () => stripe, siteUrl: () => 'https://example.invalid' } });
  return { calls, post: (consent = 'on') => route.POST({ formData: async () => new Map([['plan', 'monat'], ['consent', consent]]) }) };
}
test('checkout: consent and exact monthly price required', async () => {
  const missing = checkout(); assert.match((await missing.post('off')).url, /status=consent/); assert.equal(missing.calls.length, 0);
  const wrong = checkout({ price: 999 }); assert.match((await wrong.post()).url, /status=error/); assert.equal(wrong.calls.length, 0);
});
test('checkout: existing unpaid contract as well as a Stripe-only pending contract prevent duplicates', async () => {
  for (const data of [{ status: 'past_due' }, { subscriptions: [{ status: 'incomplete' }] }]) {
    const c = checkout(data); assert.match((await c.post()).url, /status=existing/); assert.equal(c.calls.length, 0);
  }
});
test('checkout: reuses matching open session and invalidates a different plan', async () => {
  const c = checkout({ sessions: [{ id: 'cs_match', mode: 'subscription', status: 'open', metadata: { price_id: 'price_month_test' }, url: 'https://checkout.stripe.test/existing' }, { id: 'cs_other', mode: 'subscription', status: 'open', metadata: { price_id: 'price_quarter_test' } }] });
  assert.equal((await c.post()).url, 'https://checkout.stripe.test/existing'); assert.deepEqual(c.calls, [['expire', 'cs_other']]);
});
test('checkout: new session receives stable idempotency key and authenticated customer', async () => {
  const c = checkout(); assert.equal((await c.post()).status, 303);
  const [, params, options] = c.calls[0]; assert.equal(params.mode, 'subscription'); assert.equal(params.client_reference_id, user.id);
  assert.equal(options.idempotencyKey, 'stellen-scan-checkout-cus_test-first');
  assert.equal(params.line_items[0].price, 'price_month_test');
});
test('checkout: database error prevents Checkout creation', async () => {
  const c = checkout({ dbError: new Error('test DB failure') }); assert.match((await c.post()).url, /status=error/); assert.equal(c.calls.length, 0);
});

const subscription = { id: 'sub_test', customer: 'cus_test', status: 'active', metadata: { user_id: user.id, early_start_consent_at: '2027-01-01T10:00:00Z' }, items: { data: [{ price: { id: 'price_month_test' } }] }, start_date: 1798797600, created: 1798797600, current_period_end: 1801476000 };
function syncFixture({ dbError = false, currentStatus = 'active', invoiceStatus = 'paid', previous = {}, conflict = false } = {}) {
  const writes = [];
  let state = { user_id: user.id, stripe_subscription_id: null, status: 'none', comp: false, frequency: 'weekly', updated_at: '2027-01-01T00:00:00Z', ...previous };
  const stripe = { subscriptions: { retrieve: async id => ({ ...subscription, id, status: currentStatus, latest_invoice: { billing_reason: 'subscription_create', status: invoiceStatus } }) } };
  const service = { from(table) {
    let update;
    const q = { select: () => q, eq: () => q, update: payload => { update = payload; return q; },
      maybeSingle: async () => {
        if (table === 'search_profiles') return { data: { frequency: 'weekly', next_scan_at: '2027-01-01' } };
        if (!update) return { data: state };
        if (dbError) return { error: new Error('DB failure') };
        if (conflict) return { data: null };
        writes.push(update); state = { ...state, ...update }; return { data: { user_id: user.id } };
      }, then: resolve => { writes.push(update); return Promise.resolve(resolve({ error: null })); } };
    return q;
  } };
  const mod = load('lib/subscriptions.ts', { '@/lib/plans': plans, '@/lib/supabase/service': { createServiceClient: () => service }, '@/lib/stripe': { getStripe: () => stripe } });
  return { writes, mod };
}
test('subscription: minimum term correctly clamps end-of-month dates', () => {
  const { mod } = syncFixture(); const start = Date.parse('2027-01-31T12:00:00Z') / 1000;
  assert.equal(new Date(mod.minTermEnd(start, 3) * 1000).toISOString(), '2027-04-30T12:00:00.000Z');
});
test('subscription: initial asynchronous payment does not grant access; paid invoice does', async () => {
  const pending = syncFixture({ invoiceStatus: 'open' }); await pending.mod.syncSubscription(subscription); assert.equal(pending.writes[0].status, 'incomplete');
  const paid = syncFixture(); await paid.mod.syncSubscription(subscription); assert.equal(paid.writes[0].status, 'active'); assert.equal(paid.writes[0].frequency, 'daily');
});
test('subscription: stale active event reads latest past_due status and does not grant premium', async () => {
  const { mod, writes } = syncFixture({ currentStatus: 'past_due' }); await mod.syncSubscription(subscription);
  assert.equal(writes[0].status, 'past_due'); assert.equal(plans.ACTIVE_STATUSES.includes('past_due'), false); assert.equal(plans.BILLING_STATUSES.includes('past_due'), true);
});
test('subscription: database failures and unresolved parallel updates propagate for webhook retry', async () => {
  const db = syncFixture({ dbError: true }); await assert.rejects(db.mod.syncSubscription(subscription), /DB failure/);
  const race = syncFixture({ conflict: true }); await assert.rejects(race.mod.syncSubscription(subscription), /erneut versuchen/);
});
test('subscription: another user ID cannot be assigned to the customer', async () => {
  const { mod, writes } = syncFixture(); await assert.rejects(mod.syncSubscription(subscription, 'other-user'), /Nutzerzuordnung/); assert.equal(writes.length, 0);
});

function webhook({ type = 'checkout.session.completed', payment = 'paid', syncFails = false, mailFails = false, signed = true, confirmed = false } = {}) {
  const calls = [];
  const sub = { ...subscription, metadata: { ...subscription.metadata, ...(confirmed ? { confirmation_sent_at: '2027-01-01' } : {}) } };
  const event = { type, data: { object: { mode: 'subscription', subscription: sub.id, client_reference_id: user.id, payment_status: payment, customer_email: user.email } } };
  const stripe = { webhooks: { constructEvent: () => { if (!signed) throw Error('bad signature'); return event; } }, subscriptions: { retrieve: async () => sub, update: async () => calls.push('marked') }, customers: { retrieve: async () => ({ email: user.email }) } };
  const route = load('app/api/stripe/webhook/route.ts', { 'next/server': next, '@/lib/plans': plans, '@/lib/legal': legal, '@/lib/stripe': { getStripe: () => stripe },
    '@/lib/subscriptions': { syncSubscription: async () => { calls.push('sync'); if (syncFails) throw Error('DB failure'); return { subscription: sub, status: payment === 'paid' ? 'active' : 'incomplete' }; } },
    '@/lib/mail': { sendMail: async data => { calls.push(data.idempotencyKey); return !mailFails; } }, '@/lib/contract-text': { contractConfirmation: () => 'contract' } });
  return { calls, post: () => route.POST({ headers: new Map([['stripe-signature', 'fake']]), text: async () => 'fake' }) };
}
test('webhook: invalid signature rejected, pending payments do not send contract', async () => {
  const bad = webhook({ signed: false }); assert.equal((await bad.post()).status, 400); assert.equal(bad.calls.length, 0);
  const pending = webhook({ payment: 'unpaid' }); assert.equal((await pending.post()).status, 200); assert.deepEqual(pending.calls, ['sync']);
});
test('webhook: successful payment confirms once; paid asynchronous event supported', async () => {
  for (const type of ['checkout.session.completed', 'checkout.session.async_payment_succeeded']) {
    const w = webhook({ type }); assert.equal((await w.post()).status, 200); assert.deepEqual(w.calls, ['sync', 'stellen-scan-contract-sub_test', 'marked']);
  }
  const duplicate = webhook({ confirmed: true }); await duplicate.post(); assert.deepEqual(duplicate.calls, ['sync']);
});
test('webhook: DB and email errors return 500 instead of acknowledging a failed operation', async () => {
  for (const opts of [{ syncFails: true }, { mailFails: true }]) { const w = webhook(opts); assert.equal((await w.post()).status, 500); assert.ok(!w.calls.includes('marked')); }
});

test('tariff change: past_due contract cannot change price; active contract uses proration', async () => {
  for (const status of ['past_due', 'active']) {
    const calls = [];
    const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { status, stripe_subscription_id: 'sub_test', price_id: 'price_month_test', plan: 'monat', comp: false } }) };
    const stripe = { subscriptions: { retrieve: async () => ({ ...subscription, items: { data: [{ id: 'si_test', price: { id: 'price_month_test' } }] } }), update: async (id, params) => { calls.push(params); return subscription; } }, prices: { retrieve: async () => ({ active: true, currency: 'eur', unit_amount: 890, recurring: { interval: 'month', interval_count: 1 } }) } };
    const route = load('app/api/subscription/route.ts', { 'next/server': next, '@/lib/plans': plans, '@/lib/supabase/server': { getUser: async () => ({ user, supabase: { from: () => q } }) }, '@/lib/supabase/service': {}, '@/lib/stripe': { getStripe: () => stripe, siteUrl: () => 'https://example.invalid' }, '@/lib/subscriptions': { minTermEnd: () => 1800000000, syncSubscription: async () => {} } });
    const res = await route.POST({ formData: async () => new Map([['plan', 'quartal']]) });
    if (status === 'past_due') { assert.match(res.url, /status=error/); assert.equal(calls.length, 0); }
    else { assert.match(res.url, /status=changed/); assert.equal(calls[0].proration_behavior, 'create_prorations'); assert.equal(calls[0].items[0].price, 'price_quarter_test'); }
  }
});

test('public cancellation and withdrawal: no login required, but no Stripe mutation without authenticated ownership', async () => {
  for (const [file, action] of [['app/kuendigen/actions.ts', 'cancelContract'], ['app/widerrufen/actions.ts', 'withdrawContract']]) {
    const calls = [];
    const service = { from(table) {
      if (table === 'subscriptions') { calls.push('unauthorized-read'); throw new Error('anonymous input must not look up a contract'); }
      const q = { select: () => q, eq: () => q, insert: () => { calls.push('stored'); return q; }, update: () => q, gte: () => q,
        single: async () => ({ data: { id: 'request', received_at: '2027-01-01T10:00:00Z' } }), then: resolve => Promise.resolve(resolve({ count: 0, error: null })) };
      return q;
    } };
    const mod = load(file, { '@/lib/supabase/service': { createServiceClient: () => service }, '@/lib/supabase/server': { getUser: async () => ({ user: null }) }, '@/lib/stripe': { getStripe: () => { calls.push('unauthorized-stripe'); throw Error('must not call Stripe'); } }, '@/lib/subscriptions': {}, '@/lib/plans': plans, '@/lib/legal': legal,
      '@/lib/form-guard': { clean: value => String(value ?? ''), EMAIL_RE: /@/, ipHash: async () => 'ip' }, '@/lib/mail': { sendMail: async () => true, notifyOperator: async () => { calls.push('operator'); return true; } } });
    const result = await mod[action]({}, new Map([['name', 'Test User'], ['email', user.email]]));
    assert.ok(result.done); assert.equal(result.done.mailSent, true); assert.deepEqual(calls, ['stored', 'operator']);
  }
});
