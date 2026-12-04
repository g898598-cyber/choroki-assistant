/* ============================================================
   초록이에이전트 CHOROKI AGENT — shorts.js
   9:16 세로 쇼츠를 브라우저 안에서 실제로 인코딩합니다.
     Canvas 프레임 → captureStream → MediaRecorder(mp4 우선, webm 대체)
   가짜 진행률은 쓰지 않습니다. 실제 프레임 수·파일 크기·재생 길이를 표시합니다.
   ============================================================ */
(function (global) {
  'use strict';

  var S = global.ChorokiStore;
  var G = global.ChorokiGoogle;

  var SAMPLE_COLORS = [
    ['#0F7A52', '#8BE0B8', '아침을 바꾸는\n5분의 습관'],
    ['#0B3B2C', '#F2C14E', '오늘의 말씀\n한 줄'],
    ['#123E5C', '#9BD6F5', '기록하면\n남는 것들'],
    ['#4A2B57', '#E8B4F8', '작게 시작해도\n괜찮아요'],
    ['#5A3A12', '#F5D08A', '가족과 함께\n만드는 하루']
  ];

  var studio = {
    slides: [],
    audio: null,        // {name, buffer}
    audioFile: null,
    recording: false,
    cancelled: false,
    last: null,         // {blob, url, meta}
    previewing: false,
    previewRAF: 0,
    raf: 0,
    lastInfo: null
  };

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function uid(p) { return (p || 'sl') + '_' + Math.random().toString(36).slice(2, 8); }
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function fmtBytes(n) {
    if (!n) return '0 B';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1024 / 1024).toFixed(2) + ' MB';
  }
  function fmtSec(s) {
    if (!isFinite(s)) return '-';
    var m = Math.floor(s / 60), r = s - m * 60;
    return (m ? m + '분 ' : '') + r.toFixed(1) + '초';
  }

  /* ---------------- 설정 ---------------- */
  function config() {
    var c = S.state.settings.shorts || {};
    return {
      perSlide: clamp(Number(c.perSlide) || 2.8, 1.2, 8),
      quality: c.quality === '720' ? '720' : '1080',
      format: ['mp4', 'webm'].indexOf(c.format) !== -1 ? c.format : 'auto',
      motion: c.motion === 'static' ? 'static' : 'zoom',
      volume: clamp(Number(c.volume) === 0 || c.volume ? Number(c.volume) : 0.8, 0, 1),
      hook: typeof c.hook === 'string' ? c.hook : '',
      subtitle: typeof c.subtitle === 'string' ? c.subtitle : '',
      brand: c.brand !== false
    };
  }
  function saveConfig(patch) {
    var next = Object.assign(config(), patch);
    S.setSetting('shorts', next);
  }
  function dims() {
    return config().quality === '720' ? { w: 720, h: 1280 } : { w: 1080, h: 1920 };
  }
  function totalDuration() {
    return studio.slides.length * config().perSlide;
  }

  /* ---------------- 이미지 ---------------- */
  function loadImage(url, name) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve({ id: uid(), url: url, img: img, name: name || '이미지', caption: '' }); };
      img.onerror = function () { reject(new Error('이미지를 읽지 못했습니다: ' + (name || ''))); };
      img.src = url;
    });
  }

  function addFiles(files) {
    var list = Array.prototype.slice.call(files || []).filter(function (f) { return /^image\//.test(f.type); });
    if (!list.length) { toast('이미지 파일(jpg·png·webp)을 선택해 주세요.', 'err'); return; }
    Promise.all(list.map(function (f) {
      return new Promise(function (resolve) {
        var reader = new FileReader();
        reader.onload = function () { resolve({ url: String(reader.result), name: f.name }); };
        reader.onerror = function () { resolve(null); };
        reader.readAsDataURL(f);
      });
    })).then(function (items) {
      items.filter(Boolean).forEach(function (it) {
        loadImage(it.url, it.name).then(function (slide) {
          studio.slides.push(slide);
          renderSlides();
          drawIdle();
        }).catch(function (e) { toast(e.message, 'err'); });
      });
      toast(items.length + '장을 추가했습니다.', 'ok');
    });
  }

  function makeSampleImages() {
    var w = 720, h = 1280;
    var made = [];
    SAMPLE_COLORS.slice(0, 3).forEach(function (pair, i) {
      var c = document.createElement('canvas');
      c.width = w; c.height = h;
      var x = c.getContext('2d');
      var g = x.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, pair[0]); g.addColorStop(1, pair[1]);
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      // 부드러운 원형 장식
      for (var k = 0; k < 5; k++) {
        x.beginPath();
        x.fillStyle = 'rgba(255,255,255,' + (0.05 + k * 0.02) + ')';
        x.arc(w * (0.2 + 0.16 * k), h * (0.18 + 0.09 * k), w * (0.22 + 0.03 * k), 0, Math.PI * 2);
        x.fill();
      }
      x.fillStyle = 'rgba(255,255,255,.92)';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = '700 34px "Noto Sans KR", "Malgun Gothic", sans-serif';
      x.fillText('샘플 이미지 ' + (i + 1), w / 2, h * 0.42);
      x.font = '800 52px "Noto Sans KR", "Malgun Gothic", sans-serif';
      pair[2].split('\n').forEach(function (line, li) {
        x.fillText(line, w / 2, h * 0.5 + li * 68);
      });
      x.font = '600 26px "Noto Sans KR", "Malgun Gothic", sans-serif';
      x.fillStyle = 'rgba(255,255,255,.62)';
      x.fillText('초록이에이전트 · 쇼츠 스튜디오', w / 2, h * 0.78);
      made.push(c.toDataURL('image/jpeg', 0.9));
    });
    return Promise.all(made.map(function (url, i) { return loadImage(url, '샘플 ' + (i + 1)); }))
      .then(function (slides) {
        studio.slides = studio.slides.concat(slides);
        renderSlides();
        drawIdle();
        toast(slides.length + '장의 샘플 이미지를 넣었습니다.', 'ok');
      });
  }

  function moveSlide(i, dir) {
    var j = i + dir;
    if (j < 0 || j >= studio.slides.length) return;
    var a = studio.slides;
    var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    renderSlides();
    drawIdle();
  }
  function removeSlide(i) {
    studio.slides.splice(i, 1);
    renderSlides();
    drawIdle();
  }

  function renderSlides() {
    var box = $('#slideList');
    if (!box) return;
    $('#slideCount').textContent = studio.slides.length;
    $('#studioTotal').textContent = fmtSec(totalDuration()) + ' · ' + dims().w + '×' + dims().h;
    if (!studio.slides.length) {
      box.innerHTML = '<div class="empty"><b>아직 이미지가 없습니다</b>이미지를 올리거나 “샘플 이미지 3장”을 눌러 바로 렌더링해 보세요.</div>';
      return;
    }
    box.innerHTML = studio.slides.map(function (s, i) {
      return '<div class="slide-item">' +
        '<span class="slide-no">' + (i + 1) + '</span>' +
        '<img class="slide-thumb" src="' + s.url + '" alt="' + esc(s.name) + '">' +
        '<div class="slide-main">' +
          '<div class="slide-name">' + esc(s.name) + '</div>' +
          '<input class="slide-caption" data-i="' + i + '" type="text" placeholder="이 장면 자막 (비우면 기본 자막)" value="' + esc(s.caption) + '" aria-label="' + (i + 1) + '번 자막">' +
        '</div>' +
        '<div class="slide-tools">' +
          '<button class="mini-icon" data-act="slide-up" data-i="' + i + '" title="위로" aria-label="위로">↑</button>' +
          '<button class="mini-icon" data-act="slide-down" data-i="' + i + '" title="아래로" aria-label="아래로">↓</button>' +
          '<button class="mini-icon danger" data-act="slide-del" data-i="' + i + '" title="삭제" aria-label="삭제">✕</button>' +
        '</div>' +
      '</div>';
    }).join('');
    $$('.slide-caption', box).forEach(function (inp) {
      inp.addEventListener('input', function () {
        var i = Number(inp.dataset.i);
        if (studio.slides[i]) studio.slides[i].caption = inp.value;
        drawIdle();
      });
    });
  }

  /* ---------------- 오디오 ---------------- */
  function setAudio(file) {
    if (!file) return;
    if (!/^audio\//.test(file.type) && !/\.(mp3|wav|m4a|aac|ogg)$/i.test(file.name)) {
      toast('오디오 파일(mp3·wav·m4a)을 선택해 주세요.', 'err');
      return;
    }
    var reader = new FileReader();
    reader.onload = function () {
      studio.audioFile = file;
      $('#audioName').textContent = file.name + ' · ' + fmtBytes(file.size);
      $('#audioClear').hidden = false;
      $('#audioStatus').textContent = '렌더링할 때 이 소리가 영상에 실제로 담깁니다.';
      toast('배경음을 넣었습니다.', 'ok');
    };
    reader.readAsArrayBuffer(file);
    reader.onerror = function () { toast('오디오 파일을 읽지 못했습니다.', 'err'); };
  }

  function decodeAudio() {
    if (!studio.audioFile) return Promise.resolve(null);
    var Ctx = global.AudioContext || global.webkitAudioContext;
    if (!Ctx) return Promise.resolve(null);
    return studio.audioFile.arrayBuffer().then(function (buf) {
      var ctx = new Ctx();
      return ctx.decodeAudioData(buf).then(function (decoded) {
        return { buffer: decoded, ctx: ctx };
      }, function () {
        toast('이 오디오 형식은 브라우저가 해독하지 못했습니다. mp3·wav로 바꿔 주세요.', 'err');
        return null;
      });
    });
  }

  /* ---------------- 그리기 ---------------- */
  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function wrapLines(ctx, text, maxWidth, maxLines) {
    var out = [];
    String(text || '').split('\n').forEach(function (para) {
      var words = para.split(/\s+/).filter(Boolean);
      var line = '';
      if (!words.length) { out.push(''); return; }
      words.forEach(function (w) {
        var probe = line ? line + ' ' + w : w;
        if (ctx.measureText(probe).width > maxWidth && line) {
          out.push(line); line = w;
        } else {
          line = probe;
        }
      });
      if (line) out.push(line);
    });
    if (out.length > maxLines) {
      out = out.slice(0, maxLines);
      var last = out[maxLines - 1];
      while (last.length > 1 && ctx.measureText(last + '…').width > maxWidth) last = last.slice(0, -1);
      out[maxLines - 1] = last + '…';
    }
    return out;
  }

  function fontStack() {
    return '"Pretendard","Pretendard Variable","Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  }

  function drawCover(ctx, img, W, H, scale, cx, cy) {
    var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    var s = Math.max(W / iw, H / ih) * (scale || 1);
    var dw = iw * s, dh = ih * s;
    var x = (W - dw) / 2 + (cx || 0);
    var y = (H - dh) / 2 + (cy || 0);
    ctx.drawImage(img, x, y, dw, dh);
  }

  function drawTextPanel(ctx, lines, W, H, opts) {
    ctx.save();
    ctx.font = opts.font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var maxW = 0;
    lines.forEach(function (l) { maxW = Math.max(maxW, ctx.measureText(l).width); });
    var padX = W * 0.045, padY = H * 0.014;
    var lh = opts.lineHeight;
    var boxW = Math.min(W * 0.9, maxW + padX * 2);
    var boxH = lines.length * lh + padY * 2;
    var boxX = (W - boxW) / 2;
    var boxY = opts.y - (opts.align === 'top' ? 0 : boxH / 2) + (opts.offset || 0);
    if (opts.align === 'bottom') boxY = opts.y - boxH;
    ctx.fillStyle = opts.bg || 'rgba(6,20,14,.46)';
    roundRect(ctx, boxX, boxY, boxW, boxH, W * 0.02);
    ctx.fill();
    if (opts.accent) {
      ctx.fillStyle = opts.accent;
      roundRect(ctx, boxX + boxW / 2 - W * 0.035, boxY - H * 0.012, W * 0.07, H * 0.005, W * 0.003);
      ctx.fill();
    }
    ctx.fillStyle = opts.color || '#FFFFFF';
    ctx.shadowColor = 'rgba(0,0,0,.35)';
    ctx.shadowBlur = W * 0.012;
    lines.forEach(function (l, i) {
      ctx.fillText(l, W / 2, boxY + padY + lh * (i + 0.5));
    });
    ctx.restore();
  }

  /**
   * 한 프레임을 그립니다. W·H를 바꾸면 같은 비율로 미리보기·Full HD 모두 대응합니다.
   * t: 현재 시각(초), dur: 전체 길이(초)
   */
  function drawFrame(ctx, W, H, t, dur) {
    var cfg = config();
    var slides = studio.slides;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#07130F';
    ctx.fillRect(0, 0, W, H);
    if (!slides.length || !dur) {
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      ctx.font = '600 ' + Math.round(W * 0.036) + 'px ' + fontStack();
      ctx.textAlign = 'center';
      ctx.fillText('이미지를 올리면 여기에 미리보기가 나옵니다', W / 2, H / 2);
      return;
    }
    var per = cfg.perSlide;
    if (!per || !isFinite(per)) per = 2.8;
    var raw = Math.floor((isFinite(t) ? t : 0) / per);
    if (!isFinite(raw)) raw = 0;
    var idx = Math.max(0, Math.min(slides.length - 1, raw));
    var local = clamp((t - idx * per) / per, 0, 1);
    var cur = slides[idx];
    if (!cur || !cur.img) return;
    var next = slides[idx + 1];
    var trans = Math.min(0.55, per * 0.25);
    var remain = (idx + 1) * per - t;

    ctx.save();
    if (cfg.motion === 'zoom') {
      var s = 1.06 + 0.07 * local;
      if (idx % 2 === 1) s = 1.13 - 0.07 * local;
      drawCover(ctx, cur.img, W, H, s, (idx % 2 ? -1 : 1) * W * 0.012 * local, 0);
    } else {
      drawCover(ctx, cur.img, W, H, 1, 0, 0);
    }
    if (next && next.img && remain <= trans) {
      var a = 1 - remain / trans;
      ctx.globalAlpha = clamp(a, 0, 1);
      if (cfg.motion === 'zoom') {
        drawCover(ctx, next.img, W, H, 1.06 + 0.07 * 0.02, 0, 0);
      } else {
        drawCover(ctx, next.img, W, H, 1, 0, 0);
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    // 위아래 살짝 어둡게 (자막 가독성)
    var grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, 'rgba(0,0,0,.38)');
    grad.addColorStop(0.32, 'rgba(0,0,0,0)');
    grad.addColorStop(0.66, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,.55)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // 후킹 제목
    var hook = (cfg.hook || '').trim();
    if (hook) {
      var hookFont = '900 ' + Math.round(W * 0.062) + 'px ' + fontStack();
      ctx.font = hookFont;
      var hLines = wrapLines(ctx, hook, W * 0.82, 3);
      drawTextPanel(ctx, hLines, W, H, {
        font: hookFont, lineHeight: W * 0.082, y: H * 0.055,
        bg: 'rgba(6,30,20,.52)', color: '#FFFFFF', accent: '#5BD69B', align: 'top'
      });
    }

    // 자막
    var caption = (cur.caption && cur.caption.trim()) ? cur.caption.trim() : (cfg.subtitle || '').trim();
    if (caption) {
      var subFont = '800 ' + Math.round(W * 0.046) + 'px ' + fontStack();
      ctx.font = subFont;
      var sLines = wrapLines(ctx, caption, W * 0.84, 3);
      drawTextPanel(ctx, sLines, W, H, {
        font: subFont, lineHeight: W * 0.062, y: H * 0.93,
        bg: 'rgba(4,14,10,.58)', color: '#FFFFFF', align: 'bottom'
      });
    }

    // 진행 바
    var pw = W * clamp(t / dur, 0, 1);
    ctx.fillStyle = 'rgba(255,255,255,.18)';
    ctx.fillRect(0, H - H * 0.004, W, H * 0.004);
    ctx.fillStyle = '#5BD69B';
    ctx.fillRect(0, H - H * 0.004, pw, H * 0.004);

    // 워터마크 (브랜드)
    if (cfg.brand) {
      ctx.save();
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 ' + Math.round(W * 0.024) + 'px ' + fontStack();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText('초록이에이전트', W * 0.04, H * 0.028);
      ctx.restore();
    }

    // 끝 페이드 (첫 프레임은 썸네일로도 쓰이므로 어둡게 하지 않습니다)
    var fade = 0;
    if (dur - t < 0.3) fade = 1 - (dur - t) / 0.3;
    if (fade > 0) {
      ctx.fillStyle = 'rgba(0,0,0,' + clamp(fade, 0, 1) * 0.9 + ')';
      ctx.fillRect(0, 0, W, H);
    }
  }

  /* ---------------- 캔버스 ---------------- */
  function canvas() { return $('#shortsCanvas'); }

  function drawIdle() {
    var c = canvas();
    if (!c || studio.recording || studio.previewing) return;
    var d = dims();
    if (c.width !== d.w || c.height !== d.h) { c.width = d.w; c.height = d.h; }
    // 첫 장면이 어둡게 보이지 않도록 페이드가 끝난 지점을 그립니다.
    drawFrame(c.getContext('2d'), d.w, d.h, 0.45, totalDuration() || config().perSlide);
    updateDurationLabel();
  }

  function updateDurationLabel() {
    var el = $('#studioTotal');
    if (el) el.textContent = fmtSec(totalDuration()) + ' · ' + dims().w + '×' + dims().h;
  }

  function startPreview() {
    if (studio.recording) return;
    var c = canvas();
    if (!studio.slides.length) { toast('이미지를 먼저 넣어 주세요.', 'err'); return; }
    if (studio.previewing) { stopPreview(); return; }
    studio.previewing = true;
    $('#studioPreview').textContent = '미리보기 멈추기';
    var d = dims();
    c.width = d.w; c.height = d.h;
    var ctx = c.getContext('2d');
    var durTotal = totalDuration();
    var t0 = performance.now();
    function loop(now) {
      if (!studio.previewing) return;
      var t = ((now - t0) / 1000) % durTotal;
      drawFrame(ctx, d.w, d.h, t, durTotal);
      studio.previewRAF = requestAnimationFrame(loop);
    }
    studio.previewRAF = requestAnimationFrame(loop);
  }
  function stopPreview() {
    studio.previewing = false;
    cancelAnimationFrame(studio.previewRAF);
    var btn = $('#studioPreview');
    if (btn) btn.textContent = '미리보기';
    drawIdle();
  }

  /* ---------------- 인코딩 ---------------- */
  /**
   * 형식 선택:
   *  - auto : 소리가 있으면 WebM(VP9+Opus, YouTube·SNS 호환), 무음이면 MP4(H.264)
   *  - mp4  : MP4 고정. 이 브라우저는 AAC 인코더가 없어 소리는 Opus로 들어갑니다.
   *  - webm : WebM 고정
   */
  function pickMime(hasAudio, format) {
    var mp4 = ['video/mp4;codecs=avc1.42E01E', 'video/mp4'];
    var webm = hasAudio
      ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9', 'video/webm']
      : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    var prefer;
    if (format === 'mp4') prefer = mp4;
    else if (format === 'webm') prefer = webm;
    else prefer = hasAudio ? webm.concat(mp4) : mp4.concat(webm);
    for (var i = 0; i < prefer.length; i++) {
      if (global.MediaRecorder && MediaRecorder.isTypeSupported(prefer[i])) return prefer[i];
    }
    return '';
  }

  function engineInfo() {
    if (!global.MediaRecorder) return '이 브라우저는 MediaRecorder를 지원하지 않습니다 (영상 렌더링 불가)';
    if (MediaRecorder.isTypeSupported('video/mp4;codecs=avc1.42E01E')) return 'MP4(H.264) · WebM 인코딩 가능';
    if (MediaRecorder.isTypeSupported('video/webm;codecs=vp9')) return 'WebM(VP9) 인코딩 가능';
    if (MediaRecorder.isTypeSupported('video/webm')) return 'WebM 인코딩 가능';
    return 'MediaRecorder 지원 형식을 찾지 못했습니다';
  }

  function render() {
    if (studio.recording) return Promise.resolve(null);
    if (!studio.slides.length) {
      toast('이미지를 1장 이상 넣어 주세요.', 'err');
      return Promise.resolve(null);
    }
    if (!global.MediaRecorder) {
      toast('이 브라우저는 영상 인코딩(MediaRecorder)을 지원하지 않습니다. Chrome·Edge 최신 버전을 사용해 주세요.', 'err');
      return Promise.resolve(null);
    }
    stopPreview();
    studio.recording = true;
    studio.cancelled = false;
    var cfg = config();
    var d = dims();
    var durTotal = totalDuration();
    var c = canvas();
    c.width = d.w; c.height = d.h;
    var ctx = c.getContext('2d');

    var panel = $('#renderProgress');
    panel.hidden = false;
    $('#resultCard').hidden = true;
    $('#studioRender').disabled = true;
    $('#studioRender').textContent = '렌더링 중…';
    $('#studioCancel').hidden = false;
    setProgress(0, '준비 — 오디오 확인 중');

    return decodeAudio().then(function (audio) {
      if (studio.cancelled) throw new Error('사용자가 중단했습니다.');
      var videoStream = c.captureStream(30);
      var stream = new MediaStream();
      videoStream.getVideoTracks().forEach(function (tr) { stream.addTrack(tr); });

      var audioCtx = null, source = null, gain = null;
      if (audio && audio.buffer) {
        audioCtx = audio.ctx;
        var dest = audioCtx.createMediaStreamDestination();
        source = audioCtx.createBufferSource();
        source.buffer = audio.buffer;
        source.loop = true;
        gain = audioCtx.createGain();
        gain.gain.value = cfg.volume;
        source.connect(gain);
        gain.connect(dest);
        dest.stream.getAudioTracks().forEach(function (tr) { stream.addTrack(tr); });
      } else if (audio && audio.ctx) {
        audioCtx = audio.ctx;
      }

      var hasAudio = stream.getAudioTracks().length > 0;
      var mime = pickMime(hasAudio, cfg.format);
      if (!mime) throw new Error('이 브라우저에서 사용할 수 있는 영상 형식이 없습니다.');

      var rec;
      try {
        rec = new MediaRecorder(stream, {
          mimeType: mime,
          videoBitsPerSecond: cfg.quality === '720' ? 5000000 : 8000000,
          audioBitsPerSecond: 128000
        });
      } catch (e) {
        // 오디오 트랙 때문에 실패하면 무음으로 한 번 더 시도합니다.
        if (hasAudio) {
          stream.getAudioTracks().forEach(function (tr) { stream.removeTrack(tr); });
          hasAudio = false;
          mime = pickMime(false, cfg.format);
          if (!mime) throw e;
          rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8000000 });
        } else { throw e; }
      }

      var chunks = [];
      rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };

      return new Promise(function (resolve, reject) {
        var frames = 0;
        var startedAt = 0;
        var rafId = 0;

        rec.onerror = function (e) {
          cancelAnimationFrame(rafId);
          reject(new Error('MediaRecorder 오류: ' + ((e && e.error && e.error.message) || '알 수 없음')));
        };
        rec.onstop = function () {
          cancelAnimationFrame(rafId);
          var elapsed = (performance.now() - startedAt) / 1000;
          if (studio.cancelled) { reject(new Error('사용자가 중단했습니다.')); return; }
          var blob = new Blob(chunks, { type: mime.split(';')[0] });
          resolve({ blob: blob, frames: frames, elapsed: elapsed, mime: mime });
        };

        rec.start(1000);
        startedAt = performance.now();
        // 안전장치: 실제 길이 + 8초가 지나면 강제로 멈춥니다(프레임 오류 등으로 멈춤 방지).
        setTimeout(function () {
          if (rec.state !== 'inactive') {
            try { rec.stop(); } catch (e) { /* 무시 */ }
          }
        }, (durTotal + 8) * 1000);
        if (audioCtx) { try { audioCtx.resume(); } catch (e) { /* 무시 */ } }
        if (source) { try { source.start(0); } catch (e) { /* 무시 */ } }
        setProgress(1, '프레임 기록 중');

        function loop(now) {
          if (studio.cancelled) { try { rec.stop(); } catch (e) { /* 무시 */ } return; }
          var t = (now - startedAt) / 1000;
          if (t >= durTotal) {
            drawFrame(ctx, d.w, d.h, durTotal - 0.001, durTotal);
            frames++;
            try { rec.stop(); } catch (e) { /* 무시 */ }
            return;
          }
          drawFrame(ctx, d.w, d.h, t, durTotal);
          frames++;
          var pct = clamp(Math.round(t / durTotal * 100), 1, 99);
          setProgress(pct, '프레임 ' + frames + '장 · ' + t.toFixed(1) + '/' + durTotal.toFixed(1) + '초');
          rafId = requestAnimationFrame(loop);
        }
        rafId = requestAnimationFrame(loop);
      }).then(function (out) {
        if (source) { try { source.stop(); } catch (e) { /* 무시 */ } }
        if (audioCtx) { try { audioCtx.close(); } catch (e) { /* 무시 */ } }
        videoStream.getTracks().forEach(function (tr) { try { tr.stop(); } catch (e) { /* 무시 */ } });
        setProgress(100, '파일 만들기 완료 — 검사 중');
        return inspect(out, d);
      });
    }).then(function (result) {
      studio.recording = false;
      $('#studioRender').disabled = false;
      $('#studioRender').textContent = '렌더링 시작';
      $('#studioCancel').hidden = true;
      if (!result) return null;
      studio.last = result;
      showResult(result);
      return result;
    }).catch(function (err) {
      studio.recording = false;
      $('#studioRender').disabled = false;
      $('#studioRender').textContent = '렌더링 시작';
      $('#studioCancel').hidden = true;
      setProgress(0, '중단됨 — ' + err.message);
      toast(err.message, 'err');
      return null;
    });
  }

  function setProgress(pct, stage) {
    var bar = $('#renderBar');
    if (bar) bar.style.width = pct + '%';
    var p = $('#renderPct');
    if (p) p.textContent = pct + '%';
    var s = $('#renderStage');
    if (s) s.textContent = stage || '';
  }

  /* 실제 파일을 video 요소로 열어 재생 가능 여부·길이·해상도를 확인합니다. */
  function inspect(out, d) {
    if (!out.blob.size) return Promise.reject(new Error('생성된 파일이 0바이트입니다. 다시 시도해 주세요.'));
    var url = URL.createObjectURL(out.blob);
    var v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    v.src = url;
    return new Promise(function (resolve) {
      var done = false;
      function finish() {
        if (done) return; done = true;
        var duration = isFinite(v.duration) && v.duration > 0 ? v.duration : out.elapsed;
        resolve({
          blob: out.blob,
          url: url,
          meta: {
            mime: out.mime,
            type: out.mime.split(';')[0],
            ext: /mp4/.test(out.mime) ? 'mp4' : 'webm',
            size: out.blob.size,
            duration: duration,
            measured: out.elapsed,
            frames: out.frames,
            width: v.videoWidth || d.w,
            height: v.videoHeight || d.h,
            plays: v.videoWidth > 0,
            at: new Date().toISOString(),
            filename: 'choroki_shorts_' + S.todayStr().replace(/-/g, '') + '_' + (d.w + 'x' + d.h) + '.' + (/mp4/.test(out.mime) ? 'mp4' : 'webm')
          }
        });
      }
      v.onloadedmetadata = function () { setTimeout(finish, 120); };
      v.onerror = function () { finish(); };
      setTimeout(finish, 2500);
    });
  }

  function showResult(result) {
    var card = $('#resultCard');
    card.hidden = false;
    var v = $('#shortsVideo');
    v.src = result.url;
    v.poster = '';
    var m = result.meta;
    // 실제 첫 장면을 포스터로 그려 검은 화면이 보이지 않게 합니다.
    try {
      var pc = document.createElement('canvas');
      pc.width = 480; pc.height = 854;
      drawFrame(pc.getContext('2d'), 480, 854, Math.min(1, m.duration * 0.3), m.duration);
      v.poster = pc.toDataURL('image/jpeg', 0.82);
    } catch (e) { /* 포스터 실패는 무시 */ }
    $('#resultInfo').innerHTML =
      '<div class="ri-row"><span>파일</span><b>' + esc(m.filename) + '</b></div>' +
      '<div class="ri-row"><span>형식</span><b>' + esc(m.type) + '</b></div>' +
      '<div class="ri-row"><span>크기</span><b>' + fmtBytes(m.size) + '</b></div>' +
      '<div class="ri-row"><span>길이</span><b>' + fmtSec(m.duration) + ' <small>(측정 ' + m.measured.toFixed(1) + '초)</small></b></div>' +
      '<div class="ri-row"><span>해상도</span><b>' + m.width + '×' + m.height + '</b></div>' +
      '<div class="ri-row"><span>기록 프레임</span><b>' + m.frames + '장</b></div>' +
      '<div class="ri-row"><span>재생 확인</span><b class="' + (m.plays ? 'ok' : 'warn') + '">' + (m.plays ? '재생 가능' : '메타데이터 없음') + '</b></div>';
    var a = $('#shortsDownload');
    a.href = result.url;
    a.download = m.filename;
    $('#shortsDownloadText').textContent = m.ext.toUpperCase() + ' 다운로드';
    $('#ytForm').hidden = true;
    $('#ytTitle').value = (config().hook || '초록이 쇼츠').slice(0, 80);
    $('#ytDesc').value = (config().subtitle || '') + '\n\n초록이에이전트 쇼츠 스튜디오에서 만든 영상입니다.';
    S.setSetting('shortsLast', {
      filename: m.filename, size: m.size, duration: m.duration, frames: m.frames,
      width: m.width, height: m.height, type: m.type, at: m.at
    });
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    toast('영상이 만들어졌습니다 — ' + fmtBytes(m.size) + ' · ' + fmtSec(m.duration), 'ok');
  }

  function cancelRender() {
    if (!studio.recording) return;
    studio.cancelled = true;
    toast('렌더링을 중단했습니다.');
  }

  /* ---------------- YouTube 업로드 ---------------- */
  function openYouTube() {
    var form = $('#ytForm');
    form.hidden = !form.hidden;
    if (!form.hidden) {
      var st = G.status();
      $('#ytStatus').textContent = st.connected
        ? 'Google 연결됨' + (st.email ? ' · ' + st.email : '') + ' · 남은 시간 약 ' + st.remainingMin + '분'
        : 'Google 연결이 필요합니다. 연결 탭에서 ‘Google로 연결’을 먼저 눌러 주세요.';
      $('#ytStatus').className = 'fineprint ' + (st.connected ? 'ok' : 'warn');
      $('#ytTitle').focus();
    }
  }

  function uploadYouTube() {
    if (!studio.last) { toast('먼저 영상을 렌더링해 주세요.', 'err'); return; }
    if (!G.status().connected) {
      toast('Google 연결이 필요합니다. 연결 탭에서 ‘Google로 연결’을 눌러 주세요.', 'err');
      return;
    }
    var title = $('#ytTitle').value.trim();
    if (!title) { toast('영상 제목을 입력해 주세요.', 'err'); return; }
    var btn = $('#ytUpload');
    btn.disabled = true; btn.textContent = '업로드 중…';
    var bar = $('#ytBar');
    bar.style.width = '0%';
    $('#ytStatus').textContent = 'YouTube에 업로드하는 중입니다…';
    $('#ytStatus').className = 'fineprint';
    G.youtubeUpload({
      blob: studio.last.blob,
      title: title,
      description: $('#ytDesc').value,
      privacy: $('#ytPrivacy').value
    }, function (pct) {
      bar.style.width = pct + '%';
      $('#ytStatus').textContent = '업로드 ' + pct + '%';
    }).then(function (res) {
      btn.disabled = false; btn.textContent = '업로드';
      $('#ytStatus').innerHTML = '업로드 완료 · <a href="' + esc(res.url) + '" target="_blank" rel="noopener">' + esc(res.url) + '</a>' +
        '<br>※ Google 심사 전 프로젝트에서는 공개로 올려도 비공개로 고정될 수 있습니다. YouTube 스튜디오에서 확인하세요.';
      $('#ytStatus').className = 'fineprint ok';
      toast('YouTube 업로드 완료', 'ok');
    }).catch(function (err) {
      btn.disabled = false; btn.textContent = '업로드';
      $('#ytStatus').textContent = '업로드 실패 — ' + err.message;
      $('#ytStatus').className = 'fineprint err';
      toast(err.message, 'err');
    });
  }

  /* ---------------- 초기화 ---------------- */

  /* Free shopping video template: real product facts only, no fabricated claims. */
  function shoppingPlan(name, benefit, action) {
    return [
      ['구매 전 체크', name + ', 어떤 점을 살펴봐야 할까요?'],
      ['상품 소개', name],
      ['확인한 특징', benefit],
      ['사용 전 확인', '상품 상세 설명과 사용 방법을 확인하세요.'],
      ['구매 체크', '가격·배송·옵션·교환 조건을 비교해 보세요.'],
      ['자세히 보기', action || '상품 상세 페이지에서 확인하세요.']
    ];
  }
  async function prepareShopping(name, benefit, action, photo) {
    if(studio.recording || studio.previewing) throw new Error('재생이나 렌더링을 먼저 멈춰 주세요.');
    var rows=shoppingPlan(name,benefit,action);
    var image=null;
    if(photo) {
      if(!/^image\//.test(photo.type)||photo.size>20*1024*1024)throw new Error('20MB 이하 이미지 파일을 선택해 주세요.');
      var url=URL.createObjectURL(photo);
      try { image=(await loadImage(url,photo.name)).img; } finally { URL.revokeObjectURL(url); }
    }
    var colors=['#164e3b','#1c3b38','#25465c','#233b30','#364152','#164e3b'];
    var slides=[];
    for(var i=0;i<rows.length;i++){
      var c=document.createElement('canvas'); c.width=720;c.height=1280;
      var x=c.getContext('2d');
      x.fillStyle=colors[i];x.fillRect(0,0,720,1280);
      x.fillStyle='#f3f5ed';x.fillRect(44,160,632,835);
      x.fillStyle=colors[i];x.font='bold 32px '+fontStack();x.textAlign='center';
      x.fillText('SHOPPING GUIDE  /  0'+(i+1),360,225);
      if(image && i<4) {
        var scale=Math.min(548/image.naturalWidth,480/image.naturalHeight);
        var iw=image.naturalWidth*scale,ih=image.naturalHeight*scale;
        x.drawImage(image,360-iw/2,290+(480-ih)/2,iw,ih);
        x.font='bold 46px '+fontStack();
        x.fillText(rows[i][0],360,850,560);
      } else {
        x.font='bold 68px '+fontStack();
        wrapLines(x,rows[i][0],530,3).forEach(function(line,j){x.fillText(line,360,500+j*84)});
        x.font='bold 36px '+fontStack();
        wrapLines(x,rows[i][1],530,4).forEach(function(line,j){x.fillText(line,360,680+j*52)});
      }
      x.fillStyle='#d8eadf';x.font='bold 28px '+fontStack();x.fillText('초록이 · 쇼핑 쇼츠',360,1060);
      var slide=await loadImage(c.toDataURL('image/jpeg',.92),rows[i][0]);
      slide.caption=rows[i][1];slides.push(slide);
    }
    studio.slides=slides;
    saveConfig({hook:name,subtitle:'',perSlide:5,quality:'720',motion:'zoom',format:'auto'});
    $('#studioHook').value=name;$('#studioSubtitle').value='';$('#studioPerSlide').value='5';$('#studioQuality').value='720';$('#studioMotion').value='zoom';$('#studioFormat').value='auto';
    renderSlides();drawIdle();
    return rows;
  }
  function bindShopping(){
    var f=$('#shopping-form');if(!f)return;
    f.addEventListener('submit',async function(e){
      e.preventDefault();
      var d=new FormData(f),name=String(d.get('name')).trim(),benefit=String(d.get('benefit')).trim(),action=String(d.get('action')).trim();
      if(!name||!benefit)return;
      if(studio.slides.length&&!confirm('현재 장면을 새 쇼핑 쇼츠 6장으로 교체할까요?'))return;
      var b=f.querySelector('button[type=submit]'),out=$('#shopping-result');b.disabled=true;out.textContent='장면 준비 중';
      try{
        var photo=d.get('photo');var rows=await prepareShopping(name,benefit,action,photo&&photo.size?photo:null);
        out.textContent='30초 초안 · 6장 준비 완료\n'+rows.map(function(r,i){return (i*5)+'~'+((i+1)*5)+'초 | '+r[1]}).join('\n')+'\n영상 파일을 만들려면 아래 렌더링 버튼을 누르세요. 음성은 별도 오디오가 필요합니다.';
        $('#shopping-render').hidden=false;
      }catch(err){out.textContent='준비 실패: '+err.message}finally{b.disabled=false}
    });
    $('#shopping-render').addEventListener('click',function(){if(!studio.slides.length)return;$('#studioRender').scrollIntoView({block:'center',behavior:'smooth'});render()});
  }

  function init() {
    bindShopping();
    var cfg = config();
    if ($('#studioHook')) $('#studioHook').value = cfg.hook;
    if ($('#studioSubtitle')) $('#studioSubtitle').value = cfg.subtitle;
    if ($('#studioPerSlide')) $('#studioPerSlide').value = String(cfg.perSlide);
    if ($('#studioQuality')) $('#studioQuality').value = cfg.quality;
    if ($('#studioFormat')) $('#studioFormat').value = cfg.format;
    if ($('#studioMotion')) $('#studioMotion').value = cfg.motion;
    if ($('#studioVolume')) $('#studioVolume').value = String(cfg.volume);
    if ($('#studioBrand')) $('#studioBrand').checked = cfg.brand;
    var eng = $('#studioEngine');
    if (eng) eng.textContent = engineInfo();
    renderSlides();
    drawIdle();

    $('#studioHook').addEventListener('input', function () { saveConfig({ hook: this.value }); drawIdle(); });
    $('#studioSubtitle').addEventListener('input', function () { saveConfig({ subtitle: this.value }); drawIdle(); });
    $('#studioPerSlide').addEventListener('change', function () { saveConfig({ perSlide: Number(this.value) }); renderSlides(); drawIdle(); });
    $('#studioQuality').addEventListener('change', function () { saveConfig({ quality: this.value }); renderSlides(); drawIdle(); });
    $('#studioFormat').addEventListener('change', function () { saveConfig({ format: this.value }); renderSlides(); });
    $('#studioMotion').addEventListener('change', function () { saveConfig({ motion: this.value }); drawIdle(); });
    $('#studioVolume').addEventListener('input', function () { saveConfig({ volume: Number(this.value) / 100 }); $('#volumeLabel').textContent = this.value + '%'; });
    $('#studioBrand').addEventListener('change', function () { saveConfig({ brand: this.checked }); drawIdle(); });
    $('#volumeLabel').textContent = Math.round(cfg.volume * 100) + '%';

    $('#studioImages').addEventListener('change', function () { addFiles(this.files); this.value = ''; });
    $('#studioSample').addEventListener('click', makeSampleImages);
    $('#studioPreview').addEventListener('click', startPreview);
    $('#studioRender').addEventListener('click', function () { render(); });
    $('#studioCancel').addEventListener('click', cancelRender);

    $('#audioFile').addEventListener('change', function () { setAudio(this.files && this.files[0]); this.value = ''; });
    $('#audioClear').addEventListener('click', function () {
      studio.audioFile = null;
      $('#audioName').textContent = '무음 (배경음 없음)';
      $('#audioClear').hidden = true;
      $('#audioStatus').textContent = '오디오 파일을 넣으면 영상에 실제로 담깁니다.';
    });

    $('#ttsPlay').addEventListener('click', function () {
      var text = $('#narration').value.trim();
      if (!text) { toast('나레이션 문장을 입력해 주세요.', 'err'); return; }
      if (!('speechSynthesis' in global)) { toast('이 브라우저는 읽어주기를 지원하지 않습니다.', 'err'); return; }
      speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'ko-KR';
      u.rate = 0.98;
      speechSynthesis.speak(u);
      toast('나레이션을 읽어 드립니다. (파일에는 담기지 않습니다)');
    });

    $('#shortsDownload').addEventListener('click', function () {
      if (!studio.last) return;
      toast('파일을 저장합니다 — ' + fmtBytes(studio.last.meta.size), 'ok');
    });
    $('#shortsUploadOpen').addEventListener('click', openYouTube);
    $('#ytUpload').addEventListener('click', uploadYouTube);

    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act^="slide-"]');
      if (!b) return;
      var i = Number(b.dataset.i);
      if (b.dataset.act === 'slide-up') moveSlide(i, -1);
      else if (b.dataset.act === 'slide-down') moveSlide(i, 1);
      else if (b.dataset.act === 'slide-del') removeSlide(i);
    });
  }

  function toast(msg, kind) {
    if (global.ChorokiUI && ChorokiUI.toast) ChorokiUI.toast(msg, kind);
  }

  global.ChorokiShorts = {
    init: init,
    render: render,
    addSampleImages: makeSampleImages,
    addFiles: addFiles,
    slides: function () { return studio.slides; },
    last: function () { return studio.last; },
    engineInfo: engineInfo,
    config: config,
    duration: totalDuration,
    setProgress: setProgress
  };
})(window);
