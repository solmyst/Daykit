// Pure helpers for the second wave of tools. No DOM access so Node tests can import this file.
const num = (value, label) => {
  if (String(value).trim() === '' || !Number.isFinite(Number(value))) throw Error(`${label} must be a valid number.`);
  return Number(value);
};
const range = (value, label, min, max) => {
  const n = num(value, label);
  if (n < min || n > max) throw Error(`${label} must be between ${min} and ${max}.`);
  return n;
};
const money = n => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pad = n => String(n).padStart(2, '0');

// Uniform random integer in [0, n) using rejection sampling (no modulo bias).
export function randomInt(n) {
  const limit = 2 ** 32 - (2 ** 32 % n);
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf); while (buf[0] >= limit);
  return buf[0] % n;
}

function utf8FromBase64Url(part) {
  const b64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(b64), c => c.charCodeAt(0)));
}

export function jwtDecode(text) {
  const parts = text.trim().replace(/^Bearer\s+/i, '').split('.');
  if (parts.length !== 3) throw Error('A JWT has three dot-separated parts.');
  let header, payload;
  try { header = JSON.parse(utf8FromBase64Url(parts[0])); payload = JSON.parse(utf8FromBase64Url(parts[1])); }
  catch { throw Error('This token could not be decoded. Check that you pasted the whole JWT.'); }
  const when = key => typeof payload[key] === 'number' ? `\n${key}: ${new Date(payload[key] * 1000).toISOString()}` : '';
  return `Header\n${JSON.stringify(header, null, 2)}\n\nPayload\n${JSON.stringify(payload, null, 2)}\n${when('iat')}${when('nbf')}${when('exp')}\n\nThe signature is not verified. Never trust a token because it decodes.`.replace(/\n{3,}/g, '\n\n');
}

export function timestamp(text) {
  const t = text.trim();
  let ms;
  if (!t) ms = Date.now();
  else if (/^-?\d+(\.\d+)?$/.test(t)) ms = Math.abs(Number(t)) >= 1e11 ? Number(t) : Number(t) * 1000;
  else ms = Date.parse(t);
  const d = new Date(ms);
  if (!Number.isFinite(ms) || Number.isNaN(d.getTime())) throw Error('Enter a Unix timestamp (seconds or milliseconds) or a date like 2026-01-31 14:30.');
  return `Unix seconds: ${Math.floor(ms / 1000)}\nUnix milliseconds: ${Math.floor(ms)}\nUTC (ISO 8601): ${d.toISOString()}\nYour time zone: ${d.toString()}`;
}

