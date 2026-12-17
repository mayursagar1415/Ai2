import { Assets } from 'pixi.js';
import {
  AtlasAttachmentLoader,
  Physics,
  SkeletonJson,
  Spine,
  SpineTexture,
  TextureAtlas,
} from '@esotericsoftware/spine-pixi-v8';

export const HEADER_HEIGHT = 56;
export const TIMELINE_HEIGHT = 200;
export const DURATION_BAR_HEIGHT = 24;
export const IK_POSE_ROW_HEIGHT = 38;
export const CLIP_ROW_HEIGHT = 42;
export const TRACK_LABEL_WIDTH = 64;
export const DEFAULT_PIXELS_PER_SECOND = 276;
export const MIN_PIXELS_PER_SECOND = 48;
export const MAX_PIXELS_PER_SECOND = 640;

export const SECONDARY_AN_TRACK_INDEX = 1;
export const QUATERNARY_AN_TRACK_INDEX0 = 3;
export const QUATERNARY_AN_TRACK_INDEX1 = 4;

export const IGNORED_IK_CONSTRAINTS = new Set(
  Array.from({ length: 13 }, (_, i) => `target${i + 10}`)
);

export const TRACK_DEFINITIONS = [
  { kind: 'expression', label: 'Expression', color: '#8B5CF6' },
  { kind: 'hands', label: 'Hands', color: '#0EA5E9' },
  { kind: 'legs', label: 'Legs', color: '#22C55E' },
];

export const getTrackIndexForKind = (kind) => {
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

export const setHandIkMix = (skeleton, enabled, activeNames, mixOverride) => {
  const handConstraints = getHandIkConstraints(skeleton);
  const shouldEnable = (c) =>
    enabled &&
    (!activeNames ||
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
      (a) => a.name === activeClip.animationName
    );
    if (!anim) {
      if (currentTrack) spine.state.clearTrack(trackIdx);
      return;
    }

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

  setHandIkMix(spine.skeleton, !hasHands, activeIkNames, 1);
  applyIkPoseToSkeleton(spine.skeleton, filteredPose);
  refreshSpineMesh(spine);
};

export async function loadDoctorKapoorRig() {
  const [texture, atlasText, rigJson] = await Promise.all([
    Assets.load('/assets/rig/Doctor_Kapoor_front-side.webp'),
    fetch('/assets/rig/Doctor_Kapoor_front-side.atlas').then((r) => r.text()),
    fetch('/assets/rig/Doctor_Kapoor_ik.json').then((r) => r.json()),
  ]);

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

  spine.skeleton.setToSetupPose();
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

export async function loadPresetAnimation(spine, skeletonJson, animationName, animationUrl) {
  const existing = spine.skeleton.data.animations.find(
    (a) => a.name === animationName
  );
  if (existing) return existing;

  const res = await fetch(animationUrl);
  if (!res.ok) {
    throw new Error(`Failed to load animation ${animationName} (${res.status})`);
  }
  const json = await res.json();
  const animMap = json[animationName] ?? Object.values(json)[0];
  if (!animMap) {
    throw new Error(`Animation data missing for ${animationName}`);
  }
  const anim = skeletonJson.readAnimation(animMap, animationName, spine.skeleton.data);
  spine.skeleton.data.animations.push(anim);
  return anim;
}

export function generateId(len = 6) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}
