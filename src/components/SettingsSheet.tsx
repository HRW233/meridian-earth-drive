import type { ReactNode } from 'react';
import { KeyRound, LogOut } from 'lucide-react';
import { maskKey } from '../game/googleMaps';
import type { CameraMode, Settings, SpeedUnit } from '../game/types';
import { Sheet } from './Sheet';

interface SettingsSheetProps {
  settings: Settings;
  context: 'home' | 'drive';
  envKeyConfigured: boolean;
  storedKey: string;
  onChange: (next: Settings) => void;
  onManageKey: () => void;
  onEndDrive?: () => void;
  onClose: () => void;
}

interface Choice<T extends string> {
  value: T;
  label: string;
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Choice<T>[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="setting-block">
      <span className="setting-label">{label}</span>
      <div className="segmented" role="group" aria-label={label}>
        {options.map((option) => (
          <button
            type="button"
            key={option.value}
            className={`segmented__item ${value === option.value ? 'is-active' : ''}`}
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function SwitchRow({
  label,
  helper,
  checked,
  onChange,
}: {
  label: string;
  helper: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className="setting-row setting-row--switch"
      onClick={() => onChange(!checked)}
    >
      <span className="setting-text">
        <span className="setting-label">{label}</span>
        <span className="setting-help">{helper}</span>
      </span>
      <span className={`switch ${checked ? 'is-on' : ''}`} aria-hidden="true">
        <span className="switch__thumb" />
      </span>
    </button>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="settings-section" aria-label={title}>
      <h3 className="settings-section__title">{title}</h3>
      {children}
    </section>
  );
}

const SPEED_UNITS: Choice<SpeedUnit>[] = [
  { value: 'kmh', label: 'km/h' },
  { value: 'mph', label: 'mph' },
];

const CAMERAS: Choice<CameraMode>[] = [
  { value: 'close', label: 'Close' },
  { value: 'chase', label: 'Chase' },
  { value: 'wide', label: 'Wide' },
];

export function SettingsSheet({
  settings,
  context,
  envKeyConfigured,
  storedKey,
  onChange,
  onManageKey,
  onEndDrive,
  onClose,
}: SettingsSheetProps) {
  const update = <K extends keyof Settings>(key: K, value: Settings[K]) => onChange({ ...settings, [key]: value });
  const year = new Date().getFullYear();

  return (
    <Sheet
      className="sheet--settings"
      eyebrow="Preferences"
      title="Settings"
      description="Tune the view, sound and driving feel."
      onClose={onClose}
    >
      <Section title="View and units">
        <Segmented label="Speed and distance" value={settings.units} options={SPEED_UNITS} onChange={(value) => update('units', value)} />
        <Segmented label="Camera distance" value={settings.camera} options={CAMERAS} onChange={(value) => update('camera', value)} />
        <SwitchRow
          label="Road labels"
          helper="Show street and place names over the 3D map."
          checked={settings.labels}
          onChange={(value) => update('labels', value)}
        />
      </Section>

      <Section title="Driving feel">
        <SwitchRow
          label="Engine sound"
          helper="Synthesized engine note and road noise. Starts when you drive."
          checked={settings.sound}
          onChange={(value) => update('sound', value)}
        />
        <SwitchRow
          label="Performance mode"
          helper="Uses less memory and less detail on older phones."
          checked={settings.lowPower}
          onChange={(value) => update('lowPower', value)}
        />
        <SwitchRow
          label="Flip car 180°"
          helper="Turns the 3D car model around if it faces the wrong way."
          checked={settings.flipCar}
          onChange={(value) => update('flipCar', value)}
        />
      </Section>

      <Section title="Google Maps">
        {envKeyConfigured ? (
          <p className="settings-key-note">This site supplies its own Google Maps API key.</p>
        ) : (
          <div className="settings-key">
            <div className="settings-key__text">
              <span className="setting-label">{storedKey ? 'Saved API key' : 'No API key saved'}</span>
              <span className="setting-help">
                {storedKey ? <code>{maskKey(storedKey)}</code> : 'Add a key to load the 3D map.'}
              </span>
            </div>
            <button type="button" className="btn btn--soft btn--sm" onClick={onManageKey}>
              <KeyRound size={15} aria-hidden="true" /> {storedKey ? 'Replace key' : 'Add key'}
            </button>
          </div>
        )}
      </Section>

      {context === 'drive' && onEndDrive && (
        <button type="button" className="danger-row" onClick={onEndDrive}>
          <span className="setting-text">
            <span className="setting-label">End drive</span>
            <span className="setting-help">Return to the title screen. Your odometer is saved.</span>
          </span>
          <LogOut size={18} aria-hidden="true" />
        </button>
      )}

      <div className="settings-foot">
        <span>Map data ©{year} Google</span>
        <span>Meridian 1.0</span>
      </div>
    </Sheet>
  );
}
