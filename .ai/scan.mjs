// Only reads source text. No eval, imports of project modules, writes to source or network.
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { posix as path, resolve } from 'node:path';
const require=createRequire(import.meta.url);
const normalize=s=>s.replace(/\r\n/g,'\n');
const textRE=/\.(m?js|cjs|css|html|json|py|md|frag|glsl|txt|svg|ya?ml|conf|ts|tsx|jsx)$|(?:^|\/)\.(gitignore|gitattributes)$/i;
export function git(root,...args) {
  try { return execFileSync('git',['-C',root,...args],{encoding:'utf8',stdio:['ignore','pipe','ignore'],maxBuffer:32*1024**2}).trimEnd(); }
  catch { return null; }
}
export function paths(root) {
  const list=git(root,'ls-files','-z','--cached','--others','--exclude-standard');
  if(!list) throw Error('需要在 3d-study 的 Git 工作区中更新。');
  return [...new Set(list.split('\0').filter(p=>p && !/^(?:\.ai\/|AGENTS\.md$|AI_INDEX\.md$)/.test(p)
    && !/(^|\/)(node_modules|\.git|\.env[^/]*|dist-train|\.tmp|\.shots)(\/|$)/.test(p)
    && /^(?:apps\/web\/|scripts\/|assets\/|docs\/|deploy\/train\/|\.github\/workflows\/|README\.md$|package\.json$|pnpm-[^/]+\.yaml$|\.gitignore$)/.test(p)
    && existsSync(resolve(root,p)) && statSync(resolve(root,p)).isFile()))].sort();
}
export function inspect(root,p) {
  const file=resolve(root,p);
  if(!textRE.test(p))return {bytes:statSync(file).size};
  const body=normalize(readFileSync(file,'utf8'));
  return {body,lines:body ? body.split('\n').length-Number(body.endsWith('\n')):0,
    hash:createHash('sha256').update(body).digest('hex').slice(0,20)};
}
function parser() {
  try {return require('acorn');} catch {}
  try {return require('internal/deps/acorn/acorn/dist/acorn');} catch {}
  throw Error('请用 node --expose-internals .ai/find.mjs refresh，或提供本机可解析的 acorn 8.14+。普通查询无需解析器。');
}
const start=n=>n.loc.start.line;
const end=n=>n.loc.end.line;
function names(n) {
  if(!n)return [];
  if(n.type==='Identifier')return [n.name];
  if(n.type==='ObjectPattern')return n.properties.flatMap(v=>names(v.value??v.argument));
  if(n.type==='ArrayPattern')return n.elements.flatMap(names);
  if(n.type==='RestElement')return names(n.argument);
  if(n.type==='AssignmentPattern')return names(n.left);
  return [];
}
function walk(node,visit,parent=null,depth=0) {
  if(!node?.type)return;
  visit(node,parent,depth);
  if(/Function/.test(node.type))depth++;
  for(const [k,v] of Object.entries(node)) {
    if(['loc','type','start','end'].includes(k))continue;
    if(Array.isArray(v)) { for(const child of v)if(child?.type)walk(child,visit,node,depth); }
    else if(v?.type)walk(v,visit,node,depth);
  }
}
function js(acorn,source,f,link) {
  const tree=acorn.parse(source,{ecmaVersion:'latest',sourceType:'module',locations:true,allowHashBang:true});
  const defs=[],exports=new Set(),def=(key,node,kind)=>{if(key)defs.push([key,start(node),end(node),kind]);};
  const name=n=>n?.name??n?.value;
  const val=n=>n?.type==='Literal'?n.value:n?.type==='TemplateLiteral'&&!n.expressions.length?n.quasis[0].value.cooked:null;
  walk(tree,(n,p,depth)=>{
    if(n.type==='ImportDeclaration'||n.type==='ExportAllDeclaration'||(n.type==='ExportNamedDeclaration'&&n.source)){
      const used=n.specifiers?.map(s=>name(s.imported)??(s.type==='ImportDefaultSpecifier'?'default':name(s.local)))||[];
      link(val(n.source),start(n),n.type==='ImportDeclaration'?'import':'reexport',used);
    }
    if(n.type==='ImportExpression')link(val(n.source),start(n),'dynamic');
    if(n.type==='NewExpression' && n.callee.name==='URL' && n.arguments[1]?.property?.name==='url'){
      link(val(n.arguments[0]),start(n),p?.callee?.name==='Worker'?'worker':'url');
    }
    if(n.type==='CallExpression'&& n.callee?.object?.type==='MetaProperty'&&n.callee.property?.name==='glob')
      for(const a of n.arguments[0]?.elements??[n.arguments[0]])link(val(a),start(n),'glob');
    if(n.type==='ExportNamedDeclaration'||n.type==='ExportDefaultDeclaration') {
      if(n.type==='ExportDefaultDeclaration')exports.add('default');
      for(const s of n.specifiers??[])exports.add(name(s.exported));
      if(n.declaration?.id)exports.add(name(n.declaration.id));
      for(const d of n.declaration?.declarations??[])for(const k of names(d.id))exports.add(k);
    }
    if(n.type==='FunctionDeclaration'||n.type==='ClassDeclaration')def(name(n.id),n,n.type==='ClassDeclaration'?'class':'fn');
    if(n.type==='VariableDeclarator') {
      const fn=/Function/.test(n.init?.type);
      if(!depth||fn)for(const k of names(n.id))def(k,n,fn?'fn':'value');
    }
    if((n.type==='Property'||n.type==='MethodDefinition') && !n.computed && /Function/.test(n.value?.type))
      def(name(n.key),n,n.kind==='get'?'get':'method');
    if(n.type==='AssignmentExpression' && n.left.type==='MemberExpression' && /Function/.test(n.right?.type))
      def(name(n.left.property),n,'handler');
  });
  if(exports.size)f.exports=[...exports].sort();
  if(defs.length)f.symbols=defs;
}
export function build(root,entries,branch,commit) {
  const acorn=parser(),all=new Set(entries.map(e=>e.path)),files={},unresolved=[];
  for(const {path:p,size} of entries){
    const {body, ...info}=textRE.test(p)?inspect(root,p):{bytes:size??statSync(resolve(root,p)).size};
    const f=files[p]=info;
    if(body===undefined)continue;
    function link(spec,line,type,used=[]) {
      if(!spec||typeof spec!=='string')return;
      if(!spec.startsWith('.')){(f.external??=[]).push(spec);return;}
      const raw=spec.split(/[?#]/)[0],target=path.join(path.dirname(p),raw);
      if(raw.endsWith('/')){(f.directories??=[]).push([target,line]);return;}
      if(type==='dynamic' && /^scripts\//.test(p) && ['./atlas.js','./navigation.js','./land.js'].includes(spec)
          && !all.has(target) && all.has(path.join('apps/web/train',raw)) && body.includes('.evaluate(')){
        (f.links??=[]).push([path.join('apps/web/train',raw),line,'page-import']);return;
      }
      if(target.includes('/node_modules/')){(f.external??=[]).push(spec);return;}
      let targets=[target];
      if(type==='glob' && target.includes('*')){
        const re=new RegExp('^'+target.split('*').map(part=>part.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('[^/]*')+'$');
        targets=[...all].filter(t=>re.test(t));
      }
      if(!targets.length||!all.has(targets[0])){unresolved.push([p,line,spec,type]);return;}
      for(const t of targets) (f.links??=[]).push(used.length?[t,line,type,used]:[t,line,type]);
    }
    if(/\.(?:[cm]?js)$/.test(p))js(acorn,body,f,link);
    if(/\.py$/.test(p)) {
      const rows=body.split('\n');
      for(let i=0;i<rows.length;i++) {
        const m=rows[i].match(/^(\s*)(?:async )?(def|class)\s+([\w]+)/);
        if(!m)continue;
        let j=i+1;
        while(j<rows.length&&(!rows[j].trim()||rows[j].search(/\S/)>m[1].length))j++;
        while(j>i+1&&!rows[j-1].trim())j--;
        (f.symbols??=[]).push([m[3],i+1,j,m[2]]);
      }
    }
    if(/\.(html|css)$/.test(p)) {
      const html=p.endsWith('.html');
      const re=html?/\b(?:src|href)=["'](\.[^"']+)["']/g:/(?:url\(|@import\s+)["']?(\.[^"')\s]+)[)"']/g;
      for(const m of body.matchAll(re))link(m[1],body.slice(0,m.index).split('\n').length,html?'html':'css');
    }
  }
  const entry='apps/web/train/index.html',seen=new Set();
  function visit(p){ if(seen.has(p)||!files[p])return; seen.add(p); for(const [q] of files[p].links??[])visit(q); }
  visit(entry);
  for(const p of seen)files[p].web=true;
  const verify=JSON.parse(readFileSync(resolve(root,'package.json'),'utf8')).scripts?.verify??'';
  return {schema:1,repo:'godblessmezyan-art/3d-study',branch,commit,entry,
    format:{symbols:['name','startLine','endLine','kind'],links:['target','sourceLine','kind','importedNames?'],
      web:'Reachable from train/index.html via supported static references including lazy modules and workers. Not runtime coverage.',
      hash:'First 20 hex characters of SHA-256 of LF-normalized UTF-8 text. Other files use size only.'},
    verify:[...verify.matchAll(/node\s+(scripts\/[^\s]+\.mjs)/g)].map(m=>m[1]),unresolved,files};
}
