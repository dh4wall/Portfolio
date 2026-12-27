const KEY = 'flight-portfolio-shop';
export const save = { points: 0, unlocked: [], soft: true };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY))); } catch {}
export const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch {} };
