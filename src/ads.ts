// Vídeo con recompensa de AdMob (solo en la app). Nada de Google se inicia hasta que se pide el primer vídeo.
// Para cobrar: poner aquí el bloque propio, TESTING a false y el ID de la app en android/app/src/main/res/values/strings.xml.
export const AD_UNIT = 'ca-app-pub-3940256099942544/5224354917'; // bloque de prueba público de Google
export const TESTING = true;

type AdBridge = { nativePromise(plugin: string, method: string, o?: object): Promise<any>; addListener(plugin: string, event: string, cb: (e: any) => void): void };
let adReady = false, adEarned = false, adReward = () => {}, adEnd = (_shown: boolean) => {};

// Permite cambiar el consentimiento después; hay que refrescarlo antes de abrir el formulario.
export async function adPrivacy(app: AdBridge) {
  await app.nativePromise('AdMob', 'requestConsentInfo', {}); await app.nativePromise('AdMob', 'showPrivacyOptionsForm', {});
}

// 'reward': vio el vídeo; 'closed': lo cerró antes; 'none': no había anuncio o conexión.
export async function watchAd(app: AdBridge, o: { muted: boolean; wanted: () => boolean; onReward: () => void; onPrivacy?: () => void; timeout?: number }): Promise<'reward' | 'closed' | 'none'> {
  const call = (method: string, x: object = {}) => app.nativePromise('AdMob', method, x);
  const soon = async (p: Promise<any>) => { // sin red, el SDK puede tardar muchísimo en contestar
    let timer: ReturnType<typeof setTimeout> | undefined;
    try { return await Promise.race([p, new Promise((_, no) => { timer = setTimeout(() => no(Error('sin respuesta')), o.timeout ?? 12000); })]); } finally { clearTimeout(timer); }
  };
  if (navigator.onLine === false) return 'none';
  try {
    let allowed = TESTING;
    try {
      let c = await soon(call('requestConsentInfo'));
      if (c.status === 'REQUIRED' && c.isConsentFormAvailable) c = await call('showConsentForm');
      if (c.privacyOptionsRequirementStatus === 'REQUIRED') o.onPrivacy?.();
      allowed ||= c.canRequestAds;
    } catch { /* sin respuesta sobre el consentimiento solo se siguen usando anuncios de prueba */ }
    if (!allowed) return 'none';
    if (!adReady) {
      await soon(call('initialize', { maxAdContentRating: 'General' }));
      app.addListener('AdMob', 'onRewardedVideoAdReward', () => { if (!adEarned) { adEarned = true; adReward(); } });
      app.addListener('AdMob', 'onRewardedVideoAdDismissed', () => adEnd(true));
      app.addListener('AdMob', 'onRewardedVideoAdFailedToShow', () => adEnd(false));
      adReady = true;
    }
    await call('setApplicationMuted', { muted: o.muted });
    await soon(call('prepareRewardVideoAd', { adId: AD_UNIT, isTesting: TESTING }));
    if (!o.wanted()) return 'closed'; // salió del nivel mientras cargaba
    adEarned = false; adReward = o.onReward;
    const ended = new Promise<boolean>(r => { adEnd = r; });
    call('showRewardVideoAd', { adId: AD_UNIT }).catch(() => adEnd(false));
    const shown = await ended;
    return adEarned ? 'reward' : shown ? 'closed' : 'none';
  } catch { return 'none'; }
}
