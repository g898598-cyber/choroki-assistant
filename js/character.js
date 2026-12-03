/* ============================================================
   초록이 CHOROKI — character.js
   독자적으로 그린 초록이 캐릭터 SVG(둥근 사각 몸 + 새싹 잎 + 얼굴).
   외부 이미지 파일 없이 코드로만 그립니다.
   ============================================================ */
(function (global) {
  'use strict';
  var seq = 0;

  function svg(opts) {
    opts = opts || {};
    var id = 'cg' + (++seq);
    var halo = opts.halo !== false;
    var sparkle = opts.sparkle !== false;
    return '' +
    '<svg viewBox="0 0 120 120" class="choroki-svg" role="img" aria-label="초록이 캐릭터" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
        '<linearGradient id="' + id + 'body" x1="0.15" y1="0" x2="0.85" y2="1">' +
          '<stop offset="0" stop-color="#8FE8BC"/>' +
          '<stop offset="0.45" stop-color="#3FC98D"/>' +
          '<stop offset="1" stop-color="#0F7A52"/>' +
        '</linearGradient>' +
        '<linearGradient id="' + id + 'leaf" x1="0" y1="1" x2="1" y2="0">' +
          '<stop offset="0" stop-color="#0F7A52"/>' +
          '<stop offset="1" stop-color="#9BEDC6"/>' +
        '</linearGradient>' +
        '<radialGradient id="' + id + 'halo">' +
          '<stop offset="0" stop-color="#1CB87C" stop-opacity="0.20"/>' +
          '<stop offset="0.7" stop-color="#1CB87C" stop-opacity="0.06"/>' +
          '<stop offset="1" stop-color="#1CB87C" stop-opacity="0"/>' +
        '</radialGradient>' +
      '</defs>' +
      (halo ? '<circle cx="60" cy="62" r="57" fill="url(#' + id + 'halo)"/>' : '') +
      '<ellipse cx="60" cy="106" rx="25" ry="4.2" fill="#0F7A52" opacity="0.10"/>' +
      '<g class="leaf-grp">' +
        '<path d="M60 44 C59 35 57 29 54.5 23" stroke="#0F7A52" stroke-width="3.4" stroke-linecap="round" fill="none"/>' +
        '<path d="M54.5 25 C44 25.6 35.6 18.4 36.4 9.4 C46.6 8.6 55 15.4 54.5 25 Z" fill="url(#' + id + 'leaf)"/>' +
        '<path d="M55.5 21 C63.6 19.2 72.4 12.6 72.2 3.4 C61.8 2.2 54 9.6 55.5 21 Z" fill="url(#' + id + 'leaf)" opacity="0.92"/>' +
      '</g>' +
      '<g class="body-grp">' +
        '<rect x="22" y="40" width="76" height="63" rx="27" fill="url(#' + id + 'body)"/>' +
        '<rect x="22.6" y="40.6" width="74.8" height="61.8" rx="26.4" fill="none" stroke="#06301D" stroke-opacity="0.10"/>' +
        '<path d="M39 57 C43 48.5 51 44.5 60 44.2" stroke="#FFFFFF" stroke-opacity="0.42" stroke-width="4.2" stroke-linecap="round" fill="none"/>' +
        '<ellipse class="eye" cx="46.5" cy="69" rx="4.6" ry="5.2" fill="#073521"/>' +
        '<ellipse class="eye" cx="73.5" cy="69" rx="4.6" ry="5.2" fill="#073521"/>' +
        '<circle class="eye-dot" cx="48.2" cy="67.2" r="1.5" fill="#FFFFFF" opacity="0.95"/>' +
        '<circle class="eye-dot" cx="75.2" cy="67.2" r="1.5" fill="#FFFFFF" opacity="0.95"/>' +
        '<path d="M53 79.5 C56 83.4 64 83.4 67 79.5" stroke="#073521" stroke-width="2.6" stroke-linecap="round" fill="none"/>' +
        '<ellipse cx="36.5" cy="77.5" rx="5.2" ry="3.1" fill="#FF9E8A" opacity="0.42"/>' +
        '<ellipse cx="83.5" cy="77.5" rx="5.2" ry="3.1" fill="#FF9E8A" opacity="0.42"/>' +
      '</g>' +
      (sparkle ?
        '<path d="M101 30.5 l1.7 4.4 4.4 1.7 -4.4 1.7 -1.7 4.4 -1.7 -4.4 -4.4 -1.7 4.4 -1.7 z" fill="#2FBF86" opacity="0.55"/>' +
        '<path d="M17.5 52 l1.2 3 3 1.2 -3 1.2 -1.2 3 -1.2 -3 -3 -1.2 3 -1.2 z" fill="#2FBF86" opacity="0.38"/>'
        : '') +
    '</svg>';
  }

  function mount(el, opts) {
    if (!el) return;
    el.innerHTML = svg(opts);
  }

  global.ChorokiCharacter = { svg: svg, mount: mount };
})(window);
