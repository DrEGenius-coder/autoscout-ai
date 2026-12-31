/**
 * Direct Gmail REST API v1 outreach & async thread sync:
 * - Sends/drafts negotiation emails cleanly inside the same Gmail thread (threadId + In-Reply-To + References)
 * - Syncs incoming dealer replies from Gmail threads (or discovers threads by dealer email)
 * - Decodes MIME payloads and strips quoted previous messages so only the dealer's new quote is analyzed
 */

import { fetchWorkspaceApi } from './googleAuth.js';

export function encodeRfc2822ToBase64Url({ to, subject, bodyText, inReplyTo = '', references = '' }) {
  const cleanSubject =
    inReplyTo && !/^re:/i.test(String(subject || '').trim())
      ? `Re: ${subject}`
      : subject;
  const headers = [
    `To: ${to}`,
    `Subject: ${cleanSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
  ];
  if (inReplyTo) headers.push(`In-Reply-To: ${inReplyTo}`);
  if (references || inReplyTo) headers.push(`References: ${references || inReplyTo}`);
  const mime = [...headers, '', bodyText].join('\r\n');

  let bin = '';
  for (const b of new TextEncoder().encode(mime)) {
    bin += String.fromCharCode(b);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeBase64UrlToUtf8(data = '') {
  if (!data) return '';
  const b64 = String(data).replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
  const binary = atob(b64 + pad);
  const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
  return new TextDecoder('utf-8').decode(bytes);
}

/** Strip quoted previous messages & email signatures so only the dealer's new reply text remains. */
export function stripQuotedEmailReply(rawText = '') {
  const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
  const kept = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (/^On\s+.+wrote:\s*$/i.test(trimmed)) break;
    if (/^-{2,}\s*Original Message\s*-{2,}$/i.test(trimmed)) break;
    if (/^From:\s+.+@.+$/i.test(trimmed) && kept.length > 0) break;
    if (/^_{5,}$/.test(trimmed)) break;
    if (trimmed.startsWith('>')) continue;
    kept.push(line);
  }
  return kept
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function stripHtmlTags(html = '') {
  return String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|li|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

/** Recursively extract best plain-text body from a Gmail API message payload. */
export function extractPlainTextFromPayload(payload) {
  if (!payload) return '';
  if (payload.mimeType === 'text/plain' && payload.body?.data) {
    return decodeBase64UrlToUtf8(payload.body.data);
  }
  if (Array.isArray(payload.parts) && payload.parts.length > 0) {
    // Prefer text/plain first
    for (const part of payload.parts) {
      if (part.mimeType === 'text/plain' && part.body?.data) {
        return decodeBase64UrlToUtf8(part.body.data);
      }
    }
    // Recurse into nested multipart/*
    for (const part of payload.parts) {
      const nested = extractPlainTextFromPayload(part);
      if (nested) return nested;
    }
  }
  if (payload.mimeType === 'text/html' && payload.body?.data) {
    return stripHtmlTags(decodeBase64UrlToUtf8(payload.body.data));
  }
  if (payload.body?.data) {
    return decodeBase64UrlToUtf8(payload.body.data);
  }
  return '';
}

function getHeader(headers = [], name = '') {
  const target = name.toLowerCase();
  const hit = (headers || []).find((h) => String(h.name || '').toLowerCase() === target);
  return hit?.value || '';
}

/** Extract clean lowercase email address from an RFC-2822 From header ("Name <user@domain.com>"). */
export function extractEmailAddress(headerValue = '') {
  const raw = String(headerValue || '').trim();
  if (!raw) return '';
  const angle = raw.match(/<([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})>/);
  const plain = angle ? angle[1] : raw.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/)?.[1] || '';
  return plain.trim().toLowerCase();
}

/** Extract latest Gmail threadId, RFC Message-ID, subject & already-synced Gmail message IDs from a negotiation doc. */
export function getThreadSyncContext(negotiation = {}) {
  const log = Array.isArray(negotiation.outreach_log) ? negotiation.outreach_log : [];
  const msgs = Array.isArray(negotiation.messages) ? negotiation.messages : [];

  let threadId = '';
  let lastRfcMessageId = '';
  let lastSubject = '';
  const syncedMessageIds = new Set();

  for (const entry of log) {
    if (entry?.threadId) threadId = entry.threadId;
    if (entry?.rfcMessageId) lastRfcMessageId = entry.rfcMessageId;
    if (entry?.subject) lastSubject = entry.subject;
    if (entry?.id && entry.channel === 'gmail') syncedMessageIds.add(String(entry.id));
    if (entry?.gmail_message_id) syncedMessageIds.add(String(entry.gmail_message_id));
  }
  for (const m of msgs) {
    if (m?.gmail_message_id) syncedMessageIds.add(String(m.gmail_message_id));
  }

  return {
    threadId,
    lastRfcMessageId,
    lastSubject,
    syncedMessageIds,
  };
}

export async function createGmailDraft({
  to,
  subject,
  bodyText,
  threadId = '',
  inReplyTo = '',
  references = '',
}) {
  const raw = encodeRfc2822ToBase64Url({ to, subject, bodyText, inReplyTo, references });
  const res = await fetchWorkspaceApi(
    'https://gmail.googleapis.com/gmail/v1/users/me/drafts',
    {
      method: 'POST',
      body: JSON.stringify({
        message: {
          raw,
          ...(threadId ? { threadId } : {}),
        },
      }),
    },
    { interactive: true }
  );
  return {
    id: res?.id || '',
    messageId: res?.message?.id || '',
    threadId: res?.message?.threadId || threadId || '',
  };
}

export async function sendGmailMessage({
  to,
  subject,
  bodyText,
  threadId = '',
  inReplyTo = '',
  references = '',
}) {
  const raw = encodeRfc2822ToBase64Url({ to, subject, bodyText, inReplyTo, references });
  const res = await fetchWorkspaceApi(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    {
      method: 'POST',
      body: JSON.stringify({
        raw,
        ...(threadId ? { threadId } : {}),
      }),
    },
    { interactive: true }
  );
  return {
    id: res?.id || '',
    threadId: res?.threadId || threadId || '',
  };
}

const BOUNCE_FROM_RE = /\b(mailer-daemon|postmaster@|mail\s*delivery\s*subsystem|noreply-dmarc|daemon@)\b/i;
const BOUNCE_BODY_RE =
  /\b(delivery\s*status\s*notification|address\s*not\s*found|message\s*not\s*delivered|delivery\s*incomplete|undeliverable|user\s*unknown|mailbox\s*unavailable|recipient\s*address\s*rejected|550\s*5\.1\.1|550\s*5\.4\.1|554\s*5\.7\.1|does\s*not\s*exist|domain\s*not\s*found|wasn't\s*delivered\s*to)\b/i;

const AUTO_REPLY_SUBJECT_RE =
  /\b(auto[- ]?reply|automatic\s*reply|out\s*of\s*office|we\s*received\s*your|thank\s*you\s*for\s*(?:your\s*)?(?:contacting|inquiry|reaching\s*out|emailing)|inquiry\s*received)\b/i;

const AUTO_REPLY_BODY_RE =
  /\b(this\s*is\s*an?\s*auto(?:mated|matic)\s*(?:response|reply|message|email)|thank\s*you\s*for\s*(?:contacting|reaching\s*out|your\s*inquiry)|we\s*(?:have\s*)?received\s*your\s*(?:inquiry|message|request)|a\s*(?:member\s*of\s*our\s*team|sales\s*representative|specialist|concierge)\s*will\s*(?:be\s*in\s*touch|contact\s*you|reach\s*out|get\s*back\s*to\s*you)|currently\s*out\s*of\s*(?:the\s*)?office|please\s*do\s*not\s*reply\s*to\s*this\s*(?:automated|email))\b/i;

/**
 * Classify an incoming Gmail message inside a dealer thread as:
 *  - 'bounce': Mailer-Daemon / undeliverable error (bad dealer email)
 *  - 'auto_reply': Dealership CRM instant auto-acknowledgement or Out-of-Office with no real OTD quote
 *  - 'dealer_reply': Genuine human / price response from the dealer
 */
export function classifyIncomingGmailMessage({ from = '', subject = '', body = '', headers = [] } = {}) {
  const fromStr = String(from || '');
  const subjStr = String(subject || '');
  const bodyStr = String(body || '');

  if (BOUNCE_FROM_RE.test(fromStr) || BOUNCE_BODY_RE.test(`${subjStr}\n${bodyStr}`)) {
    return 'bounce';
  }

  // If the message contains a concrete car price ($10,000 - $150,000), treat as a real dealer quote even if templated
  const hasRealPrice = /\$\s*(?:[1-9]\d,\d{3}|[1-9]\d{4})\b/.test(bodyStr);
  if (hasRealPrice) {
    return 'dealer_reply';
  }

  const autoSubmitted = getHeader(headers, 'Auto-Submitted').toLowerCase();
  const precedence = getHeader(headers, 'Precedence').toLowerCase();
  const xAutoReply = getHeader(headers, 'X-Autoreply') || getHeader(headers, 'X-Autorespond');
  if (
    (autoSubmitted && autoSubmitted !== 'no') ||
    ['auto_reply', 'bulk', 'junk'].includes(precedence) ||
    Boolean(xAutoReply)
  ) {
    return 'auto_reply';
  }

  if (AUTO_REPLY_SUBJECT_RE.test(subjStr) || AUTO_REPLY_BODY_RE.test(bodyStr)) {
    return 'auto_reply';
  }

  return 'dealer_reply';
}

/**
 * Fetch any unread/unimported dealer replies from Gmail for a negotiation thread.
 * Looks up by saved Gmail threadId first, or discovers a matching thread by dealer_email or webform dealer/model match.
 * Separates genuine dealer replies from delivery bounces and CRM auto-responders.
 */
export async function fetchNewDealerReplies({
  negotiation,
  dealerEmailOverride = '',
  userEmail = '',
  interactive = true,
}) {
  const ctx = getThreadSyncContext(negotiation);
  const dealerEmail = String(dealerEmailOverride || negotiation.dealer_email || '').trim().toLowerCase();
  const log = Array.isArray(negotiation?.outreach_log) ? negotiation.outreach_log : [];
  const lastLogEntry = log[log.length - 1] || null;
  const latestWasWebform = lastLogEntry?.channel === 'webform';

  // If the latest outreach was a Web-Form submission (e.g. after a bounce), prefer searching for the new incoming rep reply
  let targetThreadId = latestWasWebform ? '' : ctx.threadId;

  if (!targetThreadId && !latestWasWebform && dealerEmail) {
    const q = `from:${dealerEmail}`;
    const listRes = await fetchWorkspaceApi(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${encodeURIComponent(q)}&maxResults=5`,
      {},
      { interactive }
    );
    const firstMsg = listRes?.messages?.[0];
    if (firstMsg?.threadId) {
      targetThreadId = firstMsg.threadId;
    }
  }

  if (!targetThreadId) {
    const webformEntry = [...log].reverse().find((e) => e?.channel === 'webform');
    if (webformEntry) {
      const modelWords = String(negotiation?.vehicle_label || '')
        .split(/\s+/)
        .slice(0, 3)
        .join(' ')
        .replace(/"/g, '')
        .trim();
      const dealerCore = String(negotiation?.dealer_name || '')
        .replace(/\(.*?\)/g, '')
        .replace(/"/g, '')
        .trim();
      const isCl = webformEntry.action === 'submitted_craigslist';
      const q = isCl
        ? `from:craigslist.org "${modelWords}" newer_than:7d -in:sent`
        : `"${dealerCore}" "${modelWords}" newer_than:7d -in:sent`;
      if (modelWords) {
        const listRes = await fetchWorkspaceApi(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${encodeURIComponent(q)}&maxResults=3`,
          {},
          { interactive }
        );
        const firstMsg = listRes?.messages?.[0];
        if (firstMsg?.threadId) {
          targetThreadId = firstMsg.threadId;
        }
      }
    }
  }

  if (!targetThreadId && ctx.threadId) {
    targetThreadId = ctx.threadId;
  }

  if (!targetThreadId) {
    return { threadId: '', replies: [], bounces: [], autoReplies: [], checked: false };
  }

  const threadRes = await fetchWorkspaceApi(
    `https://gmail.googleapis.com/gmail/v1/users/me/threads/${encodeURIComponent(targetThreadId)}?format=full`,
    {},
    { interactive }
  );

  const rawMsgs = Array.isArray(threadRes?.messages) ? threadRes.messages : [];
  const userLow = String(userEmail || '').trim().toLowerCase();
  const replies = [];
  const bounces = [];
  const autoReplies = [];

  for (const msg of rawMsgs) {
    const msgId = String(msg.id || '');
    if (!msgId || ctx.syncedMessageIds.has(msgId)) continue;

    const labels = Array.isArray(msg.labelIds) ? msg.labelIds : [];
    if (labels.includes('DRAFT')) continue;

    const headers = msg.payload?.headers || [];
    const fromHeader = getHeader(headers, 'From');
    const fromLow = fromHeader.toLowerCase();

    // Skip messages sent by the user themselves
    const isSentByUser =
      (userLow && fromLow.includes(userLow)) ||
      (labels.includes('SENT') && (!dealerEmail || !fromLow.includes(dealerEmail)));
    if (isSentByUser) continue;

    const rawBody = extractPlainTextFromPayload(msg.payload) || msg.snippet || '';
    const cleanedBody = stripQuotedEmailReply(rawBody);
    if (!cleanedBody) continue;

    const subject =
      getHeader(headers, 'Subject') || ctx.lastSubject || `Out-The-Door Offer — ${negotiation.vehicle_label}`;
    const item = {
      gmailMessageId: msgId,
      threadId: targetThreadId,
      rfcMessageId: getHeader(headers, 'Message-ID'),
      from: fromHeader,
      subject,
      date: getHeader(headers, 'Date'),
      body: cleanedBody.slice(0, 2500),
    };

    const kind = classifyIncomingGmailMessage({
      from: fromHeader,
      subject,
      body: cleanedBody,
      headers,
    });
    if (kind === 'bounce') {
      bounces.push(item);
    } else if (kind === 'auto_reply') {
      autoReplies.push(item);
    } else {
      replies.push(item);
    }
  }

  return {
    threadId: targetThreadId,
    replies,
    bounces,
    autoReplies,
    checked: true,
  };
}
