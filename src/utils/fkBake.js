import { Physics } from '@esotericsoftware/spine-pixi-v8';
import { applyTimelineAtTime, interpolateIkPose } from './spineIkHelpers';

const DIRECT_IK_NAMES = new Set(['4', 'bone5']);

/**
 * Sample the current IK keyframes + controlClips at 30fps and bake solved IK chains
 * into pure Spine FK bone timelines + slot attachments, matching Autodraft's FKBake.
 */
export function bakeCustomAnimationToSpine({
  title,
  spine,
  animationsStack,
  controlClips = [],
  recordClips = [],
  pointerPosition = 0,
}) {
  const skeleton = spine?.skeleton;
  if (!spine || !skeleton) {
    throw new Error('IK character is not ready');
  }

  skeleton.setToSetupPose();
  skeleton.updateWorldTransform(Physics.none);

  const setupAttachments = new Map();
  skeleton.slots.forEach((slot) => {
    setupAttachments.set(slot.data.name, slot.attachment?.name ?? null);
  });

  const directIkConstraints = skeleton.ikConstraints.filter((c) => {
    const names = [
      c.data?.name,
      c.target?.data?.name,
      ...(c.bones ?? []).map((b) => b.data?.name),
    ]
      .map((n) => String(n ?? '').toLowerCase())
      .filter(Boolean);
    return names.some((n) => DIRECT_IK_NAMES.has(n));
  });

  const ignoredTargets = new Set();
  const directIkChainBones = new Set();
  const bakedIkChainBones = new Set();

  skeleton.ikConstraints.forEach((c) => {
    const tName = c.target?.data?.name;
    if (tName) ignoredTargets.add(tName);
    if (!directIkConstraints.includes(c)) {
      (c.bones ?? []).forEach((b) => {
        if (b.data?.name) bakedIkChainBones.add(b.data.name);
      });
    }
  });

  directIkConstraints.forEach((c) => {
    (c.bones ?? []).forEach((b) => {
      if (b.data?.name) directIkChainBones.add(b.data.name);
    });
  });

  const keyTimes = Object.keys(animationsStack || {}).map(Number).filter(Number.isFinite);
  const clipEnds = [...controlClips, ...recordClips].map((c) => c.startTime + c.duration);
  if (keyTimes.length === 0 && controlClips.length === 0 && recordClips.length === 0) {
    throw new Error('Add an IK keyframe, action, or recording before saving');
  }

  const endTime = Math.max(0, ...keyTimes, ...clipEnds);
  const sampleRate = 30;
  const timestampSet = new Set([0, endTime, ...keyTimes]);
  controlClips.forEach((c) => {
    timestampSet.add(c.startTime);
    timestampSet.add(c.startTime + c.duration);
  });
  recordClips.forEach((c) => {
    timestampSet.add(c.startTime);
    timestampSet.add(c.startTime + c.duration);
  });
  for (let t = 0; t <= endTime; t += 1 / sampleRate) {
    timestampSet.add(Number(t.toFixed(4)));
  }

  const timestamps = [...timestampSet]
    .filter((t) => t >= 0 && t <= endTime)
    .sort((a, b) => a - b);

  const frames = timestamps.map((t) => {
    skeleton.setToSetupPose();
    const ikPose = interpolateIkPose(animationsStack || {}, t);
    applyTimelineAtTime(spine, controlClips, t, ikPose);

    const bones = {};
    skeleton.bones.forEach((b) => {
      const useApplied =
        bakedIkChainBones.has(b.data.name) && typeof b.updateAppliedTransform === 'function';
      if (useApplied) b.updateAppliedTransform();
      bones[b.data.name] = {
        x: useApplied ? b.ax : b.x,
        y: useApplied ? b.ay : b.y,
        rotation: useApplied ? b.arotation : b.rotation,
      };
    });

    const slots = {};
    skeleton.slots.forEach((s) => {
      slots[s.data.name] = s.attachment?.name ?? null;
    });

    return { time: t, bones, slots };
  });

  const EPS = 0.001;
  const changedBones = new Set();
  frames.forEach(({ bones }) => {
    Object.entries(bones).forEach(([name, vals]) => {
      if (ignoredTargets.has(name) || directIkChainBones.has(name)) return;
      const bone = skeleton.findBone(name);
      if (!bone) return;
      if (
        Math.abs(vals.x - bone.data.x) > EPS ||
        Math.abs(vals.y - bone.data.y) > EPS ||
        Math.abs(vals.rotation - bone.data.rotation) > EPS
      ) {
        changedBones.add(name);
      }
    });
  });

  const animObj = {
    bones: {},
    slots: {},
    _controlTracks: controlClips,
    _recordTracks: recordClips,
    _ikData: { keyframes: animationsStack },
  };

  changedBones.forEach((boneName) => {
    const bone = skeleton.findBone(boneName);
    if (!bone) return;
    const rotate = [];
    const translate = [];
    frames.forEach(({ time, bones }, idx) => {
      const val = bones[boneName];
      rotate.push(
        idx === 0
          ? { value: val.rotation - bone.data.rotation }
          : { time, value: val.rotation - bone.data.rotation }
      );
      translate.push({
        time,
        x: val.x - bone.data.x,
        y: val.y - bone.data.y,
      });
    });
    animObj.bones[boneName] = { rotate, translate };
  });

  directIkConstraints.forEach((c) => {
    const cName = c.data?.name;
    const target = c.target;
    const targetName = target?.data?.name;
    if (!cName || !target || !targetName) return;

    const samples = timestamps.map((t, idx) => {
      const hasLegs = controlClips.some(
        (clip) => clip.kind === 'legs' && t >= clip.startTime && t < clip.startTime + clip.duration
      );
      if (hasLegs && frames[idx]?.bones?.[targetName]) {
        return frames[idx].bones[targetName];
      }
      const ikPose = interpolateIkPose(animationsStack || {}, t);
      return ikPose[cName] ?? ikPose[targetName] ?? null;
    });

    if (!samples.some(Boolean)) return;

    const rotate = [];
    const translate = [];
    samples.forEach((s, idx) => {
      const t = timestamps[idx];
      const x = s?.x ?? target.data.x;
      const y = s?.y ?? target.data.y;
      const rot = s?.rotation ?? target.data.rotation;
      rotate.push(
        idx === 0
          ? { value: rot - target.data.rotation }
          : { time: t, value: rot - target.data.rotation }
      );
      translate.push({
        time: t,
        x: x - target.data.x,
        y: y - target.data.y,
      });
    });
    animObj.bones[targetName] = { rotate, translate };
  });

  skeleton.slots.forEach((s) => {
    const slotName = s.data.name;
    const vals = frames.map((f) => f.slots[slotName]);
    if (vals.every((v) => v === vals[0]) && vals[0] === (setupAttachments.get(slotName) ?? null)) {
      return;
    }
    const attachment = [];
    vals.forEach((v, idx) => {
      if (idx === 0 || v !== vals[idx - 1]) {
        attachment.push({ time: frames[idx].time, name: v });
      }
    });
    animObj.slots[slotName] = { attachment };
  });

  // Restore character at current pointerPosition
  const curPose = interpolateIkPose(animationsStack || {}, pointerPosition ?? 0);
  applyTimelineAtTime(spine, controlClips, pointerPosition ?? 0, curPose);

  const safeTitle = (title || 'Custom Animation').trim() || 'Custom Animation';
  return {
    name: safeTitle,
    duration: endTime || 2,
    animationData: animObj,
  };
}
