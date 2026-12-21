// Small enamel illustrations. One set of metallic and glass gradients is
// shared by the inventory tiles, the inspection plate and the fleet register.
export const enamel=`<svg class="pack-defs" width="0" height="0" aria-hidden="true"><defs>
  <linearGradient id="brass" x2=".8" y2="1"><stop stop-color="#fff3bc"/><stop offset=".26" stop-color="#da9f4e"/><stop offset=".55" stop-color="#ffdd8f"/><stop offset="1" stop-color="#a1622c"/></linearGradient>
  <linearGradient id="jade" x2=".7" y2="1"><stop stop-color="#a2efd4"/><stop offset=".32" stop-color="#398e80"/><stop offset="1" stop-color="#153d4c"/></linearGradient>
  <linearGradient id="oxblood" x2=".2" y2="1"><stop stop-color="#d16e48"/><stop offset="1" stop-color="#682738"/></linearGradient>
  <radialGradient id="flame"><stop stop-color="#ffffda"/><stop offset=".54" stop-color="#ffe197"/><stop offset="1" stop-color="#d47624"/></radialGradient>
  <linearGradient id="signal" x2="0" y2="1"><stop stop-color="#63ffe9" stop-opacity=".75"/><stop offset="1" stop-color="#77a4de" stop-opacity="0"/></linearGradient>
</defs></svg>`;
const star='<path d="m0 -11 2 8 6 3-6 2-2 9-2-9-6-2 6-3Z" fill="#fff3b8" stroke="none"/>';
const items={
  parcel:`<path fill="url(#oxblood)" d="M14 36 44 23l38 12-2 38-31 13-34-12Z"/>
    <path fill="#b5643d" d="m14 36 35 11v39L15 74Z"/><path fill="#dc9451" d="m14 36 30-13 38 12-33 12Z"/>
    <path d="m30 79-1-38 31-13m7 50V40L31 28M15 46l34 11 32-12" fill="none" stroke="url(#brass)" stroke-width="5"/>
    <path fill="url(#jade)" d="M45 32C8 24 31 4 47 31 61 2 85 21 45 32Z"/>
    <circle cx="49" cy="57" r="11" fill="#8e3136"/><g transform="translate(49 57) scale(.72)">${star}</g>`,
  lantern:`<path fill="none" stroke="url(#brass)" stroke-width="4" d="M38 26C22 2 74 2 58 26"/>
    <path fill="url(#jade)" d="m24 37 15-13h18l15 13-5 6-3 28 8 9-4 5H28l-4-5 8-9-3-28Z"/>
    <path fill="url(#flame)" d="M33 41h30l-3 29H36Z"/><path d="M24 38h48M31 72h34M25 81h46M43 41l1 29m10-29-1 29" stroke="url(#brass)" stroke-width="3"/>
    <path d="m48 26 5 6-5 4-5-4Z" fill="#fdeaa0"/><g transform="translate(48 56)">${star}</g>`,
  glass:`<g transform="rotate(-32 48 48)"><path d="M8 43h45v13H8Z" fill="url(#brass)"/>
    <rect x="5" y="39" width="8" height="21" rx="2" fill="url(#jade)"/>
    <rect x="23" y="37" width="34" height="25" rx="3" fill="url(#oxblood)"/>
    <path fill="url(#jade)" d="M44 34 78 30v39l-34-4Z"/><path stroke="url(#brass)" stroke-width="5" d="M26 36v27m16-28v30m8-31v31m20-33v36"/>
    <ellipse cx="79" cy="49.5" rx="7" ry="19" fill="url(#jade)" stroke-width="3"/><path d="m77 40 3 4" stroke="white"/></g>`,
  pear:`<path d="M48 32q-1-15 9-23" fill="none" stroke-width="4"/>
    <path fill="url(#jade)" d="M50 24Q41 6 21 15q10 16 29 9Z"/>
    <path fill="#a4bb53" d="M48 27C31 26 39 41 25 52S16 84 48 84s37-21 23-32-6-25-23-25Z"/>
    <path d="M33 56q-9 6-5 12" stroke="#fff5be" stroke-width="5" fill="none"/><path d="m47 80 4-1"/>`,
  wine:`<path fill="url(#oxblood)" d="M40 13h16v22q12 7 12 18v26q0 6-20 6T28 79V53q0-11 12-18Z"/>
    <path d="M37 14h22v11H37Zm-8 38h38v21H29Z" fill="url(#brass)"/><circle cx="48" cy="62" r="8" fill="#7a2838"/> `,
  tea:`<path d="M65 46Q93 33 82 55q-4 8-18 8" fill="none" stroke-width="4"/>
    <path fill="url(#jade)" d="M16 43h55q-3 33-27 33T16 43Z"/><ellipse cx="43.5" cy="43" rx="27" ry="6" fill="#b97532"/>
    <path d="M29 29q10-6 1-15m18 15q12-7 2-21m-32 70q25 7 55 0" fill="none" stroke-width="3"/><g transform="translate(44 61) scale(.64)">${star}</g>`,
  silk:`<path fill="url(#oxblood)" d="m20 27 47-10 12 50-47 13Z"/><path fill="url(#jade)" d="m30 32 46-9 2 49-41 12q10-31-7-52Z"/>
    <path d="m20 23 48-11 3 14-47 11Z" fill="url(#oxblood)"/><ellipse cx="22" cy="30" rx="7" ry="8" fill="url(#brass)"/>
    <path d="m48 56 10-14 11 10-10 13Z" fill="url(#brass)"/>`,
  seal:`<path fill="url(#oxblood)" d="M32 48 23 84l17-8 8 12 10-26 13 18-4-37Z"/>
    <circle cx="48" cy="40" r="29" fill="url(#brass)"/><circle cx="48" cy="40" r="22" fill="url(#jade)"/>
    <g transform="translate(48 40) scale(1.65)">${star}</g>`,
};
export function itemArt(key) {
  return '<svg aria-hidden="true" viewBox="0 0 96 96" stroke="#f5cd83" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+(items[key]||items.seal)+'</svg>';
}

