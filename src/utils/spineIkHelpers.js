import { Assets } from 'pixi.js';
import {
  AtlasAttachmentLoader,
  MeshAttachment,
  Physics,
  RegionAttachment,
  SkeletonJson,
  Spine,
  SpineTexture,
  TextureAtlas,
} from '@esotericsoftware/spine-pixi-v8';

export const HEADER_HEIGHT = 56;
export const TIMELINE_HEIGHT = 200;
export const DURATION_BAR_HEIGHT = 24;
export const IK_POSE_ROW_HEIGHT = 34;
export const CLIP_ROW_HEIGHT = 34;
export const TRACK_LABEL_WIDTH = 64;
export const DEFAULT_PIXELS_PER_SECOND = 276;
export const MIN_PIXELS_PER_SECOND = 48;
export const MAX_PIXELS_PER_SECOND = 640;

export const PRIMARY_AN_TRACK_INDEX = 0;
export const SECONDARY_AN_TRACK_INDEX = 1;
export const QUATERNARY_AN_TRACK_INDEX0 = 3;
export const QUATERNARY_AN_TRACK_INDEX1 = 4;

export const CDr_TARGETS = Array.from({ length: 17 }, (_, i) => `target${i + 6}`);

export const IGNORED_IK_CONSTRAINTS = new Set(
  Array.from({ length: 13 }, (_, i) => `target${i + 10}`)
);

export const getIgnoredIkSet = (enableIKBones) => {
  if (!Array.isArray(enableIKBones) || enableIKBones.length === 0) {
    return IGNORED_IK_CONSTRAINTS;
  }
  const enabled = new Set(enableIKBones);
  return new Set(CDr_TARGETS.filter((t) => !enabled.has(t)));
};

export const toProxyUrl = (url) => {
  if (!url) return url;
  if (url.startsWith('https://ovh-assets.autodraft.kr/')) {
    return `/cdn-proxy/ovh-assets.autodraft.kr/${url.slice('https://ovh-assets.autodraft.kr/'.length)}`;
  }
  if (url.startsWith('https://assets.autodraft.kr/')) {
    return `/cdn-proxy/assets.autodraft.kr/${url.slice('https://assets.autodraft.kr/'.length)}`;
  }
  return url;
};

export const TRACK_DEFINITIONS = [
  { kind: 'primary', label: 'Action', color: '#F59E0B' },
  { kind: 'expression', label: 'Expression', color: '#8B5CF6' },
  { kind: 'hands', label: 'Hands', color: '#0EA5E9' },
  { kind: 'legs', label: 'Legs', color: '#22C55E' },
];

export const getTrackIndexForKind = (kind) => {
  if (kind === 'primary') return PRIMARY_AN_TRACK_INDEX;
  if (kind === 'expression') return SECONDARY_AN_TRACK_INDEX;
  if (kind === 'hands') return QUATERNARY_AN_TRACK_INDEX0;
  return QUATERNARY_AN_TRACK_INDEX1;
};

export const getEyeBones = (skeleton) =>
  (skeleton?.bones ?? []).filter((bone) => {
    const name = String(bone.data?.name ?? '');
    return /eye/i.test(name) && !/(brow|lid|lash|socket)/i.test(name);
  });

export const getNeckBone = (skeleton) =>
  (skeleton?.bones ?? []).find((bone) =>
    /(^|[_-])neck([_-]|$)/i.test(String(bone.data?.name ?? ''))
  ) ?? null;

export const getIkConstraints = (skeleton) =>
  skeleton?.ikConstraints ?? [];

export const findIkConstraint = (skeleton, name) =>
  skeleton?.findIkConstraint?.(name) ??
  getIkConstraints(skeleton).find(
    (c) => c.data?.name === name || c.target?.data?.name === name
  ) ??
  null;

