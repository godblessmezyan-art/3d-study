// node scripts/skybound-review.mjs [directory containing the six capture passes]
// Inline the report and controls so the resulting file works without a server.
import assert from 'node:assert/strict';
import { access, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = resolve(process.argv[2] || resolve(import.meta.dirname, '../.shots/solstice'));
const read = async dir => JSON.parse(await readFile(resolve(root, dir, 'metrics.json'), 'utf8'));
const [before, after] = await Promise.all(['before', 'after'].map(read));
const names = {
  空中: { overlook:'王都全景', rooftops:'红瓦街区', abbey:'教堂尖塔', choir:'教堂侧翼',
    aerial:'高空俯瞰', south:'南面城墙', harbor:'空港上空', approach:'进港航线',
    cloister:'院落', fly:'东侧航道', spires:'塔群', falcon:'天隼' },
  地面: { street:'市集主街', arcade:'三拱凉廊', walk:'穿廊视角', portal:'教堂正门',
    ascent:'上坡路', streetfront:'临街立面', gate:'东城门', square:'广场回望',
    gallery:'廊下', lane:'侧街' },
  周边: { vintner:'葡萄架', vinery:'葡萄园', mill:'风车田野', grove:'城外林地',
    orchard:'果园', terrace:'山坡田地', lake:'湖畔', ridge:'山脊', valley:'河谷',
    shore:'湖岸', reeds:'芦苇', inlet:'水湾', banks:'近岸', spruce:'云杉',
    crest:'群峰', quay:'码头', path:'林道' },
  黄昏与夜景: { dusk:'落日余晖', bluehour:'薄暮街灯', night:'王都夜色', sunset:'夕照' },
};
const titles = Object.assign({}, ...Object.values(names));
const shots = Object.entries(names).flatMap(([group, items]) =>
  Object.keys(items).filter(id => Object.hasOwn(after.frames, id)).map(id => ({group, id})));
assert.ok(shots.length, 'No captures');
assert.deepEqual(Object.keys(before.frames).sort(), Object.keys(after.frames).sort(), 'Unpaired captures');
assert.equal(shots.length, Object.keys(after.frames).length, 'Add a title for each new camera');
assert.equal(before.width, after.width, 'Capture widths differ');
assert.equal(before.quality, after.quality, 'Capture quality settings differ');
await Promise.all(shots.flatMap(({id}) => ['before','after'].map(dir => access(resolve(root, dir, id + '.jpg')))));

const size = ({width}) => width + ' × ' + Math.round(width * 9 / 16);
const quality = {high:'精细', low:'节能'};
assert.ok(Object.hasOwn(quality, after.quality) && Number.isInteger(after.width));
const escape = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const columns = {fps:'帧率 / FPS', p95:'P95 / 毫秒', triangles:'三角形 / 万', calls:'绘制调用'};
const decimal = new Intl.NumberFormat('zh-CN', {minimumFractionDigits:2, maximumFractionDigits:2});
function format(value, key) {
  if (key === 'calls') return String(+value.toFixed(2));
  return decimal.format(key === 'triangles' ? value / 1e4 : value);
}
async function performanceTable(level, suffix) {
  const runs = await Promise.all(['base-', 'final-'].map(prefix => read(prefix + suffix)));
  const views = Object.keys(runs[0].frames);
  assert.ok(views.length);
  for (const run of runs) {
    assert.equal(run.quality, level);
    assert.ok(Number.isInteger(run.width) && Number.isInteger(run.samples) && run.samples > 0);
    assert.deepEqual(Object.keys(run.frames).sort(), [...views].sort(), 'Unpaired benchmark cameras');
    for (const id of views) {
      assert.ok(Object.hasOwn(titles, id), id);
      for (const key of Object.keys(columns)) assert.ok(Number.isFinite(run.frames[id][key]), id + ' ' + key);
    }
  }
  const [old, current] = runs;
  const paired = (fn, unit='') => {
    const [a,b] = runs.map(fn);
    return a === b ? a + unit : '旧版 ' + a + unit + '，新版 ' + b + unit;
  };
  const row = id => '<tr><th scope="row">' + (id ? titles[id] : '平均') + '</th>' +
    Object.keys(columns).map(key => {
      const value = ({frames}) => format(id ? frames[id][key]
        : views.reduce((n, name) => n + frames[name][key], 0) / views.length, key);
      return `<td>${value(old)} <span>→</span> ${value(current)}</td>`;
    }).join('') + '</tr>';
  return `<article>
    <h3>${quality[level]}档</h3>
    <p>${paired(size)}　·　${views.length} 个机位　·　每机位 ${paired(r => r.samples, ' 帧')}</p>
    <div class="scroll"><table aria-label="${quality[level]}档，旧版到新版">
      <thead><tr><th>机位</th>${Object.values(columns).map(label => '<th>' + label + '</th>').join('')}</tr></thead>
      <tbody>${row()}${views.map(row).join('')}</tbody>
    </table></div>
    <small>${paired(r => escape(r.device.gpu))}</small>
  </article>`;
}

async function flightTable() {
  const rows=[];
  for (const level of ['high','low']) {
    const pair=await Promise.all(['base','final'].map(async prefix=>{
      try {return await read('approach-'+prefix+'-'+level);}
      catch(error){if(error.code!=='ENOENT') throw error;}
    }));
    if (!pair.some(Boolean)) continue;
    assert.ok(pair.every(r=>r?.quality===level && r.approach?.frames===480),'Incomplete approach pass');
    assert.equal(pair[0].width,pair[1].width);
    const cell=key=>pair.map(r=>{
      const value=r.approach[key];
      assert.ok(Number.isFinite(value));
      return key==='over50'?value:decimal.format(value);
    }).join(' <span>→</span> ');
    rows.push(`<tr><th scope="row">${quality[level]} · ${size(pair[0])}</th>
      <td>${cell('fps')}</td><td>${cell('p95')}</td><td>${cell('max')}</td><td>${cell('over50')}</td></tr>`);
  }
  if(!rows.length) return '';
  return `<h3>飞近王都</h3>
    <p>镜头从城东 705 米飞到 145 米，连续渲染 480 帧。沿途切换城区、列车和居民的模型细节，地形在飞行中加载。下表计入切换耗时，不含打开页面时的预加载。</p>
    <div class="scroll"><table aria-label="连续飞行，旧版到新版">
    <thead><tr><th>画质与视口</th><th>帧率 / FPS</th><th>P95 / 毫秒</th><th>最长一帧 / 毫秒</th><th>超过 50 毫秒的帧数</th></tr></thead>
    <tbody>${rows.join('')}</tbody></table></div>`;
}

const groups = ['全部', ...new Set(shots.map(s => s.group))];
const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>圣辉王国 · 王都实景对照</title>
<style>
:root{color-scheme:dark;--gold:#efd397;--ink:#101619;--muted:#adb8bb;--line:#344045}
*{box-sizing:border-box}
body{margin:auto;max-width:1760px;padding:0 3.2vw 3rem;background:var(--ink);color:#f6f1e9;font:14px/1.6 "Segoe UI","Microsoft YaHei",sans-serif;font-variant-numeric:tabular-nums}
header,footer,nav,.buttons,.modes{display:flex;align-items:center;justify-content:space-between;gap:8px}
header{margin:24px 0 18px}
h1,h2,h3,p{margin:0}
h1,h2{font:600 clamp(21px,2vw,32px)/1.5 "Songti SC",SimSun,serif;letter-spacing:.06em}
h1 span{color:var(--gold)}
button{background:none;border:none;color:var(--muted);cursor:pointer;font:inherit;padding:7px 10px}
button:hover,button[aria-pressed=true]{color:var(--gold)}
button:focus-visible,.image:has(:focus-visible){outline:2px solid var(--gold);outline-offset:2px}
.modes{padding:3px;border:1px solid var(--line);border-radius:6px;gap:0}
.modes button{border-radius:3px;padding:6px 17px}
.modes [aria-pressed=true]{color:var(--ink);background:var(--gold)}
main{display:grid;grid-template-columns:minmax(0,1fr) clamp(290px,23vw,360px);gap:22px}
.image{position:relative;aspect-ratio:16/9;background:#202a2f;overflow:hidden;border-radius:5px;user-select:none}
.image img,input{position:absolute;inset:0;width:100%;height:100%;margin:0}
#old{clip-path:inset(0 calc(100% - var(--split)) 0 0)}
input{opacity:0;cursor:ew-resize;touch-action:pan-y}
.tag{position:absolute;top:12px;left:12px;padding:3px 11px;border-radius:3px;background:#0f141ace;color:white}
#newLabel{left:auto;right:12px}
#line{position:absolute;left:var(--split);top:0;bottom:0;width:2px;background:white;transform:translateX(-50%);box-shadow:0 0 5px #0006}
#line::before{content:"‹  ›";white-space:pre;position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);font:24px/36px Georgia,serif;text-align:center;border-radius:50%;width:36px;background:#101619da;border:1px solid white}
footer{margin-top:10px}
strong{font-size:17px}
#count{color:var(--gold);margin-right:12px}
.buttons button{border:1px solid var(--line);border-radius:4px;font:19px/20px sans-serif}
aside{min-height:0;position:relative}
nav{gap:0;border-bottom:1px solid var(--line)}
nav button{border-bottom:2px solid transparent;padding:5px 7px 10px}
nav [aria-pressed=true]{border-color:var(--gold)}
#list{position:absolute;inset:54px 0 0;overflow:auto;display:grid;grid-template-columns:1fr 1fr;gap:14px 10px;align-content:start;padding:4px;scrollbar-width:thin;scrollbar-color:#556467 transparent}
#list button{padding:0;text-align:left;font-size:13px}
#list img{width:100%;aspect-ratio:16/9;display:block;border-radius:3px;margin-bottom:6px}
#list [aria-pressed=true] img{outline:2px solid var(--gold);outline-offset:2px}
p,small{color:var(--muted);overflow-wrap:anywhere}
body>p{margin:13px 0 25px}
section{border-top:1px solid var(--line);padding-top:20px}
h2{font-size:23px;margin-bottom:6px}
.tests{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px;margin:18px 0}
h3{font-size:17px;color:var(--gold);margin-bottom:3px}
.scroll{overflow-x:auto;margin:10px 0}
table{width:100%;border-collapse:collapse;white-space:nowrap;font-size:13px;text-align:right}
th,td{padding:8px 5px;border-bottom:1px solid var(--line);font-weight:normal}
thead,td span{color:var(--muted)}
th:first-child{text-align:left}
tbody tr:first-child{background:#222e32;color:var(--gold)}
tbody tr:hover{background:#29383e}
@media(max-width:1300px){.tests{grid-template-columns:minmax(0,1fr)}}
@media(max-width:960px){
 main{grid-template-columns:minmax(0,1fr);gap:12px}
 #list{position:static;display:flex;margin-top:9px;padding-bottom:10px}
 #list button{min-width:120px}
 nav{justify-content:start;gap:10px}
}
@media(max-width:640px){
 header{flex-direction:column;align-items:start;margin:16px 0 12px}
 .modes{width:100%}.modes button{flex:1;padding:5px 0}
 nav{gap:0;justify-content:space-between}
 .tag{font-size:12px;top:6px;left:6px;padding:2px 6px}
 #newLabel{right:6px}
 strong{font-size:15px}
}
</style></head><body>
<header>
  <h1><span>圣辉王国</span> · 王都实景对照</h1>
  <div class="modes" role="group" aria-label="对照方式"><button>旧版</button><button>滑动对照</button><button>新版</button></div>
</header>
<main>
  <div>
    <div class="image" id="image">
      <img id="new"><img id="old">
      <span class="tag" id="oldLabel">旧版</span><span class="tag" id="newLabel">新版</span>
      <div id="line" aria-hidden="true"></div>
      <input id="slider" type="range" min="0" max="100" value="36" aria-label="旧版画面所占比例">
    </div>
    <footer>
      <div aria-live="polite"><span id="count"></span><strong id="name"></strong></div>
      <div class="buttons"><button id="prev" aria-label="上一个机位">←</button><button id="next" aria-label="下一个机位">→</button></div>
    </footer>
  </div>
  <aside>
    <nav aria-label="机位分组">${groups.map(g => '<button>' + g + '</button>').join('')}</nav>
    <div id="list">${shots.map(({id, group}) =>
      `<button data-group="${group}" data-id="${id}"><img loading="lazy" alt="" src="after/${id}.jpg">${titles[id]}</button>`).join('')}</div>
  </aside>
</main>
<p>共 ${shots.length} 组网页截图，${quality[after.quality]}档，${size(after)}。拖动画面对照，按左右方向键切换机位。两版沿用相同的水平位置、朝向、视场角和游戏时间。城内低机位按各自地形保持离地高度，坡度改变时画面会有高差。</p>
<section>
  <h2>渲染性能</h2>
  <p>每格按旧版 → 新版排列。平均值按机位等权计算。P95 表示 95% 的帧间隔不超过该时长。</p>
  <div class="tests">${await performanceTable('high', 'hd')}${await performanceTable('low', 'low')}</div>
  ${await flightTable()}
  <p>测试使用桌面浏览器，每次预热 25 帧。按浏览器刷新节奏直接调用渲染器，结果受刷新率影响。正式页面会按画质与阅读状态限帧，节能档两次绘制至少间隔 39 毫秒。三角形与绘制调用取自固定机位采样前的单帧。未测试真实手机和长时间运行。</p>
</section>
<script>
const byId = id => document.getElementById(id);
const modes = [...document.querySelectorAll('.modes button')];
const slider = byId('slider');
function split(percent) {
  slider.value = percent;
  slider.setAttribute('aria-valuetext', '旧版 ' + percent + '%，新版 ' + (100 - percent) + '%');
  byId('image').style.setProperty('--split', percent + '%');
  byId('line').hidden = percent === 0 || percent === 100;
  byId('oldLabel').hidden = percent < 16;
  byId('newLabel').hidden = percent > 84;
  const mode = percent === 100 ? 0 : percent === 0 ? 2 : 1;
  modes.forEach((button,i) => button.setAttribute('aria-pressed', i === mode));
}
slider.oninput = () => split(+slider.value);
modes.forEach((button,i) => button.onclick = () => split([100, 36, 0][i]));
const thumbs = [...document.querySelectorAll('#list button')];
const filters = [...document.querySelectorAll('nav button')];
let visible, index;
function show(position) {
  index = (position + visible.length) % visible.length;
  const thumb = visible[index];
  thumbs.forEach(b => b.setAttribute('aria-pressed', b === thumb));
  byId('name').textContent = thumb.textContent;
  byId('count').textContent = (index + 1) + ' / ' + visible.length;
  byId('old').src = 'before/' + thumb.dataset.id + '.jpg';
  byId('new').src = thumb.querySelector('img').src;
  byId('old').alt = '旧版' + thumb.textContent;
  byId('new').alt = '新版' + thumb.textContent;
  thumb.scrollIntoView({block:'nearest', inline:'nearest', container:'nearest'});
}
function filter(button) {
  filters.forEach(b => b.setAttribute('aria-pressed', b === button));
  thumbs.forEach(b => b.hidden = button !== filters[0] && b.dataset.group !== button.textContent);
  visible = thumbs.filter(b => !b.hidden);
  show(0);
}
filters.forEach(b => b.onclick = () => filter(b));
thumbs.forEach(b => b.onclick = () => show(visible.indexOf(b)));
byId('prev').onclick = () => show(index - 1);
byId('next').onclick = () => show(index + 1);
document.addEventListener('keydown', e => {
  if (e.target === slider || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault();
    show(index + (e.key === 'ArrowLeft' ? -1 : 1));
  }
});
split(36);
filter(filters[0]);
</script></body></html>`;
await writeFile(resolve(root, 'index.html'), html);
console.log('Wrote', resolve(root, 'index.html'), shots.length, 'paired views');
