import { useState } from 'react';
import { KeyRound, Mail, MessageSquare, X } from 'lucide-react';
import GoogleAuthorizeButton from './GoogleAuthorizeButton';
import {
  getAccessToken,
  hasValidAccessToken,
  resolveGoogleClientId,
  revokeAccessToken,
  setRuntimeGoogleClientId,
} from '../services/googleAuth';

export default function SettingsModal({ open, runtimeConfig, onSave, onClose }) {
  const [geminiApiKey, setGeminiApiKey] = useState(runtimeConfig.geminiApiKey || '');
  const [geminiModel, setGeminiModel] = useState(runtimeConfig.geminiModel || 'gemini-2.5-flash');
  const [googleClientId, setGoogleClientId] = useState(
    runtimeConfig.googleClientId || resolveGoogleClientId()
  );
  const [twilioSid, setTwilioSid] = useState(runtimeConfig.twilioSid || '');
  const [twilioToken, setTwilioToken] = useState(runtimeConfig.twilioToken || '');
  const [twilioFrom, setTwilioFrom] = useState(runtimeConfig.twilioFrom || '');
  const [gmailStatus, setGmailStatus] = useState(hasValidAccessToken());
  const [authError, setAuthError] = useState('');

  if (!open) return null;

  function handleSave(e) {
    e.preventDefault();
    setRuntimeGoogleClientId(googleClientId.trim());
    onSave({
      geminiApiKey: geminiApiKey.trim(),
      geminiModel,
      googleClientId: googleClientId.trim(),
      twilioSid: twilioSid.trim(),
      twilioToken: twilioToken.trim(),
      twilioFrom: twilioFrom.trim(),
    });
    onClose();
  }

  async function handleAuthorizeGmail() {
    setAuthError('');
    try {
      setRuntimeGoogleClientId(googleClientId.trim());
      await getAccessToken({ interactive: true, prompt: 'consent' });
      setGmailStatus(true);
    } catch (err) {
      setAuthError(err.message);
    }
  }

  function handleDisconnectGmail() {
    revokeAccessToken();
    setGmailStatus(false);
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
            <KeyRound size={16} /> AI &amp; Outreach Settings
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <form className="panel-pad" onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <p className="inline-note" style={{ margin: 0 }}>
            Credentials entered here are held strictly in browser memory for your active session and are
            never saved to localStorage.
          </p>

          <div>
            <p className="section-label">Google Gemini AI</p>
            <div className="field-grid">
              <div className="field">
                <label htmlFor="cfg-gemini-key">Gemini API Key (Optional)</label>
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
                <label htmlFor="cfg-gemini-model">Model</label>
                <select
                  id="cfg-gemini-model"
                  className="select mono"
                  value={geminiModel}
                  onChange={(e) => setGeminiModel(e.target.value)}
                >
                  <option value="gemini-2.5-flash">gemini-2.5-flash</option>
                  <option value="gemini-2.5-pro">gemini-2.5-pro</option>
                  <option value="gemini-2.0-flash">gemini-2.0-flash</option>
                </select>
              </div>
            </div>
          </div>

          <div>
            <p className="section-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Mail size={12} /> Gmail Draft &amp; Send Outreach
            </p>
            <div className="field" style={{ marginBottom: 10 }}>
              <label htmlFor="cfg-google-client-id">Google OAuth Web Client ID</label>
              <input
                id="cfg-google-client-id"
                className="input mono"
                placeholder="1234567890-abc.apps.googleusercontent.com"
                value={googleClientId}
                onChange={(e) => setGoogleClientId(e.target.value)}
              />
            </div>
            {authError && (
              <div role="alert" className="flag-item high" style={{ marginBottom: 8 }}>
                {authError}
              </div>
            )}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <GoogleAuthorizeButton
                id="btn-auth-gmail-modal"
                label={gmailStatus ? 'Re-authorize Gmail' : 'Authorize Gmail Outreach'}
                onClick={handleAuthorizeGmail}
              />
              {gmailStatus && (
                <>
                  <span className="badge badge-green">Gmail Authorized</span>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={handleDisconnectGmail}>
                    Disconnect
                  </button>
                </>
              )}
            </div>
          </div>

          <div>
            <p className="section-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <MessageSquare size={12} /> Direct SMS Outreach (Optional Twilio)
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
                  placeholder="+15125550100"
                  value={twilioFrom}
                  onChange={(e) => setTwilioFrom(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button id="btn-save-settings" type="submit" className="btn btn-primary">
              Save Session Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
