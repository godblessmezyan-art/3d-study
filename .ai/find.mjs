#!/usr/bin/env node
import { readFileSync,writeFileSync,existsSync,renameSync } from 'node:fs';
import { resolve } from 'node:path';
import { git,build,inspect,paths } from './scan.mjs';

const root=resolve(import.meta.dirname,'..'), T='apps/web/train/';
const args=process.argv.slice(2), plain=args.filter(s=>!s.startsWith('--'));
const has=k=>args.includes('--'+k);
const cmd=['help','refs','check','refresh','at','file','symbol','route','near'].includes(plain[0])?plain.shift():'find';
const input=plain.join(' ').trim().replaceAll('\\','/');
const cliHelp=[
 '在仓库根目录运行，查询无需安装额外依赖。',
 'node .ai/find.mjs "王都附近没有村庄"     按症状查入口、判断条件和验证命令',
 'node .ai/find.mjs --train 22                      按编号找故障表条目',
 'node .ai/find.mjs --train surveySite              按定义名查文件和行号',
 'node .ai/find.mjs --train scene.js:254:8          查堆栈位置所属函数，列号可省略',
 'node .ai/find.mjs refs scene.js     查依赖、引用者、关联检查与网页路径',
 'node .ai/find.mjs --train near 616 268            查最靠近世界 X Z 的已收录地点',
 'node .ai/find.mjs check                   核对本地索引与工作区，过期返回 1',
 'node --expose-internals .ai/find.mjs refresh   重建 .ai/local.json，不改源码或说明文档',
 '可加 --json 获取结构化结果，--main 或 --train 强制选原快照，--all 展开全部匹配。',
 '无仓库时默认 codex/train。在仓库内按特征文件自动选择。人工表与坐标以原快照为准。',
].join('\n');
if(has('help')||cmd==='help'||(!input&&!['check','refresh'].includes(cmd))) {console.log(cliHelp);process.exit(0);}
const read=p=>readFileSync(resolve(root,p),'utf8');
const load=p=>JSON.parse(read('.ai/'+p+'.json'));
const exists=p=>existsSync(resolve(root,p));
const repo=exists(T+'main.js')&&exists('apps/web/vite.train.config.js');
const actual=repo&&exists(T+'world-config.js')?'train':'main';
const key=has('main')?'main':has('train')?'train':repo?actual:'train';
const base=load(key),head=repo?git(root,'rev-parse','HEAD'):null;
const local=repo&&!has('train')&&!has('main')&&exists('.ai/local.json')?load('local'):null;
const db=local?.profile===key?local:base;
const F=db.files,list=Object.keys(F),short=p=>p.startsWith(T)?p.slice(T.length):p;
const absolute=p=>p in F||/^(?:apps|deploy|scripts|\.github)\//.test(p)?p:T+p;
const info={profile:base.branch,source:db===base?'snapshot':'local',commit:db.commit,head};
const notes=[];
if(repo&&key!==actual)notes.push('所选快照与工作区特征不符，先确认分支。');
// Documentation-only commits can legitimately follow the indexed source revision.
// Compare actual files in warn() and check rather than treating every new HEAD as stale.
if(db!==base)notes.push('符号取自本地索引，故障解释和坐标仍取自原快照。');
function output(data,text) {
  if(has('json'))console.log(JSON.stringify({index:info,notes,...data},null,2));
  else console.log([info.profile+' · '+info.source+' @ '+(info.commit||'worktree').slice(0,10),...notes,text].join('\n'));
}
function fail(s){output({error:s},s);process.exit(2);}
function changed(p){
  if(!exists(p))return true;
  const v=inspect(root,p);
  return v.hash!==undefined?v.hash!==F[p]?.hash:v.bytes!==F[p]?.bytes;
}
function warn(files) {
  if(!repo||key!==actual)return;
  const bad=[...new Set(files)].filter(p=>F[p]&&changed(p));
  if(bad.length)notes.push('以下文件与索引不同，按符号复核或 refresh。'+bad.map(short).join('、'));
}
if(cmd==='check'||cmd==='refresh') {
  if(key!==actual)fail('请在当前分支运行 check 或 refresh，去掉跨分支参数。');
  if(!repo||git(root,'rev-parse','--show-prefix')!=='')fail('请在包含完整 .ai 目录的 3d-study Git 工作区运行。');
  const pp=paths(root);
  if(cmd==='refresh'){
    if(has('train')||has('main'))fail('refresh 只更新本地工作区。请去掉分支参数。');
    const data=build(root,pp.map(path=>({path})),git(root,'branch','--show-current')||'detached',head);
    data.profile=actual;
    const dest=resolve(root,'.ai/local.json');
    writeFileSync(dest+'.tmp',JSON.stringify(data,null,1)+'\n');
    renameSync(dest+'.tmp',dest);
    info.source='local';info.commit=head;
    notes.length=0;
    output({files:pp.length,unresolved:data.unresolved},'已更新 .ai/local.json，共 '+pp.length+' 个文件。人工表和坐标保留原基线。\n未解析引用 '+JSON.stringify(data.unresolved));
  } else {
    const current=new Set(pp);
    const diff={added:pp.filter(p=>!F[p]),missing:list.filter(p=>!current.has(p)),changed:list.filter(p=>current.has(p)&&changed(p))};
    const n=Object.values(diff).flat().length;
    output(diff,n?JSON.stringify(diff,null,2):'匹配 '+list.length+' 个文件。文本按 LF 归一化比对，二进制只比大小。');
    if(n)process.exitCode=1;
  }
  process.exit(process.exitCode||0);
}
const rows=read('AI_INDEX.md').split(/\r?\n/).filter(l=>l.startsWith('| ')).map(l=>l.split('|').slice(1,-1).map(s=>s.replace(/\x60/g,'').trim()));
if(key==='main'&&cmd==='find'&&!has('main')&&/联机|队友|冒险|奇遇|商会|村庄|聚落|金穗|曦门|驿道|巡礼|surveySite|multiplayer|adventure/i.test(input))
  notes.push('当前使用 main 索引。联机、冒险和河谷聚落等功能请加 --train 对照开发分支，例如 node .ai/find.mjs --train \"队友漂移\"。');
