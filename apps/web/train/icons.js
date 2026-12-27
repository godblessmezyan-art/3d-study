const paths = {
  mobile:'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm14 0v14M5 10h4m-2-2v4m6 2h.2',
  menu:'M4 6h16M4 12h16M4 18h16',
  controls:'M3 7h4m4 0h10M3 17h10m4 0h4M7 7a2 2 0 1 0 4 0 2 2 0 0 0-4 0m6 10a2 2 0 1 0 4 0 2 2 0 0 0-4 0',
  lock:'M7 11V8a5 5 0 0 1 10 0v3M6 11h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2ZM12 15v3',
  pack:'M9 5V4a3 2 0 0 1 6 0v1M4 20V10q0-5 8-5t8 5v10q0 2-2 2H6q-2 0-2-2Zm0-10 8 3 8-3M12 12v3m-5 2h10v5H7z',
  cab:'M5 17h14q2 0 2-3V6q0-4-9-4T3 6v8q0 3 2 3ZM3 10h18M12 3v7M7 14h1m8 0h1M8 17l-4 5m12-5 4 5M6 20h12',
  bed:'M2 20V5m0 11h20v4M2 13h20v3M10 13V8h9q3 0 3 5M5 10a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0',
  curtains:'M2 4h20M4 4v16h5l-2-7q4-4 4-9M20 4v16h-5l2-7q-4-4-4-9M4 13h3m10 0h3',
  drawn:'M2 4h20M4 4v16h16V4M8 4v13m4-13v16m4-16v13',
  cabDoor:'M2 21h20M4 21V3h16v18M12 3v18M9 11v3m6-3v3',
  view:'M2 8h5l2-3h6l2 3h5v12H2zM16 13.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  exit:'M12 8V3H4v18h8v-5M9 12h13m-5-5 5 5-5 5',
  eye:'M2 12Q12-3 22 12 12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  plus:'M5 12h14m-7-7v14',minus:'M5 12h14',
  stop:'M4 4h16v16H4zM9 9h6v6H9z',
  horn:'M4 10l13-6v15L4 14zm1 4 2 7h3l-2-5M21 9v5',
  dawn:'M2 18h20M7 18a5 5 0 0 1 10 0M12 4v4M3 9l3 3m15-3-3 3',

  library: 'M3 4h4v16H3zm5 2h4v14H8zM14 5l3.5-1L22 19l-3.5 1zM3 8h4m-4 8h4m1 1h4m5-1 4-1',
  users: 'M16 20v-1.6a3.4 3.4 0 0 0-3.4-3.4H6.4A3.4 3.4 0 0 0 3 18.4V20m6.8-9a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4m6.4 1a3 3 0 0 0 0-6m1.8 7.2h.6A3.4 3.4 0 0 1 22 16.6V20',
  mute: 'M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5',
  sound: 'M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6m3-9q6 6 0 12',
  music: 'M9 18V5l11-2v13M9 8l11-2M6 21a3 3 0 1 0 0-6 3 3 0 1 0 0 6m11-3a3 3 0 1 0 0-6 3 3 0 1 0 0 6',
  settings: 'M10 3l.3-1h3.4l.6 2.3 2.4 1.1 2.1-1.1 2.1 2.5-1.1 2L21 11l1 .4v2.4l-2 .7-.9 2.2 1 1.9-2.3 2.2-2.2-.9-1.8.7-.8 2h-3l-.7-2-2.3-1-1.8 1L3 18.4l1-2.1-1-2.2-1.6-.5v-3L3.6 10 4.5 8l-1-2 2.4-2.2 2 1L10 4zM15.7 12a3.7 3.7 0 1 1-7.4 0 3.7 3.7 0 1 1 7.4 0',
  book: 'M12 6Q8 3 2 5v14q5-2 10 1 5-3 10-1V5q-6-2-10 1v14',
  window: 'M7 3h10q4 0 4 4v10q0 4-4 4H7q-4 0-4-4V7q0-4 4-4zM3 16l6-6 7 7m-3-3 3-3 5 5M15 7.5a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
  walk: 'M14 6a2 2 0 1 1 0-4 2 2 0 1 1 0 4M5 13l2-4 5-2 4 5 4 1m-8-6-2 8 5 2 1 5m-6-8-2 5-4 2',
  seat: 'M6 13 4 6q-1-4 2-4 2 0 3 4l1 4q.2 2 2 2h6q4 0 2 4H9q-3 0-3-3zM10 16l-1 5m8-5 1 5',
  swords: 'M4 2l3 1 12 13-3 3L3 6zM14 20l6-6M18 18l4 4M20 2l-3 1-4 5m-5 5-3 3 3 3 4-5m3-4 6-4-1-4M4 14l6 6M6 18l-4 4',
  compass: 'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0M12 1v4m0 14v4M1 12h4m14 0h4M17 7l-3.3 6.7L7 17l3.3-6.7zM10.3 10.3l3.4 3.4',
  prev: 'm14.5 6-6 6 6 6',
  next: 'm9.5 6 6 6-6 6',
  close: 'M5 5l14 14M19 5 5 19',
};
export function icon(name) {
  return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
}
document.querySelectorAll('[data-icon]').forEach(el => el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon)));