export const getHandIkConstraints = (skeleton) => {
  const constraints = getIkConstraints(skeleton);
  const handMatches = constraints.filter((c) => {
    if (!c.target) return false;
    const names = [
      c.data?.name,
      c.target.data?.name,
      ...(c.bones ?? []).map((b) => b.data?.name),
    ];
    return names.some((n) =>
      /(hand|palm|wrist|forearm|upperarm|lowerarm|(^|[_ -])arm([_ -]|$))/i.test(
        String(n ?? '')
      )
    );
  });
  if (handMatches.length >= 2) return handMatches;
  return handMatches;
};

const originalIkMixMap = new WeakMap();

export const getLegIkConstraints = (skeleton) => {
  const handSet = new Set(getHandIkConstraints(skeleton));
  return getIkConstraints(skeleton).filter((c) => {
    if (handSet.has(c)) return false;
    const names = [
      c.data?.name,
      c.target?.data?.name,
      ...(c.bones ?? []).map((b) => b.data?.name),
    ];
    return names.some((n) =>
      /^(4|bone5|2|3|bone3|bone4|kurta|lungi|thigh|calf|shoe|leg|foot|knee)/i.test(
        String(n ?? '')
      ) || /^target([6-9]|1[0-9])$/i.test(String(n ?? ''))
    );
  });
};

export const setLegIkMix = (skeleton, enabled, activeNames, mixOverride) => {
  const legConstraints = getLegIkConstraints(skeleton);
  const shouldEnable = (c) =>
    enabled &&
    (!activeNames ||
      activeNames.size === 0 ||
      activeNames.has(c.data?.name) ||
      activeNames.has(c.target?.data?.name));

  legConstraints.forEach((c) => {
    if (!originalIkMixMap.has(c)) {
      const dataMix = c.data?.mix;
      const val = Number.isFinite(dataMix) ? dataMix : c.mix;
      originalIkMixMap.set(c, Number.isFinite(val) ? val : 1);
    }
    c.mix = shouldEnable(c) ? (mixOverride ?? originalIkMixMap.get(c)) : 0;
  });
};

export const setHandIkMix = (skeleton, enabled, activeNames, mixOverride) => {
  const handConstraints = getHandIkConstraints(skeleton);
  const shouldEnable = (c) =>
    enabled &&
    (!activeNames ||
      activeNames.size === 0 ||
      activeNames.has(c.data?.name) ||
      activeNames.has(c.target?.data?.name));

  handConstraints.forEach((c) => {
    if (!originalIkMixMap.has(c)) {
      const dataMix = c.data?.mix;
      const val = Number.isFinite(dataMix) ? dataMix : c.mix;
      originalIkMixMap.set(c, Number.isFinite(val) ? val : 1);
    }
    c.mix = shouldEnable(c) ? (mixOverride ?? originalIkMixMap.get(c)) : 0;
  });
};

export const captureIkPose = (skeleton) => {
  const pose = {};
  getIkConstraints(skeleton).forEach((c) => {
    pose[c.data.name] = {
      x: c.target.x,
      y: c.target.y,
      rotation: c.target.rotation,
      ik: true,
      mix: c.mix,
    };
  });
  const neck = getNeckBone(skeleton);
  if (neck) {
    pose[neck.data.name] = {
      x: neck.x,
      y: neck.y,
      rotation: neck.rotation,
      ik: false,
    };
  }
  getEyeBones(skeleton).forEach((eye) => {
    pose[eye.data.name] = {
      x: eye.x,
      y: eye.y,
      rotation: eye.rotation,
      ik: false,
    };
  });
  return pose;
};

