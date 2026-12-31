/** Direct Gmail REST API v1 outreach (draft creation & sending) using RFC 2822 base64url encoding. */

import { fetchWorkspaceApi } from './googleAuth';

export function encodeRfc2822ToBase64Url({ to, subject, bodyText }) {
  const mime = [
    `To: ${to}`,
    `Subject: ${subject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    bodyText,
  ].join('\r\n');
  let bin = '';
  for (const b of new TextEncoder().encode(mime)) {
    bin += String.fromCharCode(b);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function createGmailDraft({ to, subject, bodyText }) {
  const raw = encodeRfc2822ToBase64Url({ to, subject, bodyText });
  return await fetchWorkspaceApi(
    'https://gmail.googleapis.com/gmail/v1/users/me/drafts',
    {
      method: 'POST',
      body: JSON.stringify({ message: { raw } }),
    },
    { interactive: true }
  );
}

export async function sendGmailMessage({ to, subject, bodyText }) {
  const raw = encodeRfc2822ToBase64Url({ to, subject, bodyText });
  return await fetchWorkspaceApi(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    {
      method: 'POST',
      body: JSON.stringify({ raw }),
    },
    { interactive: true }
  );
}