const routes=rows.filter(r=>r.length===4 && (key==='train'?/^\d\d /:/^M\d /).test(r[0]));
const points=key==='train'?rows.filter(r=>r.length===5&&/^\d\d$/.test(r[4])).map(([name,id,x,z,row])=>({name,id,x:+x,z:+z,row})):[];
function commands(c,id) {
  const alt={build:'pnpm build',verify:'pnpm verify',flight:'node scripts/skybound-flight.mjs high --photos --cruise',frames:'node scripts/skybound-frames.mjs capital street lake aerial grove night',py:'python -m unittest discover -s deploy/train',手测:'按文档手动复现'};
  return c.split(' ').map(t=>alt[t]||'node scripts/verify-'+(t==='train-3d'?'':'skybound-')+t+'.mjs'+(t==='mere-browser'&&id==='24'?' frost':t==='browser'&&id==='29'?' --mobile':''));
}
function route(r) {
  const [header,loc,note,t]=r,id=header.split(' ')[0];
  const first=loc.split(' → ').map(a=>{
    const [,p,l,s]=a.match(/^(.+?):(\d+)(?: (\S+))?$/),file=absolute(p);
    let line=+l,changed=false;
    if(db!==base){
      const found=F[file]?.symbols?.filter(d=>d[0]===s)||[];
      if(found.length===1)line=found[0][1];
      else if(!F[file]||F[file].hash!==base.files[file]?.hash)changed=true;
    }
    return {file,line,symbol:s,recheck:changed};
  });
  return {id,topic:header.slice(id.length+1),first,note,verify:commands(t,id)};
}
function routeText(r) {
  return r.id+'  '+r.topic+'\n  '+r.first.map(a=>short(a.file)+':'+a.line+(a.symbol?' '+a.symbol:'')+(a.recheck?' [复核]':'')).join(' → ')+'\n  '+r.note+'\n  '+r.verify.join('\n  ');
}
function showRoutes(results,places=[]) {
  if(!results.length)fail('无匹配。请换一个症状、文件名或函数名。');
  const matches=results.map(route);
  warn(matches.flatMap(r=>r.first.map(a=>a.file)));
  const lines=places.map(p=>p.name+'  ('+p.x+', '+p.z+')  #'+p.row+(p.distance!=null?'  约 '+p.distance+' m':''));
  output({places,matches},[...lines,...matches.map(routeText)].join('\n\n'));
}
const cap=(a,n)=>has('all')?a:a.slice(0,n);
const low=s=>s.toLowerCase(),q=low(input).replace(/\(\)$/,'');
function matchFiles(s) {
  const target=low(s.replace(/^\.\//,'')).replace(/^.*\/train-3d-2\//,'apps/web/train/');
  const exact=list.filter(p=>[low(p),low(short(p))].includes(target));
  return exact.length?exact:list.filter(p=>low(p).endsWith('/'+target)||target.endsWith('/'+low(p)));
}
function single(s) {
  const found=matchFiles(s);
  if(found.length!==1)fail(found.length?'请补全路径。'+found.map(short).join('、'):'索引未收录 '+s);
  return found[0];
}
function refs(p) {
  const incoming=[],outgoing=(F[p].links||[]).map(([target,line,kind])=>({target,line,kind}));
  for(const source of list)for(const [target,line,kind,names] of F[source].links||[])
    if(target===p)incoming.push({source,line,kind,names});
  const queue=[[db.entry]],seen=new Set();let path=[];
  for(const trail of queue){
    const end=trail.at(-1);
    if(end===p){path=trail;break;}
    if(seen.has(end))continue;
    seen.add(end);
    for(const [target] of F[end]?.links||[])if(!seen.has(target))queue.push([...trail,target]);
  }
  return {incoming,outgoing,path};
}
function fileReport(p,line) {
  const f=F[p],{incoming,outgoing,path}=refs(p),defs=f.symbols||[];
  if(line!==undefined&&(!f.lines||line<1||line>f.lines))fail('超出文本行数。'+p+' '+String(f.lines||0));
  warn([p]);
  const symbols=line?defs.filter(x=>x[1]<=line&&x[2]>=line).sort((a,b)=>(a[2]-a[1])-(b[2]-b[1])):defs;
  const tests=incoming.filter(x=>x.source.startsWith('scripts/verify-')).map(x=>x.source);
  const relevant=routes.filter(r=>r[1].split(' → ').some(a=>a.startsWith(short(p)+':'))).map(r=>r[0]);
  const l=[p+(line?':'+line:''),path.length?'网页路径  '+path.map(short).join(' → '):'未从网页入口静态追到，另查测试、工具或服务端。'];
  if(line)l.push('所属定义  '+(symbols.map(([n,a,b])=>n+' '+a+'–'+b).join(' ← ')||'顶层或匿名代码'));
  if(f.exports)l.push('导出  '+f.exports.join(', '));
  if(!line&&cmd!=='refs'&&defs.length)l.push('定义  '+cap(defs,25).map(([n,a])=>n+'@'+a).join(', ')+(defs.length>25&&!has('all')?' …':''));
  if(incoming.length)l.push('直接引用者 ('+incoming.length+')  '+incoming.map(x=>short(x.source)+':'+x.line).join('  '));
  if(outgoing.length)l.push('引用目标 ('+outgoing.length+')  '+outgoing.map(x=>short(x.target)+'@'+x.line).join('  '));
  if(f.external)l.push('外部依赖  '+[...new Set(f.external)].join(', '));
  if(tests.length)l.push('直接关联检查  '+tests.map(t=>'node '+t).join('\n  '));
  if(relevant.length)l.push('查表  '+relevant.join('\n  '));
  output({file:p,line,symbols,exports:f.exports||[],external:f.external||[],path,incoming,outgoing,tests,relevant},l.join('\n'));
}
function showSymbols(syms) {
  const matches=cap(syms,14);
  warn(matches.map(m=>m.file));
  output({count:syms.length,matches},matches.map(m=>m.file+':'+m.line+'  '+m.name+(m.exported?' [export]':'')+'  '+m.kind).join('\n'));
}
function query(){
  if(cmd==='near'){
    if(!points.length)fail('main 快照没有地标坐标表。对照开发分支请用 node .ai/find.mjs --train near X Z。');
    const [x,z]=plain.map(Number);
    if(plain.length!==2||![x,z].every(Number.isFinite))fail('用法为 near X Z');
    const near=points.map(p=>({...p,distance:Math.round(Math.hypot(p.x-x,p.z-z))})).sort((a,b)=>a.distance-b.distance).slice(0,3);
    return showRoutes([...new Set(near.map(p=>routes.find(r=>r[0].startsWith(p.row+' '))))],near);
  }
  const pos=input.match(/([^()\s]+?\.(?:m?js|css|html|py|yml|json|frag))(\?[^:\s]+)?:(\d+)(?::\d+)?/i);
  if(pos){
    const fromUrl=pos[1].replace(/^https?:\/\/[^/]+\//i,'').replace(/^train-3D-2\//i,'');
    return fileReport(single(fromUrl),Number(pos[3]));
  }
  if(['refs','file','at'].includes(cmd)||matchFiles(input).length)return fileReport(single(input));
  if(/^(?:m\d|\d{1,2})$/.test(q))return showRoutes(routes.filter(r=>r[0].startsWith(q.toUpperCase().padStart(2,'0')+' ')));
  const exact=[],partial=[];
  for(const [file,f] of Object.entries(F))for(const [name,line,end,kind] of f.symbols||[]){
    const m={file,name,line,end,kind,exported:!!f.exports?.includes(name)};
    if(low(name)===q)exact.push(m);
    else if(low(name).includes(q))partial.push(m);
  }
  if(cmd!=='route'&&exact.length)return showSymbols(exact);
  if(cmd==='symbol'){
    if(partial.length)return showSymbols(partial);
    fail('没有匹配的定义。');
  }
  const tokens=s=>s.match(/[a-z0-9_./-]+|[\u3400-\u9fff]+/g)||[];
  const grams=[...new Set(tokens(q).flatMap(s=>/^[\u3400-\u9fff]/.test(s)?[...s].slice(1).map((_,i)=>s.slice(i,i+2)):[s]))];
  const places=points.filter(p=>p.name.split(' · ').some(n=>q.includes(n)||(q.length>=2&&n.includes(q)))||low(p.id)===q);
  const scores=routes.map(r=>{
    const title=low(r[0]),body=low(r[1]+' '+r[2]+' '+r[3]),id=r[0].split(' ')[0];
    let score=places.some(p=>p.row===id)?25:0;
    if(title.includes(q))score+=20;
    if(body.includes(q))score+=8;
    for(const g of grams)score+=title.includes(g)?5:body.includes(g)?1:0;
    return {r,score};
  }).filter(t=>t.score>0).sort((a,b)=>b.score-a.score);
  if(scores.length){
    const cut=has('all')?0:scores[0].score*.42;
    return showRoutes(cap(scores.filter(s=>s.score>=cut).map(s=>s.r),3),places);
  }
  if(partial.length)return showSymbols(partial);
  const paths=cap(list.filter(p=>low(p).includes(q)),16);
  if(paths.length)return output({paths},paths.join('\n'));
  fail('无匹配。试试更短的中文关键词、函数名或文件名。');
}
query();
