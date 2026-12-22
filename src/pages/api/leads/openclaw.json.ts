import type { APIRoute } from 'astro';
import { reportError } from '../../../utils/sentry';

const MAILGUN_API_URL = 'https://api.mailgun.net/v3';
const REQUIRED_FIELDS = [
  'name',
  'email',
  'company',
  'useCase',
  'teamSize',
  'timeline',
  'budget',
] as const;

const badRequest = (message: string, status = 400) =>
  new Response(JSON.stringify({ message }), {
    status,
    headers: {
      'Content-Type': 'application/json',
    },
  });

const normalizeEmailList = (value: string) =>
  value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

const renderEmailBody = (payload: Record<string, string>) => [
  'New OpenClaw Done-For-You lead',
  '',
  `Submitted at: ${payload.submittedAt}`,
  `Source: ${payload.source}`,
  '',
  `Name: ${payload.name}`,
  `Email: ${payload.email}`,
  `Company: ${payload.company}`,
  `Team size: ${payload.teamSize}`,
  `Timeline: ${payload.timeline}`,
  `Budget: ${payload.budget}`,
  '',
  'Use case:',
  payload.useCase,
].join('\n');

export const POST: APIRoute = async ({ request }) => {
  let body: Record<string, unknown>;

  try {
    body = await request.json();
  } catch {
    return badRequest('Invalid JSON payload.');
  }

  const payload = Object.fromEntries(
    Object.entries(body).map(([key, value]) => [key, typeof value === 'string' ? value.trim() : ''])
  ) as Record<string, string>;

  for (const field of REQUIRED_FIELDS) {
    if (!payload[field]) {
      return badRequest('Please fill all required fields.');
    }
  }

  if (!payload.email.includes('@')) {
    return badRequest('Please enter a valid email address.');
  }

  const mailgunApiKey = process.env.MAILGUN_API_KEY;
  const mailgunDomain = process.env.MAILGUN_DOMAIN || 'mg.gregagi.com';
  const mailgunFromEmail = process.env.MAILGUN_FROM_EMAIL || 'GregAGI Leads <forms@mg.gregagi.com>';
  const notifyEmails = normalizeEmailList(
    process.env.OPENCLAW_DFY_NOTIFY_EMAILS || 'kireevr1996@gmail.com,greg@gregagi.com'
  );

  if (!mailgunApiKey || !notifyEmails.length) {
    return badRequest('Lead form is temporarily unavailable. Please email greg@gregagi.com directly.', 503);
  }

  const mailgunBody = new URLSearchParams();
  mailgunBody.set('from', mailgunFromEmail);
  mailgunBody.set('subject', `New OpenClaw lead from ${payload.company}`);
  mailgunBody.set('text', renderEmailBody(payload));
  mailgunBody.set('h:Reply-To', payload.email);

  for (const email of notifyEmails) {
    mailgunBody.append('to', email);
  }

  const authHeader = `Basic ${Buffer.from(`api:${mailgunApiKey}`).toString('base64')}`;
  const response = await fetch(`${MAILGUN_API_URL}/${mailgunDomain}/messages`, {
    method: 'POST',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
    },
    body: mailgunBody.toString(),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('OpenClaw lead email send failed', {
      status: response.status,
      errorText,
    });
    reportError(new Error(`Lead email send failed with status ${response.status}`), '/api/leads/openclaw.json');
    return badRequest('Failed to send. Please try again or email greg@gregagi.com directly.', 502);
  }

  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
    },
  });
};
