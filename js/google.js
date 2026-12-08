/* ============================================================
   초록이에이전트 CHOROKI AGENT — google.js
   Google Identity Services(클라이언트 사이드 OAuth 2.0)로
   사용자가 직접 발급한 OAuth 클라이언트 ID를 사용해 실제 Google API를 호출합니다.
     · Gmail 읽기 (네이버 메일을 Gmail로 전달하면 함께 보입니다)
     · Google 캘린더 읽기·일정 등록
     · YouTube 영상 업로드(resumable)
     · Blogger 글 발행
   액세스 토큰은 이 탭의 sessionStorage에만 두고, 1시간 뒤 만료됩니다.
   ============================================================ */
(function (global) {
  'use strict';

  var S = global.ChorokiStore;
  var GIS_SRC = 'https://accounts.google.com/gsi/client';
  var STORE_KEY = 'choroki.google.token.v1';
  var TOKEN_SKEW = 60 * 1000;

  var SCOPES = [
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/gmail.send',
    'https://www.googleapis.com/auth/drive.metadata.readonly',
    'https://www.googleapis.com/auth/drive.file',
    'https://www.googleapis.com/auth/calendar.events',
    'https://www.googleapis.com/auth/youtube.upload',
    'https://www.googleapis.com/auth/blogger',
    'https://www.googleapis.com/auth/userinfo.email',
    'openid'
  ];

  var gisPromise = null;
  var tokenClient = null;
  var connectPromise = null;

  function clientId() {
    return String(S.state.settings.googleClientId || '').trim();
  }
  function setClientId(id) {
    S.setSetting('googleClientId', String(id || '').trim());
    tokenClient = null;
  }

  /* ---------------- 토큰 ---------------- */
  function readToken() {
    try {
      var raw = sessionStorage.getItem(STORE_KEY);
      if (!raw) return null;
      var t = JSON.parse(raw);
      if (!t || !t.access_token) return null;
      if (t.expiresAt && Date.now() > t.expiresAt - TOKEN_SKEW) return null;
      return t;
    } catch (e) { return null; }
  }
  function writeToken(t) {
    try { sessionStorage.setItem(STORE_KEY, JSON.stringify(t)); } catch (e) { /* 저장 못 해도 메모리로 동작 */ }
    memoryToken = t;
  }
  var memoryToken = null;
  function token() {
    var t = readToken();
    if (t) return t.access_token;
    if (memoryToken && (!memoryToken.expiresAt || Date.now() < memoryToken.expiresAt - TOKEN_SKEW)) return memoryToken.access_token;
    return '';
  }
  function status() {
    var t = readToken() || memoryToken;
    if (!t || !t.access_token) return { connected: false };
    if (t.expiresAt && Date.now() > t.expiresAt - TOKEN_SKEW) return { connected: false, expired: true };
    return {
      connected: true,
      email: t.email || '',
      scope: t.scope || '',
      expiresAt: t.expiresAt || 0,
      remainingMin: t.expiresAt ? Math.max(0, Math.round((t.expiresAt - Date.now()) / 60000)) : 0
    };
  }
  function clearToken() {
    memoryToken = null;
    try { sessionStorage.removeItem(STORE_KEY); } catch (e) { /* 무시 */ }
  }

  /* ---------------- GIS 로드 ---------------- */
  function loadGIS() {
    if (gisPromise) return gisPromise;
    gisPromise = new Promise(function (resolve, reject) {
      if (global.google && global.google.accounts && global.google.accounts.oauth2) { resolve(); return; }
      var existing = document.querySelector('script[src="' + GIS_SRC + '"]');
      var s = existing || document.createElement('script');
      var done = false;
      s.addEventListener('load', function () {
        done = true;
        if (global.google && global.google.accounts && global.google.accounts.oauth2) resolve();
        else reject(new Error('Google 로그인 스크립트를 불러왔지만 초기화되지 않았습니다. 네트워크를 확인해 주세요.'));
      });
      s.addEventListener('error', function () {
        done = true;
        reject(new Error('Google 로그인 스크립트를 불러오지 못했습니다. (accounts.google.com 차단 여부 확인)'));
      });
      if (!existing) {
        s.src = GIS_SRC;
        s.async = true;
        s.defer = true;
        document.head.appendChild(s);
      }
      setTimeout(function () {
        if (!done && !(global.google && global.google.accounts)) {
          reject(new Error('Google 로그인 스크립트 응답이 없습니다. 잠시 후 다시 시도해 주세요.'));
        }
      }, 15000);
    });
    return gisPromise;
  }

  function ensureClientId() {
    if (!clientId()) {
      var err = new Error('Google OAuth 클라이언트 ID가 없습니다. ‘Google 연결’ 카드에서 Client ID를 먼저 저장해 주세요.');
      err.code = 'no_client';
      throw err;
    }
    if (!/\.apps\.googleusercontent\.com$/.test(clientId())) {
      var err2 = new Error('클라이언트 ID 형식이 아닙니다. (…apps.googleusercontent.com 으로 끝나야 합니다)');
      err2.code = 'bad_client';
      throw err2;
    }
    return true;
  }

  /* ---------------- 연결 ---------------- */
  function connect() {
    if (connectPromise) return connectPromise;
    connectPromise = new Promise(function (resolve, reject) {
      var id;
      try { id = ensureClientId(); } catch (e) { connectPromise = null; reject(e); return; }
      loadGIS().then(function () {
        if (!tokenClient) {
          tokenClient = global.google.accounts.oauth2.initTokenClient({
            client_id: clientId(),
            scope: SCOPES.join(' '),
            callback: function (resp) {
              if (resp && resp.error) {
                connectPromise = null;
                reject(new Error(oauthErrorText(resp.error, resp.error_description)));
                return;
              }
              if (!resp || !resp.access_token) {
                connectPromise = null;
                reject(new Error('Google 로그인에서 액세스 토큰을 받지 못했습니다.'));
                return;
              }
              var t = {
                access_token: resp.access_token,
                scope: resp.scope || '',
                expiresAt: Date.now() + (Number(resp.expires_in || 3600) * 1000),
                at: Date.now()
              };
              writeToken(t);
              fetchUserinfo(t.access_token).then(function (info) {
                t.email = (info && info.email) || '';
                writeToken(t);
                connectPromise = null;
                resolve(status());
              }, function () {
                connectPromise = null;
                resolve(status());
              });
            },
            error_callback: function (err) {
              connectPromise = null;
              reject(new Error(oauthErrorText(err && err.type, '')));
            }
          });
        }
        try {
          tokenClient.requestAccessToken({ prompt: 'consent' });
        } catch (e) {
          connectPromise = null;
          reject(new Error('Google 로그인 창을 열지 못했습니다. 팝업 차단을 해제해 주세요.'));
        }
      }, function (err) {
        connectPromise = null;
        reject(err);
      });
    });
    return connectPromise;
  }

  function oauthErrorText(type, desc) {
    if (type === 'popup_closed' || type === 'popup_closed_by_user') return '로그인 창이 닫혀 연결이 취소되었습니다.';
    if (type === 'access_denied') return 'Google 계정에서 권한 동의를 거부했습니다. 필요한 권한을 허용해야 실제 기능이 동작합니다.';
    if (type === 'popup_failed_to_open') return '로그인 팝업이 차단되었습니다. 브라우저에서 팝업을 허용해 주세요.';
    if (type === 'origin_mismatch') return 'OAuth 클라이언트의 승인된 JavaScript 원본에 이 사이트 주소가 없습니다. Google Cloud 콘솔에서 원본을 추가해 주세요.';
    if (type === 'idpiframe_initialization_failed') return '로그인 프레임 초기화 실패 — 서드파티 쿠키 차단을 해제하거나 시크릿 창이 아닌 곳에서 시도해 주세요.';
    return 'Google 연결에 실패했습니다. (' + (desc || type || '알 수 없는 오류') + ')';
  }

  function disconnect() {
    var t = token();
    clearToken();
    tokenClient = null;
    if (t && global.google && global.google.accounts && global.google.accounts.oauth2 && global.google.accounts.oauth2.revoke) {
      try { global.google.accounts.oauth2.revoke(t, function () {}); } catch (e) { /* 무시 */ }
    }
  }

  function fetchUserinfo(tok) {
    return fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: 'Bearer ' + tok }
    }).then(function (r) { return r.ok ? r.json() : null; });
  }

  /* ---------------- 공통 요청 ---------------- */
  function needToken() {
    var tok = token();
    if (!tok) {
      var err = new Error('Google 연결이 필요합니다. ‘Google 연결’ 카드에서 ‘Google로 연결’을 눌러 주세요. (연결 전에는 어떤 요청도 보내지 않습니다)');
      err.code = 'no_token';
      throw err;
    }
    return tok;
  }

  function apiError(res, body) {
    var msg = body && body.error && body.error.message ? body.error.message : '';
    if (res.status === 401) {
      clearToken();
      return new Error('Google 액세스 토큰이 만료되었거나 취소되었습니다. 다시 연결해 주세요. (401)');
    }
    if (res.status === 403) {
      if (/quota/i.test(msg)) return new Error('무료 사용량(쿼터)을 넘었습니다. 내일 다시 시도하거나 Google Cloud 콘솔에서 쿼터를 확인해 주세요. (403)');
      if (/scope|permission|insufficient/i.test(msg)) return new Error('이 기능에 필요한 권한이 없습니다. 연결을 해제하고 다시 연결해 권한을 허용해 주세요. (403) ' + msg);
      return new Error('Google API가 이 요청을 거부했습니다. (403) ' + msg);
    }
    if (res.status === 404) return new Error('대상을 찾지 못했습니다. (404) ' + msg);
    if (res.status === 429) return new Error('요청이 너무 잦습니다. 잠시 후 다시 시도해 주세요. (429)');
    return new Error('Google API 오류 (' + res.status + ')' + (msg ? ': ' + msg : ''));
  }

  function api(method, url, opts) {
    opts = opts || {};
    var tok = needToken();
    var headers = Object.assign({ Authorization: 'Bearer ' + tok }, opts.headers || {});
    var init = { method: method, headers: headers };
    if (opts.signal) init.signal = opts.signal;
    if (opts.body !== undefined) {
      if (typeof opts.body === 'string' || opts.body instanceof Blob) init.body = opts.body;
      else init.body = JSON.stringify(opts.body);
    }
    return fetch(url, init).then(function (res) {
      return res.text().then(function (txt) {
        var body = {};
        try { body = txt ? JSON.parse(txt) : {}; } catch (e) { body = { raw: txt }; }
        if (!res.ok) throw apiError(res, body);
        return body;
      });
    }, function (err) {
      throw new Error('Google API에 연결하지 못했습니다. 네트워크를 확인해 주세요. (' + (err && err.message ? err.message : '연결 실패') + ')');
    });
  }

  /* ---------------- Gmail ---------------- */
  function gmailList(opts) {
    opts = opts || {};
    var max = Math.min(20, Math.max(1, opts.max || 8));
    var q = opts.query ? '&q=' + encodeURIComponent(opts.query) : '';
    return api('GET', 'https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=' + max + q)
      .then(function (list) {
        var ids = (list.messages || []).map(function (m) { return m.id; });
        return Promise.all(ids.map(function (id) {
          return api('GET', 'https://gmail.googleapis.com/gmail/v1/users/me/messages/' + id +
            '?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date&metadataHeaders=To')
            .then(function (m) {
              var h = {};
              ((m.payload && m.payload.headers) || []).forEach(function (x) { h[String(x.name).toLowerCase()] = x.value; });
              return {
                id: m.id,
                subject: h.subject || '(제목 없음)',
                from: h.from || '',
                to: h.to || '',
                date: h.date || '',
                snippet: (m.snippet || '').slice(0, 180),
                unread: (m.labelIds || []).indexOf('UNREAD') !== -1
              };
            }, function () { return null; });
        })).then(function (rows) {
          return rows.filter(Boolean);
        });
      });
  }

  /* ---------------- 캘린더 ---------------- */
  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  function calendarUpcoming(opts) {
    opts = opts || {};
    var days = opts.days || 7;
    var now = new Date();
    var end = new Date(now.getTime() + days * 86400000);
    var url = 'https://www.googleapis.com/calendar/v3/calendars/primary/events' +
      '?timeMin=' + encodeURIComponent(now.toISOString()) +
      '&timeMax=' + encodeURIComponent(end.toISOString()) +
      '&singleEvents=true&orderBy=startTime&maxResults=' + Math.min(30, opts.max || 15);
    return api('GET', url).then(function (body) {
      return (body.items || []).map(function (e) {
        var s = e.start || {};
        return {
          id: e.id,
          title: e.summary || '(제목 없음)',
          start: s.dateTime || s.date || '',
          allDay: !s.dateTime,
          location: e.location || '',
          htmlLink: e.htmlLink || ''
        };
      });
    });
  }

  var calendarDateInSeoul = new Intl.DateTimeFormat('sv-SE', {
    timeZone:'Asia/Seoul', year:'numeric', month:'2-digit', day:'2-digit'
  });

  async function calendarDay(date) {
    var day = date || calendarDateInSeoul.format(new Date());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw Error('날짜 형식이 올바르지 않습니다.');
    var utcDate = new Date(day + 'T00:00:00Z');
    if (!Number.isFinite(utcDate.getTime()) || utcDate.toISOString().slice(0,10) !== day) throw Error('날짜가 올바르지 않습니다.');
    var nextDay = new Date(utcDate.getTime() + 86400000).toISOString().slice(0,10);
    var params = new URLSearchParams({
      timeMin:day + 'T00:00:00+09:00', timeMax:nextDay + 'T00:00:00+09:00',
      timeZone:'Asia/Seoul', singleEvents:'true', orderBy:'startTime', showDeleted:'false',
      maxResults:'200', fields:'nextPageToken,items(id,summary,start,end,status,htmlLink)'
    });
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, 12000);
    var events = [], ids = new Set(), pages = new Set();
    try {
      do {
        var body = await api('GET','https://www.googleapis.com/calendar/v3/calendars/primary/events?' + params,{signal:controller.signal});
        if (!body || typeof body !== 'object' || (body.items != null && !Array.isArray(body.items)) || 'raw' in body) throw Error('달력 응답이 올바르지 않습니다.');
        (body.items || []).forEach(function (e) {
          if (!e || !e.id || ids.has(e.id) || !e.start || e.status === 'cancelled') return;
          ids.add(e.id);
          events.push({id:e.id,title:e.summary || '(제목 없음)',start:e.start.dateTime || e.start.date || '',
            end:e.end && (e.end.dateTime || e.end.date) || '',allDay:!e.start.dateTime,htmlLink:e.htmlLink || ''});
        });
        if (!body.nextPageToken) return {date:day,events:events};
        if (pages.has(body.nextPageToken) || pages.size >= 19) throw Error('일정 목록 전체를 받지 못했습니다.');
        pages.add(body.nextPageToken);
        params.set('pageToken',body.nextPageToken);
      } while (true);
    } finally {
      clearTimeout(timer);
    }
  }

  function calendarAddEvent(opts) {
    opts = opts || {};
    if (!opts.title) return Promise.reject(new Error('일정 제목이 없습니다.'));
    var tz = 'Asia/Seoul';
    var body = { summary: opts.title, description: opts.description || '' };
    if (opts.id && /^[0-9a-f]{32}$/.test(opts.id)) body.id = opts.id;
    if (/^RRULE:FREQ=(?:DAILY|WEEKLY;BYDAY=(?:SU|MO|TU|WE|TH|FR|SA)(?:,(?:SU|MO|TU|WE|TH|FR|SA))*)$/.test(opts.recurrence || '')) body.recurrence = [opts.recurrence];
    if (opts.red === true) body.colorId = '11';
    if (opts.alarm === true) body.reminders = { useDefault:false, overrides:[{method:'popup',minutes:0}] };
    if (opts.time) {
      var start = opts.date + 'T' + opts.time + ':00';
      var mins = opts.durationMin || 60;
      var ed = new Date(new Date(start + 'Z').getTime() + mins * 60000);
      body.start = { dateTime: start, timeZone: tz };
      body.end = { dateTime: ed.toISOString().slice(0,19), timeZone: tz };
    } else {
      var d = new Date(opts.date + 'T00:00:00Z');
      body.start = { date: opts.date };
      body.end = { date: new Date(d.getTime() + 86400000).toISOString().slice(0,10) };
    }
    return api('POST', 'https://www.googleapis.com/calendar/v3/calendars/primary/events', {
      headers: { 'Content-Type': 'application/json' },
      body: body
    }).then(function (e) {
      return { id: e.id, htmlLink: e.htmlLink || '', title: e.summary || opts.title, start: e.start };
    });
  }

  /* ---------------- YouTube 업로드 ---------------- */
  /* resumable 업로드는 Location 헤더가 필요해 fetch 대신 XHR을 사용합니다. */
  function youtubeUploadXHR(opts, onProgress) {
    opts = opts || {};
    var blob = opts.blob;
    if (!blob || !blob.size) return Promise.reject(new Error('업로드할 영상 파일이 없습니다. 쇼츠 스튜디오에서 먼저 렌더링해 주세요.'));
    var title = String(opts.title || '').trim();
    if (!title) return Promise.reject(new Error('영상 제목을 입력해 주세요.'));
    var privacy = ['public', 'unlisted', 'private'].indexOf(opts.privacy) !== -1 ? opts.privacy : 'private';
    var tok;
    try { tok = needToken(); } catch (e) { return Promise.reject(e); }

    var meta = {
      snippet: {
        title: title.slice(0, 100),
        description: String(opts.description || '').slice(0, 4900),
        tags: Array.isArray(opts.tags) ? opts.tags.slice(0, 15) : [],
        categoryId: '22'
      },
      status: { privacyStatus: privacy, selfDeclaredMadeForKids: false }
    };

    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.open('POST', 'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status');
      xhr.setRequestHeader('Authorization', 'Bearer ' + tok);
      xhr.setRequestHeader('Content-Type', 'application/json; charset=UTF-8');
      xhr.setRequestHeader('X-Upload-Content-Type', blob.type || 'video/mp4');
      xhr.setRequestHeader('X-Upload-Content-Length', String(blob.size));
      xhr.onload = function () {
        if (xhr.status < 200 || xhr.status >= 300) {
          var b = {};
          try { b = JSON.parse(xhr.responseText); } catch (e) { b = { raw: xhr.responseText }; }
          if (xhr.status === 401) clearToken();
          reject(apiError({ status: xhr.status }, b));
          return;
        }
        var loc = xhr.getResponseHeader('Location');
        if (!loc) { reject(new Error('업로드 세션 주소(Location)를 받지 못했습니다.')); return; }
        put(loc);
      };
      xhr.onerror = function () { reject(new Error('YouTube 업로드 세션을 열지 못했습니다. 네트워크를 확인해 주세요.')); };
      xhr.send(JSON.stringify(meta));

      function put(location) {
        var up = new XMLHttpRequest();
        up.open('PUT', location);
        up.setRequestHeader('Content-Type', blob.type || 'video/mp4');
        up.upload.onprogress = function (e) {
          if (e.lengthComputable && typeof onProgress === 'function') {
            onProgress(Math.round(e.loaded / e.total * 100), e.loaded, e.total);
          }
        };
        up.onload = function () {
          var b = {};
          try { b = JSON.parse(up.responseText); } catch (e) { b = { raw: up.responseText }; }
          if (up.status < 200 || up.status >= 300) {
            reject(apiError({ status: up.status }, b));
            return;
          }
          resolve({ id: b.id || '', url: b.id ? 'https://youtu.be/' + b.id : '', status: b.status || {}, title: (b.snippet && b.snippet.title) || title });
        };
        up.onerror = function () { reject(new Error('영상 업로드 중 연결이 끊겼습니다. 다시 시도해 주세요.')); };
        up.send(blob);
      }
    });
  }

  /* ---------------- Blogger ---------------- */
  function bloggerBlogs() {
    return api('GET', 'https://www.googleapis.com/blogger/v3/users/self/blogs?maxResults=20').then(function (b) {
      return (b.items || []).map(function (x) {
        return { id: x.id, name: x.name, url: x.url || '' };
      });
    });
  }

  function bloggerPublish(opts) {
    opts = opts || {};
    if (!opts.blogId) return Promise.reject(new Error('발행할 블로그를 선택해 주세요.'));
    if (!opts.title || !opts.title.trim()) return Promise.reject(new Error('글 제목을 입력해 주세요.'));
    var html = String(opts.content || '').trim()
      .split(/\n{2,}/).map(function (p) { return '<p>' + p.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>') + '</p>'; }).join('\n');
    if (!html) return Promise.reject(new Error('글 본문을 입력해 주세요.'));
    return api('POST', 'https://www.googleapis.com/blogger/v3/blogs/' + encodeURIComponent(opts.blogId) + '/posts/', {
      headers: { 'Content-Type': 'application/json' },
      body: { kind: 'blogger#post', title: opts.title.trim(), content: html }
    }).then(function (p) {
      return { id: p.id, url: p.url || '', title: p.title || opts.title };
    });
  }

  /* ---------------- 안내 ---------------- */
  function setupSteps() {
    return [
      '1. console.cloud.google.com 에서 새 프로젝트를 만듭니다. (무료)',
      '2. API 및 서비스 → 라이브러리에서 Gmail API, Google Calendar API, YouTube Data API v3, Blogger API v3, Google Drive API, Google Docs API, Google Sheets API를 사용 설정합니다.',
      '3. API 및 서비스 → OAuth 동의 화면에서 외부 사용자로 만들고, 본인 계정을 테스트 사용자로 추가합니다.',
      '4. 사용자 인증 정보 → OAuth 클라이언트 ID 만들기 → 웹 애플리케이션을 선택합니다.',
      '5. 승인된 JavaScript 원본에 ' + location.origin + ' 를 추가합니다. (끝에 / 없이)',
      '6. 발급된 클라이언트 ID(…apps.googleusercontent.com)를 아래에 붙여넣고 저장합니다.',
      '7. ‘Google로 연결’을 누르면 Google 로그인 창에서 권한을 허용합니다.'
    ];
  }

  global.ChorokiGoogle = {
    SCOPES: SCOPES,
    clientId: clientId,
    setClientId: setClientId,
    status: status,
    token: token,
    connect: connect,
    disconnect: disconnect,
    isConnected: function () { return status().connected; },
    setupSteps: setupSteps,
    gmailList: gmailList,
    calendarUpcoming: calendarUpcoming,
    calendarDay: calendarDay,
    calendarAddEvent: calendarAddEvent,
    youtubeUpload: youtubeUploadXHR,
    bloggerBlogs: bloggerBlogs,
    bloggerPublish: bloggerPublish,
    loadGIS: loadGIS
  };
})(window);