export const interpolateIkPose = (stack, time) => {
  const times = Object.keys(stack)
    .map(Number)
    .sort((a, b) => a - b);
  if (!times.length) return {};

  const result = {};
  const allKeys = new Set(times.flatMap((t) => Object.keys(stack[t])));
  allKeys.forEach((key) => {
    const keyTimes = times.filter((t) => Boolean(stack[t][key]));
    if (!keyTimes.length || time < keyTimes[0]) return;
    if (time === keyTimes[0]) {
      result[key] = stack[keyTimes[0]][key];
      return;
    }
    const lastTime = keyTimes[keyTimes.length - 1];
    if (time >= lastTime) {
      result[key] = stack[lastTime][key];
      return;
    }
    const nextIdx = keyTimes.findIndex((t) => t >= time);
    const t0 = keyTimes[Math.max(0, nextIdx - 1)];
    const t1 = keyTimes[nextIdx];
    const p0 = stack[t0][key];
    const p1 = stack[t1][key];
    const alpha = (time - t0) / Math.max(t1 - t0, 1e-4);
    const dRot = ((p1.rotation - p0.rotation + 180) % 360) - 180;
    const mix0 = p0.mix ?? 1;
    const mix1 = p1.mix ?? 1;
    result[key] = {
      x: p0.x + alpha * (p1.x - p0.x),
      y: p0.y + alpha * (p1.y - p0.y),
      rotation: p0.rotation + alpha * dRot,
      ik: p0.ik,
      mix: mix0 + alpha * (mix1 - mix0),
    };
  });
  return result;
};

export const applyIkPoseToSkeleton = (skeleton, pose) => {
  Object.entries(pose).forEach(([name, vals]) => {
    const ik = findIkConstraint(skeleton, name);
    if (ik?.target) {
      ik.target.x = vals.x;
      ik.target.y = vals.y;
      ik.target.rotation = vals.rotation;
      if (vals.mix !== undefined) {
        ik.mix = vals.mix;
      }
      return;
    }
    const bone = skeleton.findBone(name);
    if (bone) {
      bone.x = vals.x;
      bone.y = vals.y;
      bone.rotation = vals.rotation;
    }
  });
};

export const refreshSpineMesh = (spine) => {
  if (!spine) return;
  spine.skeleton.updateWorldTransform(Physics.none);
  spine._stateChanged = true;
  spine.onViewUpdate();
};

export const applyTimelineAtTime = (spine, controlClips, time, pose = {}) => {
  let hasPrimary = false;
  let hasHands = false;
  let hasLegs = false;

  TRACK_DEFINITIONS.forEach(({ kind }) => {
    const trackIdx = getTrackIndexForKind(kind);
    const activeClip = [...controlClips]
      .reverse()
      .find(
        (c) => c.kind === kind && time >= c.startTime && time < c.startTime + c.duration
      );
    const currentTrack = spine.state.tracks?.[trackIdx];

    if (!activeClip) {
      if (currentTrack) spine.state.clearTrack(trackIdx);
      return;
    }

    const anim = spine.skeleton.data.animations.find(
      (a) => a?.name === activeClip.animationName
    );
    if (!anim) {
      if (currentTrack) spine.state.clearTrack(trackIdx);
      return;
    }

    if (kind === 'primary') hasPrimary = true;
    if (kind === 'hands') hasHands = true;
    if (kind === 'legs') hasLegs = true;

    let trackEntry = currentTrack;
    if (trackEntry?.animation?.name !== activeClip.animationName) {
      spine.state.clearTrack(trackIdx);
      trackEntry = spine.state.setAnimation(
        trackIdx,
        activeClip.animationName,
        activeClip.loop
      );
    }

    const animDur =
      trackEntry?.animation?.duration || anim.duration || activeClip.duration;
    const elapsed = Math.max(0, time - activeClip.startTime);
    trackEntry.trackTime =
      activeClip.loop && animDur > 0
        ? elapsed % animDur
        : Math.min(elapsed, animDur);
  });

  spine.skeleton.setToSetupPose();
  spine.state.apply(spine.skeleton);

  const handSet = new Set(getHandIkConstraints(spine.skeleton));
  const filteredPose = Object.fromEntries(
    Object.entries(pose).filter(([name]) => {
      if (hasPrimary) return false;
      const ik = findIkConstraint(spine.skeleton, name);
      if (!ik) return true;
      return handSet.has(ik) ? !hasHands : !hasLegs;
    })
  );

  const activeIkNames = new Set(
    Object.entries(filteredPose)
      .filter(([, v]) => (v.mix ?? 1) > 0)
      .map(([k]) => k)
  );

  setHandIkMix(spine.skeleton, !hasHands && !hasPrimary, activeIkNames, 1);

  if (hasPrimary) {
    // Keep native foot/ankle IK constraints ('4', 'bone5') active at mix=1 so legs stay
    // pinned to feet (e.g. Beaten only shakes hands, not legs, and shoes stay attached).
    // Unlock all injected target* IK constraints (torso/shoulders/arms/kurta).
    getIkConstraints(spine.skeleton).forEach((c) => {
      if (c.data?.name === '4' || c.data?.name === 'bone5') {
        c.mix = 1;
      } else {
        c.mix = 0;
      }
    });
  } else {
    setLegIkMix(spine.skeleton, !hasLegs, activeIkNames, 1);
  }

  applyIkPoseToSkeleton(spine.skeleton, filteredPose);
  spine.skeleton.updateWorldTransform(Physics.none);

  // If a Legs FK preset unlocked '4' or 'bone5' (mix === 0), keep shoes glued to calf tips
  if (hasLegs && !hasPrimary) {
    let snapped = false;
    for (const c of getIkConstraints(spine.skeleton)) {
      if (c.mix !== 0 || !c.target) continue;
      if (c.data?.name !== '4' && c.data?.name !== 'bone5') continue;
      const lastBone = c.bones?.[c.bones.length - 1];
      if (!lastBone) continue;
      const len = lastBone.data.length ?? 0;
      const wx = lastBone.worldX + len * lastBone.a;
      const wy = lastBone.worldY + len * lastBone.c;
      const localPt = c.target.worldToParent({ x: wx, y: wy });
      c.target.x = localPt.x;
      c.target.y = localPt.y;
      snapped = true;
    }
    if (snapped) {
      spine.skeleton.updateWorldTransform(Physics.none);
    }
  }

  refreshSpineMesh(spine);
};

