// @ts-check
/** Renders the air card: the AQI band in words and symbol, readings, their source and time, and the hourly table. */
import { $, textEl } from './dom.js';
import { formatNumber } from './shared/limits.js';

/** @typedef {import('../../src/features/plan/view').PlanView} PlanView */

/** @param {number} value */
const micrograms = (value) => `${formatNumber(value)} µg/m³`;

/** @param {{ time: string, pm25: number }} hour */
const hourText = (hour) => `${hour.time} (${micrograms(hour.pm25)})`;

/**
 * Format cache age in seconds as a human-readable string.
 * @param {number} seconds
 */
function ageLabel(seconds) {
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  return `${Math.floor(seconds / 3600)} hr ago`;
}

/**
 * Freshness badge text and modifier class for the reading.
 * @param {PlanView['air']} air
 */
function freshnessBadge({ status, ageSeconds }) {
  if (status === 'offline-fallback') {
    return {
      text: 'Offline fallback — typical winter values (not live)',
      cls: 'tag freshness freshness--fallback',
    };
  }
  if (status === 'cached') {
    return {
      text: `Cached reading (${ageLabel(ageSeconds)})`,
      cls: 'tag freshness freshness--stale',
    };
  }
  return { text: 'Live reading', cls: 'tag freshness freshness--live' };
}

/**
 * Where the figures come from, and when a live reading was taken.
 * @param {PlanView['air']} air
 */
function sourceText({ source, takenAt }) {
  if (source !== 'live') {
    return 'Live data is unavailable right now, so these are typical winter values for this area, not a measurement.';
  }
  const when = takenAt ? `, taken at ${takenAt}, local time` : '';
  return `Live reading from the Open-Meteo Air Quality API${when}.`;
}

/**
 * Fill the air card from a plan reply.
 * @param {PlanView} view
 */
export function renderAir({ place, air, advisory }) {
  $('air-place', HTMLElement).textContent = place.region
    ? `${place.name}, ${place.region}`
    : place.name;
  const badge = freshnessBadge(air);
  const freshnessEl = $('air-freshness', HTMLElement);
  freshnessEl.textContent = badge.text;
  freshnessEl.className = badge.cls;
  $('air-band', HTMLElement).className = `band band--${air.band.key}`;
  $('air-symbol', HTMLElement).textContent = air.band.symbol;
  $('air-aqi', HTMLElement).textContent = formatNumber(air.aqi);
  $('air-label', HTMLElement).textContent = air.band.label;
  $('air-advisory', HTMLElement).textContent = advisory;
  $('air-pm25', HTMLElement).textContent = micrograms(air.pm25);
  $('air-pm10', HTMLElement).textContent = micrograms(air.pm10);
  $('air-dominant', HTMLElement).textContent = air.dominant;
  $('air-best', HTMLElement).textContent = hourText(air.best);
  $('air-worst', HTMLElement).textContent = hourText(air.worst);
  $('air-source', HTMLElement).textContent = sourceText(air);
  $('air-hours', HTMLElement).replaceChildren(
    ...air.hours.map((hour) => {
      const row = document.createElement('tr');
      const header = textEl('th', hour.time);
      header.setAttribute('scope', 'row');
      row.append(header, textEl('td', formatNumber(hour.pm25)));
      return row;
    }),
  );
}
