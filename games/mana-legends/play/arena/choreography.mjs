// All transforms are local to the existing rig. Called after pose() has
// reset the bones, so sampling the same moment twice cannot build up drift.
// Time comes exclusively from playback, including pause, skip and replay.
const bell = p => p > 0 && p < 1 ? Math.sin(Math.PI * p) : 0;

function spread(bones, amount) {
  bones.wingR.rotation.z += amount;
  bones.wingL.rotation.z -= amount;
}

function commander(actor, time, cast, cheer) {
  const b = actor.rig.bones;
  const body = b.body;
  const arrival = bell((time - actor.enterAt) / .72);
  const launch = bell((time - actor.finishAt) / .90);
  const crown = cheer * (1 - launch) * (.82 + .18 * Math.sin(7 * time + actor.phase));
  // A closing strike and normal spell share castAt. Ease into the stronger
  // flourish without doubling the arm/neck angles or adding another emitter.
  const power = Math.max(cast, launch);
  switch (actor.cardId) {
    case 'the-ur-dragon':
      // Open both wings for a broad descent and throw the head back to roar.
      spread(b, .56 * arrival + .36 * power + .52 * crown);
      body.position.y += .20 * arrival + .10 * power + .13 * crown;
      body.rotation.x -= .15 * arrival + .12 * power + .23 * crown;
      b.neck1.rotation.x += .28 * power - .30 * crown;
      b.jaw.rotation.x = Math.max(b.jaw.rotation.x, .63 * crown);
      b.tail0.rotation.y += .48 * launch;
      break;
    case 'edgar-markov':
      // Formal bow, then draw life back into the chalice. Toast the survivors.
      body.rotation.y += .32 * arrival - .36 * power + .18 * crown;
      b.torso.rotation.x += .38 * arrival - .12 * crown;
      b.armL.rotation.x -= 1.24 * power + .63 * arrival;
      b.armL.rotation.z -= .38 * power;
      b.armR.rotation.z += .66 * launch;
      b.armL.rotation.x += (-2.16 - b.armL.rotation.x) * crown;
      b.armR.rotation.z += .32 * crown;
      b.head.rotation.x -= .17 * power + .09 * crown;
      break;
    case 'atraxa': {
      // The two pairs of wings unfurl in opposition. Lift the spear and rise.
      body.position.y += .28 * arrival + .17 * power + .2 * crown;
      body.rotation.y -= .46 * arrival;
      const bloom = .58 * arrival + .44 * power + .39 * crown;
      spread(b, bloom);
      b.wingR2.rotation.z -= bloom;
      b.wingL2.rotation.z += bloom;
      b.armL.rotation.z -= 1.16 * power + .70 * crown;
      b.armR.rotation.x -= .50 * power + .35 * launch;
      b.tail0.rotation.x += .48 * launch;
      break;
    }
    case 'niv-mizzet': {
      // Bank into the cast, then snap the neck toward a second arc.
      const arc = Math.sin((time - actor.castAt) * 13) * power;
      body.rotation.z += .37 * arrival + .19 * power + .16 * crown;
      body.rotation.y -= .30 * power + .19 * crown;
      b.neck0.rotation.y += .40 * arc - .25 * arrival;
      b.neck1.rotation.x += .19 * crown - .4 * launch;
      b.wingL.rotation.z -= .41 * arrival + .42 * arc;
      b.wingR.rotation.z += .45 * power + .31 * crown;
      break;
    }
    case 'rafiq':
      // Draw the greatsword across his chest, point, then give a high salute.
      body.rotation.y -= .47 * arrival - .44 * power + .25 * crown;
      b.armR.rotation.x -= 1.05 * arrival;
      b.armR.rotation.y += .68 * arrival - .66 * power;
      b.armR.rotation.z -= .55 * launch;
      b.armR.rotation.x += (-2.5 - b.armR.rotation.x) * crown;
      b.armR.rotation.z += .24 * crown;
      b.torso.rotation.x += .17 * power;
      b.cape.rotation.x += .3 * launch;
      break;
    case 'korvold':
      // A heavy landing, ravenous bite and an upward toss of the crown.
      body.position.y -= .14 * arrival + .08 * power;
      body.rotation.x += .22 * arrival + .18 * power - .13 * crown;
      b.neck0.rotation.x += .4 * arrival - .52 * crown;
      b.neck0.rotation.y += .37 * launch;
      b.jaw.rotation.x = Math.max(b.jaw.rotation.x, .54 * power + .22 * crown);
      b.tail1.rotation.y -= .53 * power + .53 * crown;
      spread(b, -.35 * arrival + .2 * launch);
      break;
  }
}

// Keep the moment of contact fixed for every weapon. Weight, anticipation,
// follow-through and footwork may differ without retiming the impact event.
export function choreograph(actor, time, cast, cheer) {
  if (actor.commander) return commander(actor, time, cast, cheer);
  const { bones, spec } = actor.rig;
  const body = bones.body;
  const wind = bell(actor.attack / .49);
  const recovery = bell((actor.attack - .55) / .45);
  const stride = actor.walking;
  if (spec.flying) {
    body.rotation.z += .10 * stride * Math.sin(time * 4 + actor.phase);
    body.position.y += .11 * wind - .08 * recovery;
    body.rotation.x -= .11 * wind - .14 * recovery;
  } else if (spec.gait === 'prowl' || spec.gait === 'scurry') {
    body.position.y -= .045 * wind;
    body.rotation.y += .11 * stride * Math.sin(time * 10 + actor.phase);
    body.position.z += .07 * recovery - .10 * wind;
  } else if (spec.gait === 'stomp' || spec.attack === 'slam') {
    body.rotation.x += .15 * recovery - .22 * wind;
    body.position.y -= .045 * recovery;
  } else if (spec.attack === 'cast') {
    body.rotation.y += .24 * wind - .13 * recovery;
    body.position.z -= .055 * wind;
  } else {
    body.position.z -= .07 * wind;
    body.rotation.z += .08 * wind - .04 * recovery;
  }
}