export const DEFAULT_CHARACTER = {
  id: 1039398,
  name: 'Doctor Kapoor',
  thumbnail_url:
    'https://ovh-assets.autodraft.kr/canvas-animations/characters/gamma/12_12_2026/Doctor Kapoor/thumbnail/Doctor Kapoor.webp',
  enableIKBones: ['target6', 'target7', 'target8', 'target9'],
  structure_ids: [530242],
  poses: [
    {
      structure_id: 530242,
      type: 'human',
      pose: 'front-side',
      json_file: '/assets/rig/Doctor_Kapoor_ik.json',
      atlas_file: '/assets/rig/Doctor_Kapoor_front-side.atlas',
      atlas_png: '/assets/rig/Doctor_Kapoor_front-side.webp',
      isPreMerged: true,
    },
  ],
};

export const getDefaultPoseForCharacter = (charEntry) => {
  const poses = charEntry?.poses ?? [];
  return (
    poses.find((p) => p.pose === 'front-side') ||
    poses.find((p) => p.pose === 'front') ||
    poses[0] ||
    null
  );
};

let cachedIkTemplate = null;

async function getHumanIkTemplate() {
  if (!cachedIkTemplate) {
    cachedIkTemplate = await fetch('/assets/rig/IK_Cartoon_Male_New_front-side_ik.json').then(
      (r) => r.json()
    );
  }
  return cachedIkTemplate;
}

function applySlotDeltas(skeleton, deltas) {
  if (!Array.isArray(deltas) || deltas.length === 0) return;
  for (const slot of skeleton.slots) {
    slot.transform = null;
  }
  for (const d of deltas) {
    const slot = skeleton.findSlot(d?.slotName);
    const t = d?.transform;
    if (!slot || !t) continue;
    const bone = slot.bone;
    const att = slot.getAttachment();
    const prev = slot.transform ?? { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 };
    let dx = t.x ?? 0;
    let dy = t.y ?? 0;
    if (att instanceof RegionAttachment) {
      const signOrig = Math.sign(bone.data.scaleX) || 1;
      const flipped = (Math.sign(bone.scaleX) || signOrig) !== signOrig;
      const ux = (t.x ?? 0) * (flipped ? -1 : 1);
      const uy = t.y ?? 0;
      dx = ux * bone.a + uy * bone.b;
      dy = ux * bone.c + uy * bone.d;
    }
    slot.transform = {
      x: prev.x + dx,
      y: prev.y + dy,
      scaleX: prev.scaleX * (t.scaleX ?? 1),
      scaleY: prev.scaleY * (t.scaleY ?? 1),
      rotation: prev.rotation + (t.rotation ?? 0),
    };
  }
}

