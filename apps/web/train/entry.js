// Keep the gallery and the multiplayer game in separate WebGL contexts.
if(new URLSearchParams(location.search).has('characters')){
  document.title='苍穹旅人 · 角色试装间';
  document.body.replaceChildren();
  import('./characters/gallery.js').catch(error=>{
    document.body.textContent='角色试装间载入失败，请刷新页面重试。';
    console.error(error);
  });
}else{
  document.getElementById('characters-open').onclick=()=>window.open('?characters','_blank','noopener');
  import('./main.js');
}
