// Draws the illustrated demo pieces in demo/photos (transparent PNG "cutouts").
// Usage: node scripts/make-demo-photos.mjs
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const OUT = path.resolve('demo/photos');
fs.mkdirSync(OUT, { recursive: true });

const stroke = (c) => `stroke="${c}" stroke-width="1.2" stroke-linejoin="round"`;
const PIECES = {
  'white-tee': (c = '#f4f2ec', s = '#b9b5aa') => `
    <path d="M31 12 L42 8 Q50 15 58 8 L69 12 L89 27 L80 39 L71 32 L71 91 L29 91 L29 32 L20 39 L11 27 Z" fill="${c}" ${stroke(s)}/>
    <path d="M42 8 Q50 15 58 8" fill="none" ${stroke(s)}/>
    <text x="50" y="45" font-family="Arial" font-weight="700" font-size="7" text-anchor="middle" fill="#2f6b4f">DRIP</text>`,
  'navy-hoodie': (c = '#24304a', s = '#141b2b') => `
    <path d="M33 14 L44 9 Q50 4 56 9 L67 14 L80 22 L92 78 L82 81 L72 40 L72 93 L28 93 L28 40 L18 81 L8 78 L20 22 Z" fill="${c}" ${stroke(s)}/>
    <path d="M40 12 Q50 26 60 12" fill="none" ${stroke(s)}/><path d="M36 66 L64 66 L61 82 L39 82 Z" fill="none" ${stroke(s)}/>`,
  'denim-jacket': (c = '#5d7fa8', s = '#3d5677') => `
    <path d="M33 9 L44 5 Q50 11 56 5 L67 9 L80 18 L93 79 L83 82 L72 38 L72 88 L28 88 L28 38 L17 82 L7 79 L20 18 Z" fill="${c}" ${stroke(s)}/>
    <path d="M50 11 L50 88" ${stroke(s)}/><path d="M33 34 L45 34 M55 34 L67 34" ${stroke(s)}/>
    <circle cx="50" cy="40" r="1" fill="#d9c27a"/><circle cx="50" cy="55" r="1" fill="#d9c27a"/><circle cx="50" cy="70" r="1" fill="#d9c27a"/>`,
  'khaki-chinos': (c = '#c8b58f', s = '#9c8a66') => `
    <path d="M30 5 L70 5 L75 95 L57 95 L50 33 L43 95 L25 95 Z" fill="${c}" ${stroke(s)}/><path d="M30 12 L70 12" ${stroke(s)}/>`,
  'black-jeans': (c = '#2a2a2c', s = '#111') => `
    <path d="M31 5 L69 5 L73 95 L56 95 L50 34 L44 95 L27 95 Z" fill="${c}" ${stroke(s)}/><path d="M31 12 L69 12" stroke="#555" stroke-width="0.8"/>
    <path d="M36 14 Q40 22 46 18" fill="none" stroke="#555" stroke-width="0.8"/>`,
  'white-sneakers': (c = '#f6f5f0', s = '#a9a59b') => `
    <path d="M33 10 Q42 10 43 22 L44 66 Q44 90 31 90 Q19 90 20 70 L22 24 Q24 10 33 10 Z" fill="${c}" ${stroke(s)}/>
    <path d="M67 10 Q58 10 57 22 L56 66 Q56 90 69 90 Q81 90 80 70 L78 24 Q76 10 67 10 Z" fill="${c}" ${stroke(s)}/>
    <path d="M27 30 L38 30 M27 36 L38 36 M62 30 L73 30 M62 36 L73 36" stroke="#c9c5ba" stroke-width="1"/>`,
  'black-cap': (c = '#1f1f21', s = '#000') => `
    <path d="M20 62 Q20 28 50 26 Q80 28 80 62 Z" fill="${c}" ${stroke(s)}/>
    <path d="M12 63 Q50 72 92 63 Q94 70 88 72 Q50 84 14 72 Q8 70 12 63 Z" fill="#2b2b2e" ${stroke(s)}/>
    <text x="50" y="50" font-family="Arial" font-weight="700" font-size="9" text-anchor="middle" fill="#f2f1ec">D</text>`,
  'steel-watch': () => `
    <path d="M42 3 L58 3 L58 33 L42 33 Z M42 67 L58 67 L58 97 L42 97 Z" fill="#9aa0a6" stroke="#6b7177" stroke-width="1"/>
    <circle cx="50" cy="50" r="17" fill="#c9ced3" stroke="#6b7177" stroke-width="1.2"/>
    <circle cx="50" cy="50" r="13" fill="#1e2a33"/><path d="M50 50 L50 41 M50 50 L56 53" stroke="#f2f1ec" stroke-width="1.2"/>`,
};

for (const [name, draw] of Object.entries(PIECES)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="900" height="900">${draw()}</svg>`;
  await sharp(Buffer.from(svg)).png().toFile(path.join(OUT, `${name}.png`));
  console.log('wrote', name);
}
