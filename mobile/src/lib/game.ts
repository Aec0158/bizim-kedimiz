export const DEFAULT_GAME_URL = 'https://bizim-kedimiz.onrender.com/';

export function gameUrl(value = DEFAULT_GAME_URL, development = false) {
  const url = new URL(value);
  if (url.protocol !== 'https:' && !(development && url.protocol === 'http:')) {
    throw new Error('Oyun adresi HTTPS olmalı. Yerel geliştirmede HTTP kullanılabilir.');
  }
  if (url.username || url.password) throw new Error('Oyun adresinde kullanıcı bilgisi olamaz.');
  return url.href;
}

export function navigationTarget(target: string, source: string) {
  if (target === 'about:blank') return 'internal';
  try {
    const url = new URL(target);
    if (url.origin === new URL(source).origin && ['https:', 'http:', 'blob:'].includes(url.protocol)) return 'internal';
    if (['https:', 'mailto:', 'tel:'].includes(url.protocol)) return 'external';
  } catch { /* Invalid and unknown schemes stay blocked. */ }
  return 'blocked';
}

// Only adapts the top-level UI. The widget bridge separately accepts an allowlisted display summary; no credentials or messages.
export const EXPO_WEB_SCRIPT = `
(function () {
  if (window.top !== window) return true;
  function adapt() {
    document.documentElement.dataset.nativeInsets = 'true';
    if (document.getElementById('bizim-expo-style')) return;
    var style = document.createElement('style');
    style.id = 'bizim-expo-style';
    style.textContent = '.auth-page .google-button{display:none!important}.auth-page .auth-divider span{display:none}.auth-page .auth-divider::after{content:"Expo Go’da e-posta ve şifrenle giriş yap.";font-size:12px;line-height:1.5}.auth-page .welcome-foot{display:none}';
    document.documentElement.appendChild(style);
  }
  adapt();
  document.addEventListener('DOMContentLoaded', adapt, {once:true});
})(); true;
`;
