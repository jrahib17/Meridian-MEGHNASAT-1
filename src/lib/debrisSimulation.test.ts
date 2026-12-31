import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONJUNCTION_DEBRIS_DISPLAY_NAME,
  DEBRIS_SIM_ITEMS,
  LEO_ORBITAL_SPEED_MAX_KMS,
  SAT_COLLAPSE_SEC,
  SIM_ATMOSPHERE_RADIUS,
  SIM_TOTAL_DURATION_SEC,
  computeDebrisSpeedTelemetry,
  dist3,
  evaluateDebrisSnapshot,
  getDebrisPositionAt,
  getSimSatelliteNextPos,
  getSimSatellitePos,
  len3,
} from './debrisSimulation';
import { BASE_ORBIT_RADIUS, BURN_ORBIT_RADIUS } from './orbital';

test('Debris simulation defines 7 debris pieces with 1 conjunction object and 6 flyby misses', () => {
  assert.equal(DEBRIS_SIM_ITEMS.length, 7);
  const hits = DEBRIS_SIM_ITEMS.filter((d) => d.hitsSatellite);
  const misses = DEBRIS_SIM_ITEMS.filter((d) => !d.hitsSatellite);
  assert.equal(hits.length, 1);
  assert.equal(misses.length, 6);
  assert.equal(hits[0].satHitSec, SAT_COLLAPSE_SEC);
});

test('Zero debris hit Earth — all 7 stay safely above the atmosphere boundary throughout', () => {
  for (const item of DEBRIS_SIM_ITEMS) {
    let minR = Infinity;
    for (let t = 0; t <= SIM_TOTAL_DURATION_SEC; t += 0.05) {
      const r = len3(getDebrisPositionAt(item, t));
      if (r < minR) minR = r;
    }
    assert.ok(
      minR > SIM_ATMOSPHERE_RADIUS,
      `${item.id} must stay above atmosphere (${SIM_ATMOSPHERE_RADIUS} R⊕), got minR=${minR.toFixed(3)}`
    );
  }
});

test('SL-16 DEB intersects unburned Meghna-Sat 1 in hit mode and clearly misses when orbit is raised (Move)', () => {
  assert.equal(CONJUNCTION_DEBRIS_DISPLAY_NAME, 'SL-16 DEB');
  for (const item of DEBRIS_SIM_ITEMS) {
    if (item.hitsSatellite && item.satHitSec !== null) {
      const satPos = getSimSatellitePos(item.satHitSec);
      const debPos = getDebrisPositionAt(item, item.satHitSec, 'hit');
      assert.ok(
        Math.abs(len3(satPos) - BASE_ORBIT_RADIUS) < 1e-6,
        'Satellite stays on Live Tracking orbit radius'
      );
      assert.ok(
        dist3(satPos, debPos) < 1e-5,
        `${item.id} must intersect unburned Meghna-Sat 1 precisely at satHitSec=${item.satHitSec}`
      );
      const movedSatPos = getSimSatellitePos(item.satHitSec, BURN_ORBIT_RADIUS);
      assert.ok(
        dist3(movedSatPos, debPos) > 0.1,
        'Avoidance burn raises orbit so SL-16 DEB clearly misses'
      );
    } else {
      let minDist = Infinity;
      for (let t = 0; t <= SAT_COLLAPSE_SEC; t += 0.05) {
        const d = dist3(getDebrisPositionAt(item, t), getSimSatellitePos(t));
        if (d < minDist) minDist = d;
      }
      assert.ok(
        minDist > 0.25,
        `${item.id} must visibly miss the satellite (minDist=${minDist.toFixed(3)})`
      );
    }
  }
});

test('evaluateDebrisSnapshot transitions cleanly into impacted_sat at SAT_COLLAPSE_SEC', () => {
  const hitter = DEBRIS_SIM_ITEMS.find((d) => d.hitsSatellite)!;
  const early = evaluateDebrisSnapshot(hitter, 0.2);
  assert.equal(early.phase, 'approaching');
  assert.equal(early.satHitActive, false);

  const postSat = evaluateDebrisSnapshot(hitter, SAT_COLLAPSE_SEC + 0.35);
  assert.equal(postSat.satHitActive, true);
  assert.equal(postSat.phase, 'impacted_sat');
  assert.ok(postSat.satHitAge >= 0.34);
});

test('computeDebrisSpeedTelemetry stays at or below realistic LEO speed (7.6 km/s) without invented post-impact speed', () => {
  for (const item of DEBRIS_SIM_ITEMS) {
    assert.ok(item.baseSpeedKms <= LEO_ORBITAL_SPEED_MAX_KMS);
    assert.equal('postImpactSpeedKms' in item, false);
    assert.equal('deltaVLossKms' in item, false);
    for (let t = 0; t <= SIM_TOTAL_DURATION_SEC; t += 1.2) {
      const tel = computeDebrisSpeedTelemetry(item, t);
      assert.ok(
        tel.currentSpeedKms <= LEO_ORBITAL_SPEED_MAX_KMS,
        `${item.id} speed ${tel.currentSpeedKms} exceeds ${LEO_ORBITAL_SPEED_MAX_KMS} km/s`
      );
      assert.equal(tel.currentSpeedKmh, Math.round(tel.currentSpeedKms * 3600));
      assert.equal('postImpactSpeedKms' in tel, false);
      assert.equal('deltaVLossKms' in tel, false);
      assert.equal('preImpactSpeedKms' in tel, false);
    }
  }
});

