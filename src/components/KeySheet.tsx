import { useState, type FormEvent } from 'react';
import { ExternalLink, Eye, EyeOff, KeyRound, Trash2 } from 'lucide-react';
import { maskKey } from '../game/googleMaps';
import { Sheet } from './Sheet';

interface KeySheetProps {
  intro?: string;
  submitLabel: string;
  savedKey?: string;
  onClose: () => void;
  onSaved: (key: string) => void;
  onRemove?: () => void;
}

const CONSOLE_URL = 'https://console.cloud.google.com/google/maps-apis/credentials';
const LIBRARY_URL = 'https://console.cloud.google.com/apis/library/maps-backend.googleapis.com';

export function KeySheet({ intro, submitLabel, savedKey, onClose, onSaved, onRemove }: KeySheetProps) {
  const [value, setValue] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const key = value.trim();
    if (key.length < 20 || /\s/.test(key)) {
      setError('That key looks incomplete. Paste the full key from Google Cloud Console.');
      return;
    }
    setError(null);
    onSaved(key);
  }

  return (
    <Sheet
      className="sheet--key"
      eyebrow="Google Maps setup"
      title="Connect Google Maps"
      description={intro ?? "Meridian drives on Google's photorealistic 3D map. Use your own Google Maps API key to start."}
      onClose={onClose}
    >
      <div className="key-links">
        <a className="btn btn--soft btn--sm" href={CONSOLE_URL} target="_blank" rel="noreferrer">
          <ExternalLink size={15} aria-hidden="true" /> Google Cloud Console
        </a>
        <a className="key-text-link" href={LIBRARY_URL} target="_blank" rel="noreferrer">
          Enable Maps JavaScript API <ExternalLink size={13} aria-hidden="true" />
        </a>
      </div>

      <ol className="key-steps">
        <li>
          <span className="key-step__num" aria-hidden="true">1</span>
          <div>
            <strong>Create a project and turn on billing</strong>
            <p>Google requires billing before it serves 3D map tiles.</p>
          </div>
        </li>
        <li>
          <span className="key-step__num" aria-hidden="true">2</span>
          <div>
            <strong>Enable “Maps JavaScript API”</strong>
            <p>The 3D library is part of the Maps JavaScript API.</p>
          </div>
        </li>
        <li>
          <span className="key-step__num" aria-hidden="true">3</span>
          <div>
            <strong>Create an API key and restrict it</strong>
            <p>Allow Maps JavaScript API. Add this site’s address under website restrictions.</p>
          </div>
        </li>
        <li>
          <span className="key-step__num" aria-hidden="true">4</span>
          <div>
            <strong>Paste the key here</strong>
            <p>It stays in this browser and goes only to Google Maps.</p>
          </div>
        </li>
      </ol>

      <p className="key-note">
        Billing must stay on. Google’s free monthly allowance covers 5,000 3D map loads; each drive uses one. Check Google’s
        current pricing.
      </p>

      <form className="key-form" onSubmit={handleSubmit} noValidate>
        <label className="field-label" htmlFor="maps-key-input">
          Google Maps API key
        </label>
        {savedKey && (
          <p className="key-saved">
            <KeyRound size={14} aria-hidden="true" />
            Saved on this device: <code>{maskKey(savedKey)}</code>
          </p>
        )}
        <div className={`key-field ${error ? 'has-error' : ''}`}>
          <KeyRound size={18} aria-hidden="true" className="key-field__icon" />
          <input
            id="maps-key-input"
            type={show ? 'text' : 'password'}
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              if (error) setError(null);
            }}
            placeholder={savedKey ? 'Paste a new key to replace it' : 'AIza…'}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'maps-key-error' : undefined}
          />
          <button
            type="button"
            className="key-field__eye"
            onClick={() => setShow((current) => !current)}
            aria-label={show ? 'Hide key' : 'Show key'}
            aria-pressed={show}
          >
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        {error && (
          <p className="field-error" id="maps-key-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn--primary btn--lg key-submit" disabled={value.trim().length === 0}>
          {submitLabel}
        </button>
        {savedKey && onRemove && (
          <button type="button" className="key-remove" onClick={onRemove}>
            <Trash2 size={14} aria-hidden="true" /> Remove saved key from this device
          </button>
        )}
      </form>
    </Sheet>
  );
}
