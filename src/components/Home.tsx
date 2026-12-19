import { ArrowUpRight, ChevronDown, Route, SlidersHorizontal } from 'lucide-react';
import { formatDistance } from '../lib/format';
import type { City, Settings } from '../game/types';
import { Brand } from './Brand';

interface HomeProps {
  selectedCity: City;
  odometerM: number;
  settings: Settings;
  hasKey: boolean;
  usingEnvKey: boolean;
  onStart: () => void;
  onChooseCity: () => void;
  onOpenSettings: () => void;
}

export function Home({
  selectedCity,
  odometerM,
  settings,
  hasKey,
  usingEnvKey,
  onStart,
  onChooseCity,
  onOpenSettings,
}: HomeProps) {
  return (
    <main className="home">
      <div className="home__backdrop" aria-hidden="true">
        <img
          className="home__image"
          src={`${import.meta.env.BASE_URL}images/hero.webp`}
          width={900}
          height={1666}
          alt=""
          fetchPriority="high"
          decoding="async"
        />
        <div className="home__shade" />
      </div>

      <header className="home__nav">
        <Brand />
        <div className="home__nav-actions">
          {odometerM >= 10 && (
            <div className="odo-chip" title="Total distance driven on this device">
              <Route size={14} aria-hidden="true" />
              <span>{formatDistance(odometerM, settings.units)}</span>
              <small>driven</small>
            </div>
          )}
          <button type="button" className="icon-btn icon-btn--on-image" onClick={onOpenSettings} aria-label="Settings">
            <SlidersHorizontal size={19} />
          </button>
        </div>
      </header>

      <section className="home__content">
        <p className="home__kicker">
          <span className="home__kicker-dot" aria-hidden="true" />
          3D Earth by Google Maps
        </p>
        <h1 className="home__title">
          Drive the
          <span>real world.</span>
        </h1>
        <p className="home__lede">
          Take a 3D sports coupe across photorealistic Earth. Pick a city, hold the throttle, and drive down real streets.
        </p>

        <div className="home__actions">
          <button type="button" className="btn btn--primary btn--hero" onClick={onStart}>
            {hasKey ? 'Start driving' : 'Connect Google Maps'}
            <ArrowUpRight size={21} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="city-pick"
            onClick={onChooseCity}
            aria-label={`Start city: ${selectedCity.name}, ${selectedCity.country}. Change city.`}
          >
            <span className="city-pick__code" aria-hidden="true">
              {selectedCity.countryCode}
            </span>
            <span className="city-pick__text">
              <small>Start in</small>
              <strong>{selectedCity.name}</strong>
            </span>
            <ChevronDown size={18} className="city-pick__chevron" aria-hidden="true" />
          </button>
        </div>

        <p className="home__note">
          {hasKey
            ? usingEnvKey
              ? 'Google Maps is connected by this site. No setup needed.'
              : 'Google Maps key saved on this device.'
            : 'Uses your own Google Maps key. Setup takes about two minutes.'}
        </p>
      </section>

      <footer className="home__footer">
        <span>Concept image shown.</span>
        {!hasKey && <span>Live 3D Earth loads after Google Maps is connected.</span>}
      </footer>
    </main>
  );
}