test('getSimSatellitePos and getSimSatelliteNextPos continue moving past SAT_COLLAPSE_SEC until SIM_TOTAL_DURATION_SEC', () => {
  const atCollapse = getSimSatellitePos(SAT_COLLAPSE_SEC);
  const afterCollapse = getSimSatellitePos(SAT_COLLAPSE_SEC + 2.0);
  const atEnd = getSimSatellitePos(SIM_TOTAL_DURATION_SEC);
  const beyondEnd = getSimSatellitePos(SIM_TOTAL_DURATION_SEC + 5.0);

  assert.ok(dist3(atCollapse, afterCollapse) > 0.05, 'Satellite must not freeze after 5.2 s');
  assert.ok(dist3(afterCollapse, atEnd) > 0.05, 'Satellite must continue moving until SIM_TOTAL_DURATION_SEC');
  assert.ok(dist3(atEnd, beyondEnd) < 1e-9, 'Satellite clamps at SIM_TOTAL_DURATION_SEC');

  const nextAtCollapse = getSimSatelliteNextPos(SAT_COLLAPSE_SEC);
  const nextAfterCollapse = getSimSatelliteNextPos(SAT_COLLAPSE_SEC + 2.0);
  const nextAtEnd = getSimSatelliteNextPos(SIM_TOTAL_DURATION_SEC);
  const nextBeyondEnd = getSimSatelliteNextPos(SIM_TOTAL_DURATION_SEC + 5.0);

  assert.ok(dist3(nextAtCollapse, nextAfterCollapse) > 0.05, 'Look-target must not freeze after 5.2 s');
  assert.ok(dist3(nextAfterCollapse, nextAtEnd) > 0.05, 'Look-target must continue moving until SIM_TOTAL_DURATION_SEC');
  assert.ok(dist3(nextAtEnd, nextBeyondEnd) < 1e-9, 'Look-target clamps at SIM_TOTAL_DURATION_SEC');
});

test('non-hit debris variants follow smooth paths beside the satellite with no touch, impact, or bounce', () => {
  const hitter = DEBRIS_SIM_ITEMS.find((d) => d.hitsSatellite)!;
  const minClearance = (variant: 'pass' | 'move-safe' | 'move-risk') => {
    let minDist = Infinity;
    let minR = Infinity;
    for (let t = 0; t <= SIM_TOTAL_DURATION_SEC; t += 0.05) {
      const p = getDebrisPositionAt(hitter, t, variant);
      const sat = getSimSatellitePos(t, variant === 'move-safe' ? BURN_ORBIT_RADIUS : BASE_ORBIT_RADIUS);
      minDist = Math.min(minDist, dist3(p, sat));
      minR = Math.min(minR, len3(p));
      const snap = evaluateDebrisSnapshot(hitter, t, variant);
      assert.equal(snap.satHitActive, false, `${variant} must never trigger satHitActive`);
    }
    assert.ok(minR > SIM_ATMOSPHERE_RADIUS, `${variant} must stay above atmosphere (${minR.toFixed(3)})`);
    return minDist;
  };

  const passMin = minClearance('pass');
  const riskMin = minClearance('move-risk');
  const safeMin = minClearance('move-safe');

  assert.ok(passMin > 0.1, `pass must visibly clear satellite, got ${passMin.toFixed(3)}`);
  assert.ok(riskMin > 0.08, `move-risk must not touch satellite, got ${riskMin.toFixed(3)}`);
  assert.ok(safeMin > riskMin + 0.15, `move-safe (${safeMin.toFixed(3)}) must clear far beyond move-risk (${riskMin.toFixed(3)})`);

  // Verify velocity continuity across SAT_COLLAPSE_SEC (no bounce/kink)
  const dt = 0.02;
  for (const variant of ['pass', 'move-safe', 'move-risk'] as const) {
    const pBefore = getDebrisPositionAt(hitter, SAT_COLLAPSE_SEC - dt, variant);
    const pAt = getDebrisPositionAt(hitter, SAT_COLLAPSE_SEC, variant);
    const pAfter = getDebrisPositionAt(hitter, SAT_COLLAPSE_SEC + dt, variant);
    const v1 = [pAt[0] - pBefore[0], pAt[1] - pBefore[1], pAt[2] - pBefore[2]];
    const v2 = [pAfter[0] - pAt[0], pAfter[1] - pAt[1], pAfter[2] - pAt[2]];
    const dot = v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2];
    const cosTheta = dot / (len3(v1 as [number, number, number]) * len3(v2 as [number, number, number]));
    assert.ok(cosTheta > 0.99, `${variant} must stay smooth across conjunction time (cosTheta=${cosTheta.toFixed(4)})`);
  }
});
