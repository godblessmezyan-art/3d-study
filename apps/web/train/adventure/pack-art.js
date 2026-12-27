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
const blade=(scale=1,offset=0)=>`<g transform="translate(${offset} 0) rotate(38 48 48) translate(48 54) scale(${scale})">
  <path d="M-3 24V1H3V24Z" fill="url(#oxblood)"/><path d="M-6 0L-7 -33L0 -54L7 -33L6 0Z" fill="#aed6f0"/>
  <path d="M0 -49V1" stroke="#346386" stroke-width="3"/><path fill="url(#brass)" d="M-20 -10L0 0L20 -10L15 3L0 8L-15 3ZM-5 24L0 31L5 24L0 19Z"/><path d="M-5 0L0 -8L5 0L0 6Z" fill="url(#jade)"/></g>`;
const crown=color=>'<path d="M19 64 10 26 34 43 48 13 62 43 86 26 77 64Z" fill="'+color+'" stroke="url(#brass)" stroke-width="4"/><path d="M19 66H77L74 77H22Z" fill="url(#brass)"/><g transform="translate(48 46) scale(1.25)">'+star+'</g>';
const items={
  book:`<g transform="rotate(-12 48 48)">
    <path d="M20 17Q20 10 29 10H77V82H28Q20 82 20 75Z" fill="#123244"/>
    <path d="M27 70H74V79H27Q18 74 27 70Z" fill="#ffe6af"/>
    <path d="M20 17Q20 10 29 10H77V70H28Q20 70 20 76Z" fill="url(#jade)"/>
    <path d="M30 11V69M21 22H30M21 57H30M37 18H70V62H37Z" fill="none" stroke="url(#brass)" stroke-width="2"/>
    <circle cx="53.5" cy="40" r="12" fill="#153748" stroke="url(#brass)"/>
    <g transform="translate(53.5 40)">${star}</g>
    <path d="M56 73H66V88L61 84L56 88Z" fill="url(#oxblood)"/>
  </g>`,
  山岳之冠:crown('#526b89'),烬翼之冠:crown('url(#oxblood)'),群星之冕:crown('url(#jade)'),
  泰坦岩芯:'<path d="M10 55 23 25 52 15 80 33 85 62 54 83 25 78Z" fill="#425b73"/><path d="M23 25 43 46 31 55 54 83 57 54 80 33 49 42Z" fill="#ff9157"/>',
  霜牙:'<path d="M21 15Q51 36 38 83Q71 58 73 17Q48 8 21 15" fill="#b5e2fa"/><path d="M28 22 69 25M35 30 65 33" stroke-width="4"/>',
  熔金龙鳞:'<path d="M48 8Q101 56 48 87Q-5 56 48 8Z" fill="url(#oxblood)"/><path d="M46 23 24 51 48 78 71 51Z" fill="#e56531"/><path d="M48 33 61 52 48 73Z" fill="url(#brass)"/>',
  千年树心:'<path d="M16 31Q10 3 48 26Q86 3 80 31Q82 60 48 83Q14 60 16 31Z" fill="url(#jade)"/><path d="M48 83V27M48 47 29 31M48 59 70 37" fill="none" stroke-width="4"/>',
  神器碎片:'<path d="M46 7 70 39 51 48 38 84 24 36Z" fill="url(#jade)"/><path d="M46 7 45 33 26 36M45 33 70 39M45 33 38 84M70 55 83 61 58 83Z" fill="#94fff0"/>',
  sword:blade(.93),great:blade(1.13),dual:blade(.76,-12)+blade(.76,12),
  rifle:'<g transform="rotate(-41 48 48)" stroke="url(#brass)" stroke-width="3"><path fill="#643b33" d="M2 39H56V54H31L25 69H18L21 53L2 59Z"/><path fill="#18333b" d="M29 38H74V53H29ZM74 42H97V49H74ZM38 30H61V38H38Z"/><path fill="#4aefe6" d="M48 54H59L63 68H51ZM36 45L44 40L52 45L44 51Z"/><path d="M90 38V53M66 37V54"/></g>',
  bow:'<path d="M14 24Q49 8 63 33Q89 48 72 82" stroke="url(#brass)" stroke-width="7" fill="none"/><path d="M14 24L72 82M18 78L80 16L67 20L76 28L80 16" fill="none"/>',
  staff:'<path d="M20 81L63 33" stroke="url(#brass)" stroke-width="7"/><circle cx="65" cy="30" r="17" fill="url(#jade)" stroke-width="4"/><g transform="translate(65 30)">'+star+'</g>',
  spear:'<path d="M14 82L62 34" stroke="url(#brass)" stroke-width="6"/><path d="M84 12L68 43L53 46L55 31Z" fill="#cdf0fc"/><path d="M60 36L77 19" stroke="#326181"/>',
  shield:'<path d="M48 11L78 22Q79 68 48 84Q17 68 18 22Z" fill="url(#jade)" stroke="url(#brass)" stroke-width="6"/><g transform="translate(48 44) scale(2.1)">'+star+'</g>',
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
const bike=`<g stroke="#f1ca80" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <ellipse cx="215" cy="150" rx="147" ry="7" fill="#061723" opacity=".46" stroke="none"/>
  ${[122,310].map(x=>`<g transform="translate(${x} 109)">
    <circle r="41" fill="#0f1927" stroke="#718893"/><circle r="31" fill="#113843" stroke-width="3"/>
    ${row(8,i=>`<path d="M-3-28 5-6H-2Z" fill="url(#brass)" transform="rotate(${45*i})"/>`)}
    <circle r="24" stroke="#78ffef" stroke-width="3" fill="none"/><circle r="13" fill="url(#jade)"/>
  </g>`).join('')}
  <path d="M100 74Q122 50 159 79L230 94 282 48 313 111 267 67 227 125H181L120 111 185 95Z" fill="#152636"/>
  <path d="M307 109 268 36H241" fill="none" stroke-width="6"/>
  <path d="M155 59Q175 74 209 64L225 78 196 89 145 65Z" fill="#502e2b"/>
  <path d="M80 48 151 59 193 83 127 74Z M202 68Q223 39 261 55L271 86 219 117 176 90Z" fill="url(#jade)"/>
  <path d="M290 59 245 79 194 96 215 113 258 103Z" fill="#075353"/>
  <path d="M279 73 221 95 241 95Z" fill="#9cfff0" stroke="none"/>
  <path d="M304 46 281 17 275 42Z" fill="#a6f8f5"/>
  <path d="M265 47 294 37 321 64 281 71Z" fill="url(#jade)"/>
  <path d="M299 47 315 64 302 61Z" fill="url(#flame)"/>
  <path d="M193 111 117 94 98 80 175 87Z" fill="url(#brass)"/>
  <path d="M108 86 22 78 112 93" fill="#78fff1" stroke="none"/>
  <circle cx="198" cy="99" r="21" fill="#0d3942" stroke-width="4"/>
  <circle cx="198" cy="99" r="15" stroke="#71ffed" fill="none"/>
  <g transform="translate(198 99)">${star}</g>
</g>`;
const mech=`<g stroke="#edbf77" stroke-width="1.8" stroke-linejoin="round">
  <ellipse cx="216" cy="162" rx="95" ry="7" fill="#071522" stroke="none" opacity=".5"/>
  <path d="M183 44 174 20H192L198 44H234L240 20H258L249 44Z" fill="#253446"/>
  <path d="M195 41 199 16 216 9 233 16 237 41 216 53Z" fill="#fff1c6"/>
  <path d="M198 21 216 26 234 21 231 34 216 39 201 34Z" fill="#182535"/>
  <path d="M204 28 216 31 228 28" stroke="#ffaf47" stroke-width="3" fill="none"/>
  <path d="M211 12 216 3 221 12 216 25Z" fill="url(#oxblood)"/>
  ${[1,-1].map(s=>`<g transform="translate(216 0) scale(${s} 1)">
    <path d="M18 26 33 8 24 35 16 36Z" fill="url(#brass)"/>
    <path d="M24 53 47 39 64 55 54 84 72 120 47 125 33 85Z" fill="#283441"/>
    <path d="M25 58 36 32 67 37 82 63 63 69Z" fill="url(#oxblood)"/>
    <path d="M27 47 36 32 67 37 77 55Z" fill="#ffe5b8"/>
    <circle cx="54" cy="50" r="8" fill="url(#brass)"/>
    <path d="M39 82 68 72 80 101 50 111Z" fill="url(#oxblood)"/>
    <path d="M60 78 70 73 80 101 68 104Z" fill="#ffe9c4"/>
    <path d="M5 90 29 88 39 147 7 147Z" fill="#242f41"/>
    <path d="M3 96 30 85 35 109 10 114Z" fill="url(#oxblood)"/>
    <path d="M10 119 40 114 45 148 8 148Z" fill="#f8deb2"/>
    <path d="M10 116 32 110 37 122 19 130Z M10 147 44 145 54 159 8 159Z" fill="url(#oxblood)"/>
  </g>`).join('')}
  <path d="M174 48 216 41 258 48 241 82 237 95H195L191 82Z" fill="url(#oxblood)"/>
  <path d="M178 48 216 59 254 48 247 62 216 73 185 62Z" fill="#ffe9c2"/>
  <circle cx="216" cy="69" r="20" fill="#14293a" stroke-width="4"/>
  <circle cx="216" cy="69" r="13" fill="url(#flame)"/>
  <g transform="translate(216 69)">${star}</g>
</g>`;
export function vehicleArt(id,color) {
  return `<svg aria-hidden="true" viewBox="0 0 432 176">
    <g fill="none" stroke="#8ed2c1" opacity=".28"><circle cx="216" cy="88" r="74"/>
    <circle cx="216" cy="88" r="81" stroke-dasharray="1 5"/>
    <ellipse cx="216" cy="88" rx="188" ry="56" transform="rotate(-12 216 88)"/></g>
    ${row(43,i=>`<circle cx="${(i*149)%424+4}" cy="${(i*i*37)%166+4}" r="${i%4===0?1.45:.7}" fill="#dbe6ce" opacity=".7"/>`)}
    <g transform="translate(76 32) scale(.52)">${star}</g><g transform="translate(364 130) scale(.7)">${star}</g>
    ${id==='train'?train(color):id==='bike'?bike:id==='mech'?mech:saucer}
  </svg>`;
}
