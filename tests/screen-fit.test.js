import test from 'node:test';
import assert from 'node:assert/strict';
import { zoomFactor } from '../js/ui/screen-fit.js';

const phone = { screenWidth: 360, screenHeight: 780, isLandscape: false };

test('a phone in desktop mode is enlarged', () => {
  assert.equal(zoomFactor({ ...phone, pageWidth: 980 }).toFixed(2), '2.72');
});

test('normal phones, also sideways, and tablets are left alone', () => {
  assert.equal(zoomFactor({ ...phone, pageWidth: 360 }), 1);
  assert.equal(zoomFactor({ pageWidth: 780, screenWidth: 780, screenHeight: 360, isLandscape: true }), 1);
  assert.equal(zoomFactor({ pageWidth: 844, screenWidth: 390, screenHeight: 844, isLandscape: true }), 1); // iPhone
  assert.equal(zoomFactor({ pageWidth: 1180, screenWidth: 820, screenHeight: 1180, isLandscape: true }), 1);
});
