// Exercise the same modal and scene picking on mouse and touch clients.
export async function menuTool(page,selector,touch=false) {
  const press=target=>touch?page.tap(target):page.click(target);
  await press('#menu-open');
  await press('#travel-menu '+selector);
}

export async function summonAndBoard(page,touch=false) {
  const press=selector=>touch?page.tap(selector):page.click(selector);
  await press('#pack-open');
  await press('#fleet-tab');
  await press('#pack-summon');
  await press('#context-action[data-action=board]');
  await page.waitForFunction(()=>journey.motion.body.mode==='walk'&&!journey.motion.transitioning);
}

// The second slot always represents the sole weapon selected in the pack.
export async function equipFromPack(page,key,touch=false){
  const click=s=>touch?page.tap(s):page.click(s);
  await page.waitForFunction(()=>journey.combat.visible&&!document.querySelector('#duel-attack').disabled);
  await click('#duel-pack');
  await click('#item-'+key);
  await click('#use-item');
  await page.waitForFunction(key=>journey.world.adventure.inventory.weapon===key,key);
  await click('#pack .dismiss');
}

export async function openSideDoor(page,touch=false) {
  if(await page.locator('#tour [data-action=walk]').isVisible()) {
    const stand=page.locator('#tour [data-action=walk]');
    if(touch)await stand.tap();else await stand.click();
  } else if(!await page.locator('#train[data-view=walk]').count())await page.keyboard.press('Shift+2');
  const local=await page.evaluate(()=>!!window.journey);
  if(local) {
    await page.waitForFunction(()=>journey.motion.body.mode==='walk' && !journey.motion.transitioning);
    // Set only the starting pose. Hit the actual leaf, then wait for it to slide.
    await page.evaluate(()=>{
      for(const pose of [journey.motion.body,journey.motion.eye])
        Object.assign(pose,{x:0,z:3,yaw:-Math.PI/2,pitch:-.12});
    });
    await page.waitForFunction(()=>journey.world.hit(innerWidth/2,innerHeight/2)==='door');
    const {width,height}=page.viewportSize();
    if(touch)await page.touchscreen.tap(width/2,height/2);
    else await page.mouse.click(width/2,height/2);
    await page.waitForFunction(()=>journey.motion.canExit);
  } else {
    await page.keyboard.press('Shift+1');
    await page.waitForSelector('#train[data-view=seat]');
    await page.keyboard.press('Shift+2');
    await page.keyboard.down('s');
    try {await page.waitForSelector('#context-action[data-action=door]');}
    finally {await page.keyboard.up('s');}
    await page.click('#context-action');
  }
  await page.waitForSelector('#train[data-view=door]');
}

export async function leaveTrain(page,touch=false) {
  await openSideDoor(page,touch);
  if(touch)await page.tap('#jump');
  else await page.keyboard.press('Space');
  await page.waitForSelector('#train[data-view=field]');
}
