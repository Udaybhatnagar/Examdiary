export const COLORS = {
  yellow: { bg: '#FFE97A', ink: '#F5C400', label: 'Yellow' },
  pink: { bg: '#FFD6E5', ink: '#F06595', label: 'Pink' },
  blue: { bg: '#CDEBFF', ink: '#4DABF7', label: 'Blue' },
  green: { bg: '#D3F3CD', ink: '#51CF66', label: 'Green' },
  purple: { bg: '#E6DAFF', ink: '#9775FA', label: 'Purple' },
  peach: { bg: '#FFE3C7', ink: '#FF922B', label: 'Peach' }
};
export const COLOR_KEYS = ['yellow', 'pink', 'blue', 'green', 'purple'];
export const ROTATIONS = ['-2deg', '1.5deg', '-1deg', '2deg', '-1.5deg', '1deg'];
export const BAR_INKS = ['#4DABF7', '#51CF66', '#F06595', '#F5C400', '#9775FA', '#FF922B'];

export const color = (key) => COLORS[key] || COLORS.yellow;

// "GATE CS 2027" -> "GATE CS"
export const shortName = (name = '') => name.replace(/\s+20\d\d$/, '').trim() || name;

// Stable pastel for any text (subjects, etc.)
export function colorFor(text = '') {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const keys = Object.keys(COLORS);
  return COLORS[keys[h % keys.length]];
}

export const pct = (done, total) => (total ? Math.round((done / total) * 100) : 0);
