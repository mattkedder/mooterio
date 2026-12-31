/**
 * Si Muter, the level mascot: a small MTB tyre whose bike gear changes with every level name.
 * Plain SVG text, so all ten looks weigh a few KB and need no image files.
 */
export const TILE = '#EAF3DE';
const K='#1D2420',L='#B8F03A',W='#FFFFFF',S='#B3B3B3',R='#E24B4A',B='#378ADD',Y='#EF9F27';
const o=`stroke="${K}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"`;
const eyes=`<circle cx="50" cy="64" r="3.4" fill="${K}"/><circle cx="66" cy="64" r="3.4" fill="${K}"/><circle cx="51.2" cy="62.8" r="1.1" fill="${W}"/><circle cx="67.2" cy="62.8" r="1.1" fill="${W}"/>`;
const shades=`<path d="M40 59h36v4q0 7 -8 7t-8 -7h-4q-1 7 -8 7t-8 -7z" fill="${K}"/><path d="M45 62h5" stroke="${B}" stroke-width="2" stroke-linecap="round"/>`;
const knob=Array.from({length:20},(_,i)=>`<rect x="56" y="30.5" width="4" height="5" rx="1" fill="${K}" transform="rotate(${i*18} 58 67)"/>`).join('');
const body = (hat: string, tool: string, face = eyes) => `<g stroke="${K}" stroke-width="4" stroke-linecap="round" fill="none"><path d="M50 98v8h-5M66 98v8h5M88 72l9 3M28 72l-8 5"/></g>${knob}<circle cx="58" cy="67" r="29" fill="${L}" stroke="${K}" stroke-width="7"/><circle cx="58" cy="67" r="25" fill="none" stroke="${W}" stroke-width="2"/>${face}<path d="M51 74q7 7 14 0" fill="none" stroke="${K}" stroke-width="2.6" stroke-linecap="round"/><circle cx="43" cy="72" r="2.8" fill="#F0997B"/><circle cx="73" cy="72" r="2.8" fill="#F0997B"/>${hat}${tool}<circle cx="98" cy="75" r="4" fill="${L}" ${o}/>`;
const helm = (c: string)=>`<path d="M29 50Q31 25 59 25Q85 26 87 50Q58 41 29 50z" fill="${c}" ${o}/><path d="M46 31l-4 11M58 29v11M71 31l4 11" stroke="${K}" stroke-width="4" stroke-linecap="round"/>`;
const cap = (c: string, s: string)=>`<path d="M32 49Q34 29 58 29Q82 29 84 49Q58 41 32 49z" fill="${c}" ${o}/><path d="M53 29h10v12.500q-5 -.5 -10 0z" fill="${s}"/><path d="M42 45Q58 33 74 45Q58 41 42 45z" fill="${K}"/>`;
const gear = (x: number, y: number, r: number, n: number, c: string)=>`<g transform="translate(${x} ${y})">${Array.from({length:n},(_,i)=>`<rect x="-2" y="${-r-3}" width="4" height="6" rx="1" fill="${c}" stroke="${K}" stroke-width="1.5" transform="rotate(${i*360/n})"/>`).join('')}<circle r="${r}" fill="${c}" ${o}/><circle r="${r*.4}" fill="${TILE}" ${o}/></g>`;
const spanner = (c: string)=>`<path d="M95 88V62q-7 -4 -5 -13l5 5h6l5 -5q2 9 -5 13v26q-3 4 -6 0z" fill="${c}" ${o}/>`;
const star = (x: number, y: number, s: number)=>`<path transform="translate(${x} ${y}) scale(${s})" d="M0-5L1.500-1.600 5-1.500 2.300.8 3.200 4.400 0 2.400-3.200 4.400-2.300.8-5-1.500-1.500-1.600z" fill="${Y}"/>`;
/** One look per level name, by the level it starts at. */
const LOOKS: [number, string][] = [
[1, `<path d="M40 88L27 99M76 88L89 99" stroke="${S}" stroke-width="4"/><circle cx="25" cy="101" r="7" fill="${W}" stroke="${K}" stroke-width="4"/><circle cx="91" cy="101" r="7" fill="${W}" stroke="${K}" stroke-width="4"/>`+body('',`<path d="M88 66q0 -11 10 -11t10 11z" fill="${Y}" ${o}/><path d="M98 55v-4M86 67h24" ${o}/>`)],
[2, body(cap(W,R),`<path d="M98 84V58" stroke="${S}" stroke-width="4"/><rect x="93" y="70" width="10" height="28" rx="2" fill="${B}" ${o}/><path d="M89 56h18" stroke="${K}" stroke-width="5" stroke-linecap="round"/>`)],
[3, body(helm(R),`<rect x="87" y="45" width="22" height="30" rx="4" fill="${K}"/><rect x="90" y="49" width="16" height="20" rx="1.500" fill="${W}"/><path d="M93 66q0 -6 5 -7t5 -7" fill="none" stroke="${B}" stroke-width="2.500" stroke-linecap="round"/><circle cx="103" cy="52" r="1.800" fill="${R}"/>`)],
[4, body(helm(B)+`<path d="M34 43Q22 36 14 40Q18 48 30 50z" fill="${K}"/>`,`<path d="M98 90V52q0 -5 -5 -5h-9" fill="none" stroke="${K}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><path d="M98 90V52q0 -5 -5 -5h-9" fill="none" stroke="${S}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`)],
[5, `<path d="M30 48Q8 46 10 72Q10 90 30 88z" fill="#D85A30" ${o}/><path d="M13 66h14" ${o}/>`+body(cap('#712B13','#FAC775'),`<path d="M91 59h14v8l2 3v22h-18V70l2 -3z" fill="${W}" ${o}/><path d="M89 76h18v8H89z" fill="${B}"/><path d="M95 53h6v6h-6z" fill="${K}"/>`)],
[8, body(helm('#639922')+`<rect x="51" y="35" width="14" height="10" rx="3" fill="${W}" ${o}/><path d="M50 35L42 14M58 33V10M66 35l8 -21" stroke="${Y}" stroke-width="2.500" stroke-linecap="round"/>`,`<path d="M92 62h12v26h-12z" fill="${K}"/><path d="M88 52h20l-4 11h-12z" fill="${Y}" ${o}/><path d="M91 46l-3 -6M98 45v-7M105 46l3 -6" stroke="${Y}" stroke-width="2.500" stroke-linecap="round"/>`)],
[12, body(cap(L,K),spanner(S),shades)],
[16, body(helm(Y)+`<ellipse cx="17" cy="86" rx="9" ry="13" fill="none" stroke="${K}" stroke-width="7"/><ellipse cx="17" cy="86" rx="9" ry="13" fill="none" stroke="#878787" stroke-width="2.5"/><circle cx="20" cy="75" r="4" fill="${L}" ${o}/>`,`<path d="M95 62l-9 -14M98 60V42M101 62l9 -14" stroke="${K}" stroke-width="6" stroke-linecap="round"/><path d="M95 62l-9 -14M98 60V42M101 62l9 -14" stroke="${S}" stroke-width="3" stroke-linecap="round"/><rect x="92" y="60" width="12" height="28" rx="4" fill="${R}" ${o}/>`)],
[20, body(helm(K)+`<path d="M46 31l-4 11M71 31l4 11" stroke="${L}" stroke-width="4" stroke-linecap="round"/>`+star(58,38,1.300),`<path d="M98 76q-11 -14 0 -21t0 -19" fill="none" stroke="${K}" stroke-width="7" stroke-linecap="round"/><path d="M98 76q-11 -14 0 -21t0 -19" fill="none" stroke="${S}" stroke-width="4" stroke-dasharray="4 2.500"/>`,shades)],
[30, body(gear(58,29,12,10,Y)+`<path d="M33 49Q58 34 83 49L82 42Q58 28 34 42z" fill="${Y}" ${o}/>`,spanner(Y))+star(16,42,1.800)+star(80,20,1.300)+star(14,90,1.200)]];

export const LOOK_LEVELS = LOOKS.map(([from]) => from);

/** The drawing for a level. With `silhouette`, one flat colour: gear that is not earned yet. */
export function muterXml(level: number, silhouette?: string): string {
  const art = [...LOOKS].reverse().find(([from]) => level >= from)?.[1] ?? LOOKS[0][1];
  const body = silhouette ? art.replace(/#[0-9A-Fa-f]{6}/g, silhouette) : art;
  return `<svg viewBox="0 0 120 116" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
}
