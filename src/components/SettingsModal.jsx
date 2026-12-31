import { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, Mail, MessageSquare, SlidersHorizontal, X } from 'lucide-react';
import GoogleAuthorizeButton from './GoogleAuthorizeButton';
import {
  getAccessToken,
  hasValidAccessToken,
  revokeAccessToken,
  subscribeGmailAuth,
} from '../services/googleAuth';

export default function SettingsModal({ open, runtimeConfig, onSave, onClose }) {
  const [geminiApiKey, setGeminiApiKey] = useState(runtimeConfig.geminiApiKey || '');
  const [geminiModel, setGeminiModel] = useState(runtimeConfig.geminiModel || 'gemini-2.5-flash');
  const [hunterApiKey, setHunterApiKey] = useState(runtimeConfig.hunterApiKey || '');
  const [twilioSid, setTwilioSid] = useState(runtimeConfig.twilioSid || '');
  const [twilioToken, setTwilioToken] = useState(runtimeConfig.twilioToken || '');
  const [twilioFrom, setTwilioFrom] = useState(runtimeConfig.twilioFrom || '');
  const [gmailConnected, setGmailConnected] = useState(hasValidAccessToken());
  const [connecting, setConnecting] = useState(false);
  const [authError, setAuthError] = useState('');

  useEffect(() => {
    setGmailConnected(hasValidAccessToken());
    return subscribeGmailAuth(setGmailConnected);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setGeminiApiKey(runtimeConfig.geminiApiKey || '');
    setGeminiModel(runtimeConfig.geminiModel || 'gemini-2.5-flash');
    setHunterApiKey(runtimeConfig.hunterApiKey || '');
    setTwilioSid(runtimeConfig.twilioSid || '');
    setTwilioToken(runtimeConfig.twilioToken || '');
    setTwilioFrom(runtimeConfig.twilioFrom || '');
    setAuthError('');
  }, [open, runtimeConfig]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  function handleSave(e) {
    e.preventDefault();
    onSave({
      ...runtimeConfig,
      geminiApiKey: geminiApiKey.trim(),
      geminiModel,
      hunterApiKey: hunterApiKey.trim(),
      twilioSid: twilioSid.trim(),
      twilioToken: twilioToken.trim(),
      twilioFrom: twilioFrom.trim(),
    });
    onClose();
  }

  async function handleConnectGmail() {
    setAuthError('');
    setConnecting(true);
    try {
      await getAccessToken({ interactive: true, prompt: 'consent' });
      setGmailConnected(true);
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setConnecting(false);
    }
  }

  function handleDisconnectGmail() {
    revokeAccessToken();
    setGmailConnected(false);
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="panel-header">
          <h2 id="settings-modal-title" className="panel-title">
            <Mail size={16} /> Gmail &amp; Outreach Settings
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <form
          className="panel-pad"
          onSubmit={handleSave}
          style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
        >
          {/* Primary 1-Click Standard Google OAuth for Gmail (Zero API Keys!) */}
          <div className="guide-highlight-box" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
                <Mail size={15} /> Connect Gmail (No API Key Needed)
              </strong>
              {gmailConnected ? (
                <span className="badge badge-green">
                  <CheckCircle2 size={12} /> Connected
                </span>
              ) : (
                <span className="badge badge-neutral">Not Connected</span>
              )}
            </div>

            <p style={{ margin: 0, fontSize: 13, color: 'var(--ink-secondary)' }}>
              Sign in with your Google Account to save negotiation drafts or send emails directly
              from your Gmail. AutoScout AI always asks for your confirmation before creating or
              sending any message.
            </p>

            {authError && (
              <div role="alert" className="flag-item high">
                {authError}
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <GoogleAuthorizeButton
                id="btn-auth-gmail-modal"
                disabled={connecting}
                label={
                  connecting
                    ? 'Connecting Gmail…'
                    : gmailConnected
                    ? 'Reconnect Gmail with Google'
                    : 'Connect Gmail with Google'
                }
                onClick={handleConnectGmail}
              />
              {gmailConnected && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleDisconnectGmail}
                >
                  Disconnect
                </button>
              )}
            </div>
          </div>

          <p className="inline-note" style={{ margin: 0 }}>
            <strong>Zero API Bills Mode Active:</strong> Live car search (TrueCar Dealers, Carvana,
            Craigslist), model recommendations, Trim/Safety Guides, and Gmail outreach all work
            natively with <strong>no paid API keys required</strong>.
          </p>

          {/* Optional Advanced Keys tucked neatly away */}
          <details className="external-portals-details">
            <summary style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <SlidersHorizontal size={13} /> Optional Advanced Integrations (Email Finder / Twilio
              SMS / Gemini)
            </summary>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 14 }}>
              <div>
                <p className="section-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <KeyRound size={12} /> Protected-Site Dealer Email Lookup (Optional)
                </p>
                <p style={{ margin: '0 0 8px', fontSize: 12, color: 'var(--ink-secondary)' }}>
                  Open dealer sites &amp; major auto groups harvest automatically at $0. Add a free
                  Hunter.io key (25 searches/mo) or Gemini key (Google Search grounding) to look up
                  real Internet Sales emails on Cloudflare-protected sites too.
                </p>
                <div className="field-grid">
                  <div className="field">
                    <label htmlFor="cfg-hunter-key">Hunter.io API Key (Free Tier)</label>
                    <input
                      id="cfg-hunter-key"
                      type="password"
                      className="input mono"
                      placeholder="Optional — 25 free/mo"
                      value={hunterApiKey}
                      onChange={(e) => setHunterApiKey(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="cfg-gemini-key">Gemini API Key (Google Search)</label>
                    <input
                      id="cfg-gemini-key"
                      type="password"
                      className="input mono"
                      placeholder="AIza..."
                      value={geminiApiKey}
                      onChange={(e) => setGeminiApiKey(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="cfg-gemini-model">Gemini Model</label>
                    <select
                      id="cfg-gemini-model"
                      className="select mono"
                      value={geminiModel}
                      onChange={(e) => setGeminiModel(e.target.value)}
                    >
                      <option value="gemini-2.5-flash">gemini-2.5-flash</option>
                      <option value="gemini-2.5-pro">gemini-2.5-pro</option>
                    </select>
                  </div>
                </div>
              </div>

              <div>
                <p className="section-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <MessageSquare size={12} /> Direct SMS via Twilio (Optional)
                </p>
                <div className="field-grid">
                  <div className="field">
                    <label htmlFor="cfg-twilio-sid">Account SID</label>
                    <input
                      id="cfg-twilio-sid"
                      className="input mono"
                      placeholder="AC..."
                      value={twilioSid}
                      onChange={(e) => setTwilioSid(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="cfg-twilio-token">Auth Token</label>
                    <input
                      id="cfg-twilio-token"
                      type="password"
                      className="input mono"
                      placeholder="••••••"
                      value={twilioToken}
                      onChange={(e) => setTwilioToken(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="cfg-twilio-from">From Number</label>
                    <input
                      id="cfg-twilio-from"
                      className="input mono"
                      placeholder="+14045550100"
                      value={twilioFrom}
                      onChange={(e) => setTwilioFrom(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </div>
          </details>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Close
            </button>
            <button id="btn-save-settings" type="submit" className="btn btn-primary">
              Save
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