function patchSpineSlotTransformRenderer(spine) {
  const baseTransformAttachments = spine.transformAttachments.bind(spine);
  spine.transformAttachments = function patchedTransformAttachments() {
    baseTransformAttachments();
    const drawOrder = this.skeleton.drawOrder;
    for (let i = 0; i < drawOrder.length; i++) {
      const slot = drawOrder[i];
      const tr = slot.transform;
      if (!tr) continue;
      const att = slot.getAttachment();
      if (!(att instanceof MeshAttachment) && !(att instanceof RegionAttachment)) {
        continue;
      }
      const cacheData = this._getCachedData(slot, att);
      const verts = cacheData?.vertices;
      if (!verts || verts.length === 0) continue;

      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (let j = 0; j < verts.length; j += 2) {
        const vx = verts[j];
        const vy = verts[j + 1];
        if (vx < minX) minX = vx;
        if (vx > maxX) maxX = vx;
        if (vy < minY) minY = vy;
        if (vy > maxY) maxY = vy;
      }

      const isMesh = att instanceof MeshAttachment;
      const pivotX = tr.pivotX ?? (isMesh ? 0 : (minX + maxX) / 2);
      const pivotY = tr.pivotY ?? (isMesh ? 0 : (minY + maxY) / 2);
      const angle = isMesh ? (tr.rotation ?? 0) : -(tr.rotation ?? 0);
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const sx = tr.scaleX ?? 1;
      const sy = tr.scaleY ?? 1;
      const tx = tr.x ?? 0;
      const ty = tr.y ?? 0;

      for (let j = 0; j < verts.length; j += 2) {
        const px = (verts[j] - pivotX) * sx;
        const py = (verts[j + 1] - pivotY) * sy;
        verts[j] = px * cos - py * sin + pivotX + tx;
        verts[j + 1] = px * sin + py * cos + pivotY + ty;
      }
    }
  };
}

