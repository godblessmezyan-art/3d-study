import * as T from 'three';

function material(color, roughness = .72, metalness = 0) {
  return new T.MeshStandardMaterial({ color, roughness, metalness });
}

function capsule(radius, length, mat) {
  return new T.Mesh(new T.CapsuleGeometry(radius, length, 5, 10), mat);
}

function mesh(geometry, mat) {
  const item = new T.Mesh(geometry, mat);
  item.castShadow = true;
  item.receiveShadow = true;
  return item;
}

export function createTraveler() {
  const root = new T.Group();
  root.name = 'traveler';
  const model = new T.Group();
  model.position.y = .02;
  root.add(model);

  const coat = material(0x29515a), coatDark = material(0x19353e), skin = material(0xd8956d);
  const hair = material(0x1b2730), scarf = material(0xe7ad5c), leather = material(0x5a382b);
  const boot = material(0x202a32), brass = material(0xd8a55c, .44, .22);
  const hips = mesh(new T.CylinderGeometry(.225, .27, .27, 10), coatDark);
  hips.position.y = .92;
  const torso = capsule(.28, .57, coat);
  torso.position.y = 1.25;
  torso.scale.set(1, 1, .78);
  model.add(hips, torso);

  const neck = mesh(new T.CylinderGeometry(.105, .12, .16, 8), skin);
  neck.position.y = 1.64;
  const head = mesh(new T.SphereGeometry(.205, 14, 10), skin);
  head.position.set(0, 1.82, -.01);
  const hairCap = mesh(new T.SphereGeometry(.216, 14, 8, 0, Math.PI * 2, 0, Math.PI * .58), hair);
  hairCap.position.set(0, 1.87, -.015);
  const fringe = mesh(new T.BoxGeometry(.29, .09, .11), hair);
  fringe.position.set(0, 1.79, -.18);
  const scarfRing = mesh(new T.TorusGeometry(.14, .035, 7, 12), scarf);
  scarfRing.rotation.x = Math.PI / 2;
  scarfRing.position.set(0, 1.59, -.015);
  const pin = mesh(new T.SphereGeometry(.035, 8, 6), brass);
  pin.position.set(.13, 1.59, -.13);
  model.add(neck, head, hairCap, fringe, scarfRing, pin);

  const leftLeg = new T.Group(), rightLeg = new T.Group();
  leftLeg.position.set(-.105, .82, 0); rightLeg.position.set(.105, .82, 0);
  const leftShin = capsule(.105, .54, boot), rightShin = capsule(.105, .54, boot);
  leftShin.position.y = -.31; rightShin.position.y = -.31;
  const leftFoot = mesh(new T.BoxGeometry(.18, .11, .3), boot), rightFoot = mesh(new T.BoxGeometry(.18, .11, .3), boot);
  leftFoot.position.set(0, -.61, -.07); rightFoot.position.set(0, -.61, -.07);
  leftLeg.add(leftShin, leftFoot); rightLeg.add(rightShin, rightFoot);
  model.add(leftLeg, rightLeg);

  const leftArm = new T.Group(), rightArm = new T.Group();
  leftArm.position.set(-.3, 1.48, 0); rightArm.position.set(.3, 1.48, 0);
  const leftSleeve = capsule(.095, .43, coatDark), rightSleeve = capsule(.095, .43, coatDark);
  leftSleeve.position.y = -.23; rightSleeve.position.y = -.23;
  const leftHand = mesh(new T.SphereGeometry(.095, 9, 7), skin), rightHand = mesh(new T.SphereGeometry(.095, 9, 7), skin);
  leftHand.position.y = -.5; rightHand.position.y = -.5;
  leftArm.add(leftSleeve, leftHand); rightArm.add(rightSleeve, rightHand);
  model.add(leftArm, rightArm);

  const bag = mesh(new T.BoxGeometry(.2, .31, .11), leather);
  bag.position.set(.28, 1.1, .16);
  bag.rotation.z = -.16;
  model.add(bag);
  const strap = mesh(new T.TorusGeometry(.22, .018, 5, 16, Math.PI * 1.25), leather);
  strap.rotation.set(Math.PI / 2, 0, -.35);
  strap.position.set(.01, 1.34, .14);
  model.add(strap);

  const parts = { model, leftLeg, rightLeg, leftArm, rightArm, scarfRing };
  let phase = 0;
  let last = { speed: 0, grounded: true, running: false, mode: 'field', pitch: 0 };
  function update(dt, state = {}) {
    last = { ...last, ...state };
    const speed = Math.max(0, Number(last.speed) || 0);
    const moving = speed > .08;
    phase += dt * (moving ? (last.running ? 10.5 : 7.4) : 2.0);
    const stride = moving ? Math.sin(phase) * Math.min(.62, speed / (last.running ? 9 : 5.5)) : 0;
    const bounce = moving && last.grounded ? Math.abs(Math.sin(phase)) * (last.running ? .035 : .018) : 0;
    parts.model.position.y += (bounce - parts.model.position.y) * Math.min(1, dt * 12);
    parts.leftLeg.rotation.x += (stride - parts.leftLeg.rotation.x) * Math.min(1, dt * 16);
    parts.rightLeg.rotation.x += (-stride - parts.rightLeg.rotation.x) * Math.min(1, dt * 16);
    parts.leftArm.rotation.x += (-stride * .7 - parts.leftArm.rotation.x) * Math.min(1, dt * 14);
    parts.rightArm.rotation.x += (stride * .7 - parts.rightArm.rotation.x) * Math.min(1, dt * 14);
    parts.scarfRing.rotation.z = Math.sin(phase * .5) * (moving ? .12 : .025);
    if (!last.grounded) {
      parts.leftLeg.rotation.x += -.12;
      parts.rightLeg.rotation.x += -.12;
      parts.leftArm.rotation.x += -.22;
      parts.rightArm.rotation.x += -.22;
    }
    const lean = moving ? (last.running ? -.08 : -.035) : 0;
    parts.model.rotation.x += (lean - parts.model.rotation.x) * Math.min(1, dt * 10);
  }
  function dispose() {
    root.traverse(item => {
      if (item.geometry) item.geometry.dispose();
      if (item.material) item.material.dispose();
    });
  }
  return { root, update, dispose };
}