export function numberBase(text, option = 'auto') {
  if (option === 'default') option = 'auto';
  let t = text.trim().replace(/[_\s]/g, '').toLowerCase();
  if (!t) throw Error('Enter a number.');
  let base = option === 'auto' ? 10 : Number(option);
  const negative = t.startsWith('-');
  if (negative) t = t.slice(1);
  const prefix = { '0x': 16, '0b': 2, '0o': 8 }[t.slice(0, 2)];
  if (prefix && (option === 'auto' || prefix === base)) { base = prefix; t = t.slice(2); }
  const digits = '0123456789abcdef'.slice(0, base);
  if (!t || [...t].some(c => !digits.includes(c))) throw Error(`This is not a valid base-${base} number.`);
  if (t.length > 64) throw Error('Use at most 64 digits.');
  let value = 0n;
  for (const c of t) value = value * BigInt(base) + BigInt(digits.indexOf(c));
  if (negative) value = -value;
  return [['Binary', 2], ['Octal', 8], ['Decimal', 10], ['Hexadecimal', 16]].map(([name, b]) => `${name}: ${value.toString(b)}`).join('\n');
}

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©', reg: '®', trade: '™', hellip: '…', mdash: '—', ndash: '–', euro: '€', pound: '£', yen: '¥' };
export function htmlEntities(text, option = 'default') {
  if (option === 'decode') {
    return text.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]+));/gi, (m, dec, hex, name) => {
      if (name) return entities[name.toLowerCase()] ?? m;
      const code = dec ? Number(dec) : parseInt(hex, 16);
      return code >= 0x20 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : m;
    });
  }
  return text.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export function colorConvert(text) {
  const t = text.trim().toLowerCase();
  let r, g, b, m;
  if ((m = t.match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/))) {
    const h = m[1].length === 3 ? [...m[1]].map(c => c + c).join('') : m[1];
    [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
  } else if ((m = t.match(/^rgb\(\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*\)$/))) {
    [r, g, b] = m.slice(1).map(Number);
    if ([r, g, b].some(v => v > 255)) throw Error('RGB values must be between 0 and 255.');
  } else if ((m = t.match(/^hsl\(\s*(\d{1,3})\s*[, ]\s*(\d{1,3})%\s*[, ]\s*(\d{1,3})%\s*\)$/))) {
    const [h, s, l] = [Number(m[1]), Number(m[2]) / 100, Number(m[3]) / 100];
    if (h > 360 || s > 1 || l > 1) throw Error('Use hue 0–360 and saturation/lightness 0–100%.');
    const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    [r, g, b] = [f(0), f(8), f(4)].map(v => Math.round(v * 255));
  } else throw Error('Enter a color like #1a7f5a, rgb(26, 127, 90) or hsl(155, 66%, 30%).');
  const [rn, gn, bn] = [r, g, b].map(v => v / 255), max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn), d = max - min, l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) h = max === rn ? ((gn - bn) / d + 6) % 6 : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4;
  return `HEX: #${[r, g, b].map(v => pad(v.toString(16))).join('')}\nRGB: rgb(${r}, ${g}, ${b})\nHSL: hsl(${Math.round(h * 60)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}

export function slugify(text) {
  return text.split(/\r?\n/).map(l => l.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')).join('\n');
}

export function removeLineBreaks(text, option = 'default') {
  if (option === 'paragraphs') return text.trim().split(/\r?\n\s*\r?\n/).map(p => p.replace(/\s*\r?\n\s*/g, ' ').trim()).filter(Boolean).join('\n\n');
  return text.replace(/\s*\r?\n\s*/g, ' ').trim();
}

const lorem = ['Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.', 'Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.', 'Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.', 'Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.', 'Curabitur pretium tincidunt lacus, nulla gravida orci a odio, nullam varius turpis et commodo pharetra.'];
export function loremIpsum(option = 'default') {
  const n = option === 'default' ? 3 : Number(option);
  if (!Number.isInteger(n) || n < 1 || n > 20) throw Error('Choose 1 to 20 paragraphs.');
  return Array.from({ length: n }, (_, i) => Array.from({ length: 4 }, (_, j) => lorem[(i + j) % lorem.length]).join(' ')).join('\n\n');
}

export function pickRandom(text, option = 'default') {
  const items = text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const count = option === 'default' ? 1 : Number(option);
  if (!items.length) throw Error('Enter at least one name or item, one per line.');
  if (count > items.length) throw Error(`You asked for ${count} picks but the list has ${items.length} items.`);
  const pool = [...items], picks = [];
  for (let i = 0; i < count; i++) picks.push(pool.splice(randomInt(pool.length), 1)[0]);
  return picks.map((p, i) => count > 1 ? `${i + 1}. ${p}` : p).join('\n');
}

export async function jsonToCsv(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw Error('This JSON is invalid. Check quotes, commas, and brackets.'); }
  if (!Array.isArray(data)) data = [data];
  if (!data.length || data.some(r => r === null || typeof r !== 'object' || Array.isArray(r))) throw Error('Use a JSON array of objects, like [{"name":"Alex"}].');
  const columns = [...new Set(data.flatMap(Object.keys))];
  const rows = data.map(r => columns.map(c => r[c] !== null && typeof r[c] === 'object' ? JSON.stringify(r[c]) : r[c] ?? ''));
  const { default: Papa } = await import('papaparse');
  // escapeFormulae stops spreadsheets from running cells that begin with = + - @
  return Papa.unparse({ fields: columns, data: rows }, { escapeFormulae: true, newline: '\n' });
}

export const extraText = {
  'jwt-decoder': text => jwtDecode(text),
  'timestamp-converter': text => timestamp(text),
  'number-base': (text, option) => numberBase(text, option),
  'html-entities': (text, option) => htmlEntities(text, option),
  'color-converter': text => colorConvert(text),
  'slug-generator': text => slugify(text),
  'remove-line-breaks': (text, option) => removeLineBreaks(text, option),
  'lorem-ipsum': (_, option) => loremIpsum(option),
  'random-picker': (text, option) => pickRandom(text, option),
  'json-to-csv': text => jsonToCsv(text),
};

// Age: calendar years/months/days between two YYYY-MM-DD dates (UTC math, no time zones involved).
export function age(birth, asOf) {
  const parse = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); const d = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); if (!d || d.toISOString().slice(0, 10) !== s) throw Error('Choose valid dates.'); return d; };
  const b = parse(birth), t = parse(asOf);
  if (b > t) throw Error('The birth date must be on or before the other date.');
  // Whole months first, then leftover days from the birth day clamped to that month's length (31 Jan + 1 month = 28/29 Feb).
  let total = (t.getUTCFullYear() - b.getUTCFullYear()) * 12 + t.getUTCMonth() - b.getUTCMonth();
  if (t.getUTCDate() < b.getUTCDate()) total--;
  const am = b.getUTCMonth() + total, ay = b.getUTCFullYear() + Math.floor(am / 12), amo = ((am % 12) + 12) % 12;
  const anchor = Date.UTC(ay, amo, Math.min(b.getUTCDate(), new Date(Date.UTC(ay, amo + 1, 0)).getUTCDate()));
  const years = Math.floor(total / 12), months = total % 12, days = Math.round((t - anchor) / 864e5);
  let next = Date.UTC(t.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate());
  if (new Date(next).getUTCMonth() !== b.getUTCMonth()) next = Date.UTC(t.getUTCFullYear(), 1, 28); // 29 Feb birthdays
  if (next < t.getTime()) next = Date.UTC(t.getUTCFullYear() + 1, b.getUTCMonth(), b.getUTCDate());
  const totalDays = Math.round((t - b) / 864e5);
  return `${years} years, ${months} months, ${days} days\n${totalDays.toLocaleString('en-US')} days in total\nNext birthday in ${Math.round((next - t.getTime()) / 864e5)} days`;
}
const todayLocal = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

// Data-driven forms: the workspace renders `fields` and shows run(values).
const n = (key, label, value, extra = {}) => ({ key, label, type: 'number', value, ...extra });
export const calcSpecs = {
  'loan-emi': {
    fields: [n('p', 'Loan amount', '500000', { min: 0 }), n('r', 'Yearly interest rate (%)', '9', { step: 0.1 }), n('y', 'Loan term (years)', '5', { step: 0.5 })],
    run(v) {
      const P = range(v.p, 'Loan amount', 0.01, 1e12), r = range(v.r, 'Interest rate', 0, 100), y = range(v.y, 'Loan term', 1 / 12, 50), months = Math.round(y * 12), i = r / 1200;
      const emi = i === 0 ? P / months : P * i * (1 + i) ** months / ((1 + i) ** months - 1), total = emi * months;
      return `Monthly payment (EMI): ${money(emi)}\nTotal interest: ${money(total - P)}\nTotal payment: ${money(total)}\nNumber of payments: ${months}\nAssumes a fixed rate, equal monthly payments and no fees.`;
    },
  },
  bmi: {
    fields: [{ key: 'u', label: 'Units', type: 'select', value: 'metric', options: [['metric', 'Metric (cm, kg)'], ['imperial', 'Imperial (inches, pounds)']] }, n('h', 'Height (cm, or inches if imperial)', '170', { min: 0 }), n('w', 'Weight (kg, or pounds if imperial)', '65', { min: 0 })],
    run(v) {
      const imp = v.u === 'imperial', h = range(v.h, 'Height', imp ? 20 : 50, imp ? 100 : 260), w = range(v.w, 'Weight', imp ? 22 : 10, imp ? 1100 : 500);
      const bmi = imp ? 703 * w / (h * h) : w / ((h / 100) ** 2);
      const cat = bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Healthy weight' : bmi < 30 ? 'Overweight' : 'Obesity';
      return `BMI: ${bmi.toFixed(1)}\nCategory (WHO adult ranges): ${cat}\nBMI is a rough screening number for adults. It is not a diagnosis; ask a health professional about your health.`;
    },
  },
  'age-calculator': {
    fields: [{ key: 'b', label: 'Date of birth', type: 'date', value: '' }, { key: 't', label: 'Age on (leave empty for today)', type: 'date', value: '' }],
    run: v => age(v.b, v.t || todayLocal()),
  },
  'discount-tax': {
    fields: [n('p', 'Original price', '1000', { min: 0 }), n('d', 'Discount (%)', '20', { min: 0, max: 100 }), n('t', 'Tax or GST (%)', '18', { min: 0 })],
    run(v) {
      const p = range(v.p, 'Price', 0, 1e12), d = range(v.d, 'Discount', 0, 100), t = range(v.t, 'Tax', 0, 100);
      const off = p * d / 100, net = p - off, tax = net * t / 100;
      return `You save: ${money(off)}\nPrice after discount: ${money(net)}\nTax: ${money(tax)}\nFinal price: ${money(net + tax)}\nTax is applied after the discount.`;
    },
  },
  'tip-split': {
    fields: [n('b', 'Bill amount', '2400', { min: 0 }), n('t', 'Tip (%)', '10', { min: 0 }), n('n', 'People', '4', { min: 1, step: 1 })],
    run(v) {
      const b = range(v.b, 'Bill', 0, 1e9), t = range(v.t, 'Tip', 0, 100), people = range(v.n, 'People', 1, 1000);
      if (!Number.isInteger(people)) throw Error('People must be a whole number.');
      const tip = b * t / 100;
      return `Tip: ${money(tip)}\nTotal: ${money(b + tip)}\nEach person pays: ${money((b + tip) / people)}`;
    },
  },
  'compound-interest': {
    fields: [n('p', 'Starting amount', '10000', { min: 0 }), n('c', 'Monthly contribution', '500', { min: 0 }), n('r', 'Yearly return (%)', '8', { step: 0.1 }), n('y', 'Years', '10', { step: 1 })],
    run(v) {
      const p = range(v.p, 'Starting amount', 0, 1e12), c = range(v.c, 'Monthly contribution', 0, 1e9), r = range(v.r, 'Return', 0, 100), y = range(v.y, 'Years', 1, 60), months = Math.round(y * 12), i = r / 1200;
      const growth = (1 + i) ** months, fv = p * growth + (i === 0 ? c * months : c * (growth - 1) / i), put = p + c * months;
      return `Future value: ${money(fv)}\nTotal you put in: ${money(put)}\nGrowth: ${money(fv - put)}\nAssumes a constant return compounded monthly, with contributions at month end. Real returns vary and are not guaranteed.`;
    },
  },
};