export async function loadCharacterRig(characterEntry = DEFAULT_CHARACTER, poseOverride = null) {
  const activePose = poseOverride || getDefaultPoseForCharacter(characterEntry);
  const jsonUrl = toProxyUrl(
    activePose?.json_file || characterEntry.jsonUrl || '/assets/rig/Doctor_Kapoor_ik.json'
  );
  const atlasUrl = toProxyUrl(
    activePose?.atlas_file || characterEntry.atlasUrl || '/assets/rig/Doctor_Kapoor_front-side.atlas'
  );
  const texUrl = toProxyUrl(
    activePose?.atlas_png || characterEntry.texUrl || '/assets/rig/Doctor_Kapoor_front-side.webp'
  );

  const [texture, atlasText, rawRigJson] = await Promise.all([
    Assets.load(texUrl),
    fetch(atlasUrl).then((r) => r.text()),
    fetch(jsonUrl).then((r) => r.json()),
  ]);

  let rigJson = {
    ...rawRigJson,
    bones: (rawRigJson.bones || []).map((b) =>
      b.transform && !b.inherit ? { ...b, inherit: b.transform } : b
    ),
    animations: {},
  };

  const hasMinimalIk = (rigJson.ik?.length ?? 0) <= 2;
  const boneSet = new Set((rigJson.bones || []).map((b) => b.name));
  const existingIkNames = new Set((rigJson.ik || []).map((c) => c.name));
  const addedIkNames = new Set();

  if (!activePose?.isPreMerged && hasMinimalIk && boneSet.has('ARM_R') && boneSet.has('FOREARM_L')) {
    const ikTemplate = await getHumanIkTemplate();
    const templateBonesByName = new Map(
      (ikTemplate.bones || []).map((b) => [b.name, b])
    );

    const addedBones = [];
    const addedIk = [];

    for (const c of ikTemplate.ik || []) {
      if (existingIkNames.has(c.name)) continue;
      if (!c.bones?.every((bn) => boneSet.has(bn))) continue;
      const targetName = c.target;
      if (targetName && !boneSet.has(targetName)) {
        const tb = templateBonesByName.get(targetName);
        if (tb && (!tb.parent || boneSet.has(tb.parent))) {
          addedBones.push({ ...tb });
          boneSet.add(targetName);
        }
      }
      if (!targetName || boneSet.has(targetName)) {
        addedIk.push({ ...c });
        existingIkNames.add(c.name);
        addedIkNames.add(c.name);
      }
    }

    if (addedBones.length || addedIk.length) {
      rigJson = {
        ...rigJson,
        bones: [...rigJson.bones, ...addedBones],
        ik: [...(rigJson.ik || []), ...addedIk],
      };
    }
  }

  // Spine 4.2 IkConstraint.apply2 skips any IK bone with inherit !== Normal.
  // Convert 'noScale' on IK-controlled bones back to normal inheritance with unit local scale
  // (since their parent chain already carries the root 0.3 scale).
  const ikControlledBones = new Set((rigJson.ik || []).flatMap((c) => c.bones || []));
  if (ikControlledBones.size > 0) {
    rigJson = {
      ...rigJson,
      bones: (rigJson.bones || []).map((b) => {
        if (!ikControlledBones.has(b.name)) return b;
        if (b.inherit === 'noScale' || b.transform === 'noScale') {
          const next = { ...b, scaleX: 1, scaleY: 1 };
          delete next.inherit;
          delete next.transform;
          return next;
        }
        return b;
      }),
    };
  }

  const atlas = new TextureAtlas(atlasText);
  const spineTexture = SpineTexture.from(texture.source);
  for (const page of atlas.pages) {
    page.setTexture(spineTexture);
  }

  const attachmentLoader = new AtlasAttachmentLoader(atlas);
  const skeletonJson = new SkeletonJson(attachmentLoader);
  const skeletonData = skeletonJson.readSkeletonData(rigJson);
  const spine = new Spine(skeletonData);
  spine.autoUpdate = false;
  patchSpineSlotTransformRenderer(spine);

  const torsoSlot = spine.skeleton.slots.find((s) => s.data?.name === 'TORSO');
  if (torsoSlot) {
    const att = torsoSlot.getAttachment();
    if (att instanceof RegionAttachment || att instanceof MeshAttachment) {
      att.color.a = 0;
    }
  }
  const torso2Slot = spine.skeleton.slots.find((s) => s.data?.name === 'TORSO_2');
  if (torso2Slot) {
    torso2Slot.color.a = 1;
  }

  spine.skeleton.setToSetupPose();

  if (addedIkNames.size > 0) {
    const addedConstraints = getIkConstraints(spine.skeleton).filter((c) =>
      addedIkNames.has(c.data?.name)
    );
    addedConstraints.forEach((c) => {
      c.mix = 0;
    });
    spine.skeleton.updateWorldTransform(Physics.none);
    addedConstraints.forEach((c) => {
      if (!c.target) return;
      const lastBone = c.bones[c.bones.length - 1];
      if (!lastBone) return;
      const len = lastBone.data.length ?? 0;
      const wx = lastBone.worldX + len * lastBone.a;
      const wy = lastBone.worldY + len * lastBone.c;
      const localPt = c.target.worldToParent({ x: wx, y: wy });
      c.target.x = localPt.x;
      c.target.y = localPt.y;
      c.target.data.x = localPt.x;
      c.target.data.y = localPt.y;
      c.mix = 1;
    });
  }

  spine.skeleton.updateWorldTransform(Physics.none);
  applySlotDeltas(spine.skeleton, rigJson.deltas);
  refreshSpineMesh(spine);

  const initialValues = {};
  getIkConstraints(spine.skeleton).forEach((c) => {
    initialValues[c.data.name] = {
      x: c.target.x,
      y: c.target.y,
      angle: c.target.rotation,
    };
  });

  return { spine, skeletonJson, skeletonData, initialValues };
}

