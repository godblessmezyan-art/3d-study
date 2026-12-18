// Optional, local-only fixture for the standalone project without a library
// server. Exercise the real reader, including content sanitization and return.
export async function localBookFixture(page,address) {
  if(!process.env.SKYBOUND_FIXTURE) return;
  const {hostname,origin}=new URL(address);
  if(!['127.0.0.1','localhost'].includes(hostname)) throw Error('Local test server required');
  const book={slug:'dawn',title:'无尽旅途',author:'苍穹旅人'};
  const base=origin+'/digital-study/api/books';
  await page.route(base,route=>route.fulfill({json:[book]}));
  await page.route(base+'/dawn/space',route=>route.fulfill({json:{book,resources:[]}}));
  await page.route(base+'/dawn',route=>route.fulfill({json:{
    contentHtml:'<h1>曙光王都</h1><p>列车越过湖畔，晨光从蓝色的尖顶间透进车窗。</p>'
  }}));
}
