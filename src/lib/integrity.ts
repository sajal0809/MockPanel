import type { IntegrityFlag, IntegrityReport, ProctorEvent, ProctorEventType, ProctorSummary } from "./types";

// What counts as "usual" in a normal interview. Only behaviour above these levels is flagged,
// because people look away to think, adjust their screen, etc. Nothing here auto-fails anyone.
const USUAL = {
  gazeAwayRatio: 0.2, // up to 20% of the time looking away is normal
  noFaceSeconds: 20,
  tab_switch: 1,
  fullscreen_exit: 1,
  copy: 2,
  paste: 0,
  background_voice: 3,
  multiple_faces: 0,
  phone_detected: 0,
  screen_share_stopped: 0,
  looking_away_long: 3, // count of >8s look-away episodes
};

const TITLES: Record<ProctorEventType, string> = {
  looking_away: "Looking away from the screen",
  no_face: "Face not visible",
  multiple_faces: "More than one face in camera",
  phone_detected: "Phone-like object detected",
  tab_switch: "Switched tabs or windows",
  fullscreen_exit: "Left full screen",
  copy: "Copied text",
  paste: "Pasted text",
  background_voice: "Someone spoke while the interviewer was preparing a question",
  screen_share_stopped: "Screen sharing stopped",
};

const PENALTY: Partial<Record<ProctorEventType, [number, number]>> = {
  // [points per extra occurrence, max]
  tab_switch: [6, 24],
  fullscreen_exit: [5, 15],
  copy: [3, 9],
  paste: [6, 18],
  background_voice: [4, 16],
  multiple_faces: [10, 20],
  phone_detected: [10, 20],
  screen_share_stopped: [10, 20],
};

export function computeIntegrity(s: ProctorSummary | null | undefined): IntegrityReport {
  if (!s) {
    return { score: 100, eyeContactPct: 100, steadiness: "Steady", flags: [], note: "No proctoring data was recorded." };
  }
  const flags: IntegrityFlag[] = [];
  let score = 100;
  const byType = (t: ProctorEventType) => s.events.filter((e) => e.type === t);
  const occ = (evs: ProctorEvent[]) => evs.map((e) => ({ at: e.at, durationSec: e.durationSec, snapshot: e.snapshot }));

  const awayRatio = s.faceSamples > 0 ? s.gazeAwaySamples / s.faceSamples : 0;
  const eyeContactPct = Math.round((1 - awayRatio) * 100);
  const longAway = byType("looking_away").filter((e) => (e.durationSec ?? 0) >= 8);
  if (awayRatio > USUAL.gazeAwayRatio || longAway.length > USUAL.looking_away_long) {
    const excess = Math.max(0, awayRatio - USUAL.gazeAwayRatio);
    score -= Math.min(25, Math.round(excess * 100) + Math.max(0, longAway.length - USUAL.looking_away_long) * 2);
    flags.push({
      type: "gaze",
      title: TITLES.looking_away,
      detail: `Looked away ${Math.round(awayRatio * 100)}% of the time (usual is under ${USUAL.gazeAwayRatio * 100}%), with ${longAway.length} long episodes of 8+ seconds.`,
      occurrences: occ(byType("looking_away")),
    });
  }

  const noFaceSec = byType("no_face").reduce((a, e) => a + (e.durationSec ?? 0), 0);
  if (noFaceSec > USUAL.noFaceSeconds) {
    score -= Math.min(20, Math.round((noFaceSec - USUAL.noFaceSeconds) / 5));
    flags.push({
      type: "no_face",
      title: TITLES.no_face,
      detail: `Face was out of view for ${Math.round(noFaceSec)} seconds in total (usual is under ${USUAL.noFaceSeconds}s).`,
      occurrences: occ(byType("no_face")),
    });
  }

  for (const t of Object.keys(PENALTY) as ProctorEventType[]) {
    const evs = byType(t);
    const usual = USUAL[t as keyof typeof USUAL] as number;
    if (evs.length > usual) {
      const [per, max] = PENALTY[t]!;
      score -= Math.min(max, (evs.length - usual) * per);
      flags.push({
        type: t,
        title: TITLES[t],
        detail: `${evs.length} time${evs.length === 1 ? "" : "s"} (usual is ${usual === 0 ? "none" : `up to ${usual}`}).`,
        occurrences: occ(evs),
      });
    }
  }

  const tracked = s.faceSamples + s.noFaceSamples > 0;
  const steadiness = s.headMovement < 1.5 ? "Steady" : s.headMovement < 3.5 ? "Some movement" : "Restless";
  return {
    score: Math.max(0, Math.round(score)),
    steadiness,
    flags,
    eyeContactPct: tracked ? eyeContactPct : -1,
    note: s.camera === false && s.screen === false
      ? `Camera and screen share were off (both are optional), so only browser checks such as tab switches and copy/paste ran.${flags.length ? " The items below were higher than usual." : ""}`
      : s.camera === false
      ? `Camera was off (it's optional), so eye contact, posture and face checks weren't run.${flags.length ? " The items below were higher than usual." : ""}`
      : !tracked
      ? "Face tracking couldn't run on this device, so eye contact and posture weren't measured. Browser checks still ran."
      : flags.length
      ? "These items were higher than usual for an interview. They are for review only: looking away to think, or a noisy room, can trigger them."
      : "Nothing was higher than usual during this interview.",
  };
}
