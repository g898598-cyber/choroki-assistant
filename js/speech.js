/* ============================================================
   초록이 CHOROKI — speech.js
   브라우저 내장 Web Speech API(STT)와 speechSynthesis(TTS)만 사용합니다.
   ============================================================ */
(function (global) {
  'use strict';

  var SR = global.SpeechRecognition || global.webkitSpeechRecognition;
  var listening = false;
  var current = null;
  var voices = [];

  function loadVoices() {
    if (!global.speechSynthesis) return;
    voices = global.speechSynthesis.getVoices() || [];
  }
  if (global.speechSynthesis) {
    loadVoices();
    global.speechSynthesis.onvoiceschanged = loadVoices;
  }

  function sttSupported() { return !!SR; }
  function ttsSupported() { return !!global.speechSynthesis && typeof global.SpeechSynthesisUtterance === 'function'; }

  /**
   * 음성 인식 시작.
   * @param {Object} opts {lang, onInterim, onFinal, onError, onEnd}
   * @returns {Object} {stop()}
   */
  function listen(opts) {
    opts = opts || {};
    if (!sttSupported()) {
      if (opts.onError) opts.onError('이 브라우저는 음성 인식을 지원하지 않습니다. (Chrome·Edge·Safari에서 사용)');
      return { stop: function () {} };
    }
    if (listening && current) { try { current.stop(); } catch (e) {} }
    var rec = new SR();
    current = rec;
    rec.lang = opts.lang || 'ko-KR';
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    var finalText = '';
    var ended = false;

    rec.onstart = function () { listening = true; };
    rec.onresult = function (event) {
      var interim = '';
      for (var i = event.resultIndex; i < event.results.length; i++) {
        var r = event.results[i];
        if (r.isFinal) finalText += r[0].transcript;
        else interim += r[0].transcript;
      }
      if (opts.onInterim) opts.onInterim(finalText + interim);
    };
    rec.onerror = function (e) {
      listening = false;
      var msg = e.error === 'not-allowed' || e.error === 'service-not-allowed'
        ? '마이크 권한이 필요합니다. 브라우저 주소창의 마이크 허용을 켜 주세요.'
        : e.error === 'no-speech' ? '소리가 들리지 않았습니다. 다시 말씀해 주세요.'
        : e.error === 'network' ? '음성 인식 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.'
        : '음성 인식 오류: ' + e.error;
      if (opts.onError) opts.onError(msg);
    };
    rec.onend = function () {
      listening = false;
      current = null;
      if (!ended) { ended = true; if (opts.onEnd) opts.onEnd(finalText); }
    };
    try {
      rec.start();
    } catch (e) {
      listening = false;
      if (opts.onError) opts.onError('음성 인식을 시작하지 못했습니다.');
    }
    return {
      stop: function () { try { rec.stop(); } catch (e) {} },
      abort: function () { try { rec.abort(); } catch (e) {} }
    };
  }

  function pickVoice(lang) {
    lang = lang || 'ko-KR';
    if (!voices.length) loadVoices();
    var ko = voices.filter(function (v) { return (v.lang || '').toLowerCase().indexOf('ko') === 0; });
    if (ko.length) {
      var preferred = ko.filter(function (v) { return /Google|Samsung|Apple/.test(v.name); });
      return preferred[0] || ko[0];
    }
    return voices[0] || null;
  }

  function cleanForSpeech(text) {
    return String(text || '')
      .replace(/```[\s\S]*?```/g, ' 코드 ')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[#*_>`~]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function speak(text, opts) {
    opts = opts || {};
    if (!ttsSupported()) { if (opts.onError) opts.onError('이 브라우저는 읽어주기를 지원하지 않습니다.'); return; }
    cancel();
    var body = cleanForSpeech(text);
    if (!body) return;
    // 긴 문장은 나눠서 읽습니다(일부 브라우저가 긴 문장을 끊는 문제 방지)
    var chunks = [];
    while (body.length > 220) {
      var cut = body.lastIndexOf('. ', 220);
      if (cut < 80) cut = body.lastIndexOf(' ', 220);
      if (cut < 80) cut = 220;
      chunks.push(body.slice(0, cut + 1));
      body = body.slice(cut + 1);
    }
    if (body) chunks.push(body);

    var voice = pickVoice(opts.lang || 'ko-KR');
    var idx = 0;
    var speakNext = function () {
      if (idx >= chunks.length) { if (opts.onEnd) opts.onEnd(); return; }
      var u = new SpeechSynthesisUtterance(chunks[idx++]);
      u.lang = opts.lang || 'ko-KR';
      if (voice) u.voice = voice;
      u.rate = opts.rate || 1.02;
      u.pitch = 1.03;
      u.onend = function () {
        if (idx < chunks.length) speakNext();
        else if (opts.onEnd) opts.onEnd();
      };
      u.onerror = function () { if (opts.onEnd) opts.onEnd(); };
      global.speechSynthesis.speak(u);
    };
    speakNext();
  }

  function cancel() {
    if (ttsSupported()) { try { global.speechSynthesis.cancel(); } catch (e) {} }
  }

  function isListening() { return listening; }

  global.ChorokiSpeech = {
    sttSupported: sttSupported,
    ttsSupported: ttsSupported,
    listen: listen,
    speak: speak,
    cancel: cancel,
    stopListen: function () { if (current) { try { current.abort(); } catch (e) {} } },
    isListening: isListening
  };
})(window);