export async function loadDoctorKapoorRig() {
  return loadCharacterRig(DEFAULT_CHARACTER);
}

function normalizeSpine38TimelineCurves(keyframes, props, defaultVal = 0) {
  if (!Array.isArray(keyframes)) return;
  for (let i = 0; i < keyframes.length - 1; i++) {
    const kf = keyframes[i];
    const nextKf = keyframes[i + 1];
    if (typeof kf?.curve !== 'number') continue;
    const t1 = kf.time ?? 0;
    const t2 = nextKf?.time ?? t1;
    const c1 = kf.curve;
    const c2 = kf.c2 ?? 0;
    const c3 = kf.c3 ?? 1;
    const c4 = kf.c4 ?? 1;
    const cx1 = t1 + (t2 - t1) * c1;
    const cx2 = t1 + (t2 - t1) * c3;
    const curveArr = [];
    for (const prop of props) {
      const v1 = kf[prop] ?? defaultVal;
      const v2 = nextKf?.[prop] ?? defaultVal;
      curveArr.push(cx1, v1 + (v2 - v1) * c2, cx2, v1 + (v2 - v1) * c4);
    }
    kf.curve = curveArr;
    delete kf.c2;
    delete kf.c3;
    delete kf.c4;
  }
}

export function normalizeAnimationForSpine42(animMap) {
  if (!animMap || typeof animMap !== 'object') return animMap;
  const copy = structuredClone(animMap);
  if (copy.bones) {
    for (const boneData of Object.values(copy.bones)) {
      if (!boneData || typeof boneData !== 'object') continue;
      if (Array.isArray(boneData.rotate)) {
        for (const kf of boneData.rotate) {
          if (kf && kf.angle !== undefined && kf.value === undefined) {
            kf.value = kf.angle;
            delete kf.angle;
          }
        }
        normalizeSpine38TimelineCurves(boneData.rotate, ['value'], 0);
      }
      if (boneData.translate) normalizeSpine38TimelineCurves(boneData.translate, ['x', 'y'], 0);
      if (boneData.scale) normalizeSpine38TimelineCurves(boneData.scale, ['x', 'y'], 1);
      if (boneData.shear) normalizeSpine38TimelineCurves(boneData.shear, ['x', 'y'], 0);
    }
  }
  if (copy.slots) {
    for (const slotData of Object.values(copy.slots)) {
      if (!slotData || typeof slotData !== 'object') continue;
      if (Array.isArray(slotData.color) && !slotData.rgba) {
        slotData.rgba = slotData.color.map((kf) => {
          if (kf && kf.color !== undefined && kf.rgba === undefined) {
            const next = { ...kf, rgba: kf.color };
            delete next.color;
            return next;
          }
          return kf;
        });
        delete slotData.color;
      }
    }
  }
  return copy;
}

export async function loadPresetAnimation(spine, skeletonJson, animationName, animationUrl) {
  const existing = spine.skeleton.data.animations.find(
    (a) => a?.name === animationName
  );
  if (existing) return existing;

  const res = await fetch(toProxyUrl(animationUrl));
  if (!res.ok) {
    throw new Error(`Failed to load animation ${animationName} (${res.status})`);
  }
  const json = await res.json();
  const rawAnimMap = json[animationName] ?? Object.values(json)[0];
  if (!rawAnimMap) {
    throw new Error(`Animation data missing for ${animationName}`);
  }
  const animMap = normalizeAnimationForSpine42(rawAnimMap);
  const returned = skeletonJson.readAnimation(animMap, animationName, spine.skeleton.data);
  if (returned && !spine.skeleton.data.animations.includes(returned)) {
    spine.skeleton.data.animations.push(returned);
  }
  return spine.skeleton.data.animations.find((a) => a?.name === animationName) ?? returned;
}

export function generateId(len = 6) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}
