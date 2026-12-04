import { solarPosition } from './solar.js';
import { clock } from './model.js';

const dayMs = 86400000;
const minutesPerDay = 1440;
const clamp = (value, max) => Math.min(max, Math.max(0, value));
const monthName = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' });

export function createYearTimeline(select) {
  const plot = document.querySelector('#year-plot');
  const cursor = document.querySelector('#year-cursor');
  const input = document.querySelector('#year-moment');
  const months = document.querySelector('#year-months');
  const grid = document.querySelector('#year-grid');
  const canvas = document.querySelector('#year-light');
  let calendarYear, firstDay, days, lightKey, selectedDay, selectedMinute;

  function dateAt(day) {
    return new Date(firstDay + day * dayMs).toISOString().slice(0, 10);
  }

  function drawYear(year) {
    calendarYear = year;
    firstDay = Date.parse(year + '-01-01T00:00Z');
    days = 1 + (Date.parse(year + '-12-31T00:00Z') - firstDay) / dayMs;
    months.replaceChildren();
    grid.replaceChildren();
    for (let month = 1; month <= 12; month++) {
      const start = Date.parse(year + '-' + String(month).padStart(2, '0') + '-01T00:00Z');
      const next = new Date(start);
      next.setUTCMonth(next.getUTCMonth() + 1);
      const label = document.createElement('span');
      label.textContent = monthName.format(start);
      label.style.top = (100 * ((start + next.getTime()) / 2 - firstDay)) / (days * dayMs) + '%';
      months.append(label);
      const line = document.createElement('i');
      line.style.top = (100 * (start - firstDay)) / (days * dayMs) + '%';
      grid.append(line);
    }
  }

  function drawLight(site) {
    // Six-minute samples color the backdrop. Selection uses all 1,440 minutes.
    canvas.width = minutesPerDay / 6;
    canvas.height = days;
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(canvas.width, days);
    for (let day = 0; day < days; day++) {
      const date = dateAt(day);
      for (let x = 0; x < canvas.width; x++) {
        const z = solarPosition(date, x * 6 + 3, site).z;
        const i = (day * canvas.width + x) * 4;
        image.data[i] = z > 0 ? 249 - 18 * z : 74;
        image.data[i + 1] = z > 0 ? 240 - 52 * z : 95;
        image.data[i + 2] = z > 0 ? 209 - 90 * z : 99;
        image.data[i + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
  }

  function setSite(date, site) {
    const year = date.slice(0, 4);
    if (year !== calendarYear) drawYear(year);
    const key = [year, site.latitude, site.longitude, site.utcOffset].join('/');
    if (lightKey !== key) {
      drawLight(site);
      lightKey = key;
    }
  }

  function setMoment(date, minute) {
    selectedDay = (Date.parse(date + 'T00:00Z') - firstDay) / dayMs;
    selectedMinute = minute;
    const value = date + 'T' + clock(minute);
    if (input.value !== value) input.value = value;
    cursor.style.left = (100 * (minute + 0.5)) / minutesPerDay + '%';
    cursor.style.top = (100 * (selectedDay + 0.5)) / days + '%';
    plot.setAttribute('aria-label', 'Select a day and local time, ' + date + ' at ' + clock(minute));
  }

  function pick(event) {
    const rect = plot.getBoundingClientRect();
    const day = clamp(Math.floor(((event.clientY - rect.top) / rect.height) * days), days - 1);
    const minute = clamp(Math.floor(((event.clientX - rect.left) / rect.width) * minutesPerDay), 1439);
    select(dateAt(day), minute);
  }
  plot.onpointerdown = (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    plot.setPointerCapture(event.pointerId);
    plot.focus({ preventScroll: true });
    pick(event);
  };
  plot.onpointermove = (event) => {
    if (plot.hasPointerCapture(event.pointerId)) pick(event);
  };
  plot.onkeydown = (event) => {
    let day = selectedDay, minute = selectedMinute;
    switch (event.key) {
      case 'ArrowLeft': minute--; break;
      case 'ArrowRight': minute++; break;
      case 'ArrowUp': day--; break;
      case 'ArrowDown': day++; break;
      default: return;
    }
    event.preventDefault();
    select(dateAt(clamp(day, days - 1)), clamp(minute, 1439));
  };
  input.onchange = () => {
    if (!input.reportValidity()) {
      setMoment(dateAt(selectedDay), selectedMinute);
      return;
    }
    const [date, time] = input.value.split('T');
    const [hours, minutes] = time.split(':').map(Number);
    select(date, hours * 60 + minutes);
  };
  return { setSite, setMoment };
}
