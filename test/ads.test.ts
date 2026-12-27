import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AD_UNIT, TESTING, watchAd } from '../src/ads.ts';

const listeners: Record<string, () => void> = {};
function phone(show: string[], over: Record<string, () => Promise<any>> = {}) {
  const calls: string[] = [];
  return { calls, addListener: (_: string, e: string, cb: () => void) => { listeners[e] = cb; },
    nativePromise: async (_: string, m: string) => {
      calls.push(m);
      if (over[m]) return over[m]();
      if (m === 'requestConsentInfo') return { status: 'NOT_REQUIRED', canRequestAds: true };
      if (m === 'showRewardVideoAd') { setTimeout(() => show.forEach(e => listeners['onRewardedVideoAd' + e]())); return new Promise(() => {}); }
    } };
}
const watch = async (p: ReturnType<typeof phone>, wanted = true) => {
  let tips = 0; const r = await watchAd(p, { muted: false, wanted: () => wanted, onReward: () => { tips++; }, timeout: 30 });
  return [r, tips];
};
test('ver el vídeo entero da una sola pista', async () => assert.deepEqual(await watch(phone(['Reward', 'Reward', 'Dismissed'])), ['reward', 1]));
test('cerrarlo antes no da pista', async () => assert.deepEqual(await watch(phone(['Dismissed'])), ['closed', 0]));
test('si falla al mostrarse no da pista', async () => assert.deepEqual(await watch(phone(['FailedToShow'])), ['none', 0]));
test('sin anuncio o sin respuesta no se queda colgado', async () => {
  assert.deepEqual(await watch(phone([], { prepareRewardVideoAd: () => Promise.reject(Error('no fill')) })), ['none', 0]);
  assert.deepEqual(await watch(phone([], { prepareRewardVideoAd: () => new Promise(() => {}) })), ['none', 0]);
});
test('si el consentimiento no contesta tampoco se queda colgado', async () => {
  const never = () => new Promise(() => {});
  assert.deepEqual(await watch(phone([], { requestConsentInfo: never, prepareRewardVideoAd: never })), ['none', 0]);
});
test('no aparece si ya salió del nivel', async () => {
  const p = phone(['Reward', 'Dismissed']); assert.deepEqual(await watch(p, false), ['closed', 0]); assert.ok(!p.calls.includes('showRewardVideoAd'));
});
test('pide el consentimiento cuando hace falta', async () => {
  const p = phone(['Reward', 'Dismissed'], { requestConsentInfo: async () => ({ status: 'REQUIRED', isConsentFormAvailable: true, canRequestAds: false }), showConsentForm: async () => ({ canRequestAds: true, privacyOptionsRequirementStatus: 'REQUIRED' }) });
  let options = 0; assert.equal(await watchAd(p, { muted: false, wanted: () => true, onReward() {}, onPrivacy: () => { options++; } }), 'reward'); assert.equal(options, 1); assert.ok(p.calls.indexOf('showConsentForm') < p.calls.indexOf('prepareRewardVideoAd'));
});
test('no se mezclan identificadores de prueba y reales', () => {
  const xml = readFileSync(new URL('../android/app/src/main/res/values/strings.xml', import.meta.url), 'utf8'), google = 'ca-app-pub-3940256099942544';
  assert.equal(AD_UNIT.startsWith(google + '/'), TESTING); assert.equal(xml.includes(google + '~'), TESTING);
});