const row=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('');
function train(color) {
  return `<g transform="translate(0 4)" stroke="#e6bd76" stroke-linejoin="round">
    <path fill="#101c25" d="M52 117h335l-12 10H70Z"/>
    ${[96,328].map(x=>`<g transform="translate(${x} 126)">
      <path fill="#223039" d="M-42-7h84l-10 19h-64Z"/>
      ${[-20,20].map(x=>`<circle cx="${x}" r="13" fill="#12242b" stroke-width="3"/><circle cx="${x}" r="6" fill="url(#brass)"/>`).join('')}
      <path d="M-29 1h58" stroke-width="3"/>
    </g>`).join('')}
    <rect x="51" y="59" width="335" height="60" rx="8" fill="${color}"/>
    <path fill="${color}" d="M44 63q3-14 24-14h297q17 0 25 14Zm22-14 9-7h41l10 7Zm232 0 9-7h41l10 7Z"/>
    <path fill="#1b343e" d="M47 119H19l7-7 26-4m330 4 28 9h-35Z"/>
    <path fill="#ffe3a1" d="M50 67h335v30H50Z"/>
    ${row(11,i=>`<g transform="translate(${55+i*30} 70)"><rect width="25" height="24" rx="4" fill="#142c30" stroke-width="2"/><path fill="url(#flame)" opacity=".87" d="M3 3h19v18H3Z"/><path d="M13 2v20M2 8h21" stroke="#47423d"/></g>`)}
    <path stroke-width="2" d="M52 101h330M52 115h330M49 59h336"/>
    <rect x="182" y="67" width="33" height="50" fill="${color}"/><path d="M198 67v50m-12-45h8v19h-8zm16 0h9v19h-9Z" fill="url(#flame)"/>
    <path fill="url(#brass)" d="M44 81h6v26h-6zM32 99h14v9H32ZM386 95h6v14h-6Z"/>
    <circle cx="44" cy="98" r="6" fill="url(#flame)"/>
    <g transform="translate(265 108) scale(.63)">${star}</g>
    <path fill="#e5c483" d="M248 107h-22l18 3h7m32-3h22l-18 3h-7"/>
  </g>`;
}
const saucer=`<g stroke="#acdfd5" stroke-width="1.4">
  <path d="M181 109 133 175h166l-47-66" fill="url(#signal)" stroke="none"/>
  <ellipse cx="216" cy="95" rx="104" ry="20" fill="#122233"/>
  <ellipse cx="216" cy="104" rx="48" ry="13" fill="url(#jade)"/>
  <path d="M102 88Q216 39 330 88 217 130 102 88Z" fill="#284c59"/>
  <path d="M165 75C171 13 261 13 267 75q-48 18-102 0Z" fill="url(#jade)"/>
  <path d="M184 54q7-12 26-14" fill="none" stroke="#fffbe2" stroke-width="3"/>
  <path d="M103 88Q210 115 330 88" fill="none" stroke="#f9ce88" stroke-width="5"/>
  ${row(9,i=>`<circle cx="${136+20*i}" cy="${93-10*((i-4)/4)**2}" r="2.5" fill="#91fff1"/>`)}
  <ellipse cx="216" cy="112" rx="28" ry="4" fill="#91ffea"/>
</g>`;
export function vehicleArt(id,color) {
  return `<svg aria-hidden="true" viewBox="0 0 432 176">
    <g fill="none" stroke="#8ed2c1" opacity=".28"><circle cx="216" cy="88" r="74"/>
    <circle cx="216" cy="88" r="81" stroke-dasharray="1 5"/>
    <ellipse cx="216" cy="88" rx="188" ry="56" transform="rotate(-12 216 88)"/></g>
    ${row(43,i=>`<circle cx="${(i*149)%424+4}" cy="${(i*i*37)%166+4}" r="${i%4===0?1.45:.7}" fill="#dbe6ce" opacity=".7"/>`)}
    <g transform="translate(76 32) scale(.52)">${star}</g><g transform="translate(364 130) scale(.7)">${star}</g>
    ${id==='train'?train(color):saucer}
  </svg>`;
}
