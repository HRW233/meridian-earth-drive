import { useState } from 'react';
import { ChevronRight, MapPin, Search, X } from 'lucide-react';
import { CITIES } from '../game/cities';
import type { City } from '../game/types';
import { Sheet } from './Sheet';

interface CitySheetProps {
  selectedId: string;
  mode: 'home' | 'drive';
  onSelect: (city: City) => void;
  onClose: () => void;
}

export function CitySheet({ selectedId, mode, onSelect, onClose }: CitySheetProps) {
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();
  const filtered = needle
    ? CITIES.filter((city) =>
        [city.name, city.country, city.region, city.road, city.tagline, city.countryCode].some((field) =>
          field.toLowerCase().includes(needle),
        ),
      )
    : CITIES;

  return (
    <Sheet
      eyebrow="World tour"
      title={mode === 'home' ? 'Choose a start' : 'Drive somewhere else'}
      description={
        mode === 'home'
          ? 'Each city begins on a real street. You can roam anywhere from there.'
          : 'Pick a new street. Your trip resets; your total odometer keeps counting.'
      }
      onClose={onClose}
    >
      <label className="city-search">
        <Search size={18} aria-hidden="true" />
        <span className="sr-only">Search cities</span>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search city, country or region"
          autoComplete="off"
          spellCheck={false}
        />
        {query && (
          <button type="button" className="city-search__clear" onClick={() => setQuery('')} aria-label="Clear search">
            <X size={16} />
          </button>
        )}
      </label>

      {filtered.length > 0 ? (
        <div className="city-list">
          {filtered.map((city) => {
            const selected = city.id === selectedId;
            return (
              <button
                type="button"
                key={city.id}
                className={`city-row ${selected ? 'is-selected' : ''}`}
                onClick={() => onSelect(city)}
                aria-current={selected ? 'true' : undefined}
              >
                <span className="city-row__code" aria-hidden="true">
                  {city.countryCode}
                </span>
                <span className="city-row__main">
                  <span className="city-row__top">
                    <strong>{city.name}</strong>
                    <span className="city-row__country">{city.country}</span>
                    {selected && <span className="city-row__badge">{mode === 'home' ? 'Start here' : 'You are here'}</span>}
                  </span>
                  <span className="city-row__tag">{city.tagline}</span>
                  <span className="city-row__road">
                    <MapPin size={12} aria-hidden="true" />
                    {city.road}
                  </span>
                </span>
                <ChevronRight size={18} className="city-row__chevron" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      ) : (
        <div className="city-empty">
          <p>No city matches “{query.trim()}”.</p>
          <button type="button" className="btn btn--soft btn--sm" onClick={() => setQuery('')}>
            Clear search
          </button>
        </div>
      )}
    </Sheet>
  );
}
