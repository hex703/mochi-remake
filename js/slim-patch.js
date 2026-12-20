/* ============================================================
   Mochi 私人精简版补丁 v11（本地自用，不对外分发）
   ------------------------------------------------------------
   1) 开屏：输一次二级密码即永久跳过 10 步问卷
   2) 版本检查：锁死，不再弹「有新版本，刷新」打断对话
   3) 模块隐藏：交给 index.html 里的 <style id="slim-hide-modules">
      （CSS 收图标，重渲染也不会被还原；打卡天数卡保留）
      本文件只负责挡住隐藏模块的点击入口
   4) 释放 localStorage：清理与 IndexedDB 重复的超大聊天快照
   不改任何公告、署名与免责声明文本。
   ============================================================ */
(function () {
  'use strict';
  if (window.__mochiSlimPatch) return;
  window.__mochiSlimPatch = 1;
  try { document.documentElement.setAttribute('data-slim', '1'); } catch (e) {}

  var CLEAN_KEY = 'xy-home-v2:slim-ls-clean-v5';
  var AGE_KEY = 'xy-home-v2:age-confirmed';
  var FOLD_KEY = 'xy-home-v2:splash-folded';
  var CODE_KEY = 'xy-home-v2:slim-code-ok';
  var QA_SKIP_KEY = 'xy-home-v2:applock-qaskip';
  var SLIM_CODE = '990815'; // 作者提供的二级密码（暗号）：输入一次即永久跳过问卷

  // 被隐藏的模块（与 index.html 的 slim-hide-modules 保持一致，用于拦点击）
  var BLOCK_APPS = ['accounting', 'room', 'water', 'eat', 'piggy', 'pomo', 'memo-arc', 'my-arc'];
  var BLOCK_NAMES = ['记账', '存钱罐', '吃什么', '喝水', '番茄钟', '房间', '梦角档案', '我的档案'];

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }
  function log() {
    try { if (window.console && console.log) console.log.apply(console, ['[slim]'].concat([].slice.call(arguments))); } catch (e) {}
  }
  function quizPassed() {
    try { return !!(window.mochiEntryQuizPassed && window.mochiEntryQuizPassed()); } catch (e) { return false; }
  }

  /* ---------- 1. 开屏：二级密码一次跳过问卷 ---------- */
  var ageOk = !!lsGet(AGE_KEY);
  if (ageOk && lsGet(FOLD_KEY) === null) lsSet(FOLD_KEY, '1'); // 公告默认折叠

  function buildCodeMask(onOk) {
    if (document.getElementById('slim-code-mask')) return;
    var mask = document.createElement('div');
    mask.id = 'slim-code-mask';
    mask.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;padding:24px;';
    var box = document.createElement('div');
    box.style.cssText = 'width:100%;max-width:320px;background:#fff;border-radius:16px;padding:20px 18px;box-shadow:0 12px 40px rgba(0,0,0,.18);font-size:14px;color:#111;';
    box.innerHTML =
      '<div style="font-size:15px;font-weight:600;margin-bottom:6px;">输入二级密码，跳过开屏问卷</div>' +
      '<div style="font-size:12px;color:#888;line-height:1.6;margin-bottom:14px;">本机输对一次即永久记住，之后开屏直接进入。密码请勿外传。</div>' +
      '<input id="slim-code-input" type="tel" inputmode="numeric" maxlength="8" placeholder="6 位数字" ' +
      'style="width:100%;height:44px;border:1px solid #ddd;border-radius:10px;padding:0 12px;font-size:16px;letter-spacing:3px;outline:none;box-sizing:border-box;">' +
      '<div id="slim-code-tip" style="font-size:12px;color:#c0392b;height:18px;line-height:18px;margin-top:6px;"></div>' +
      '<div style="display:flex;gap:10px;margin-top:6px;">' +
      '<button id="slim-code-cancel" style="flex:1;height:42px;border:1px solid #e0e0e0;background:#f6f6f6;color:#555;border-radius:10px;font-size:14px;">去答题</button>' +
      '<button id="slim-code-ok" style="flex:1;height:42px;border:none;background:#111;color:#fff;border-radius:10px;font-size:14px;">确认</button>' +
      '</div>';
    mask.appendChild(box);
    document.body.appendChild(mask);
    var input = document.getElementById('slim-code-input');
    var tip = document.getElementById('slim-code-tip');
    try { input.focus(); } catch (e) {}
    function close() { if (mask.parentNode) mask.parentNode.removeChild(mask); }
    function submit() {
      var v = String(input.value || '').replace(/\D/g, '');
      if (v !== SLIM_CODE) { tip.textContent = '密码不对，可以再试，或点「去答题」'; input.value = ''; return; }
      lsSet(CODE_KEY, '1');
      lsSet(QA_SKIP_KEY, '1');
      try { if (window.mochiEntryQuiz && window.mochiEntryQuiz.pass) window.mochiEntryQuiz.pass(); } catch (e) {}
      var rulesOk = passEntryRules();   // 第二套 24 题入站问卷（entry-rules.js）一起放行
      close();
      onOk();
      // 如果 24 题那层已经盖在开屏上了，收不掉就重载一次（密码已存，重载会直接过）
      try {
        var sp = document.getElementById('splash');
        if (!rulesOk || (sp && sp.classList.contains('rules-open'))) setTimeout(function () { try { location.reload(); } catch (e) {} }, 260);
      } catch (e2) {}
    }
    document.getElementById('slim-code-ok').addEventListener('click', submit);
    document.getElementById('slim-code-cancel').addEventListener('click', function () { close(); onOk(false); });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
  }

  (function wrapQuizGate() {
    /* 关键修复：entry-quiz.js 一定比本补丁晚执行，直接取 window.mochiEntryQuizGate 只能拿到 undefined，
       之前的写法在这里就 return 了 —— 所以密码门控从未真正装上（表现为：开屏照旧出问卷、没有密码框）。
       现在改成：先劫持 window 上的这个属性，宿主一赋值就立刻包一层；劫持失败再轮询兜底。 */
    function makeWrapped(gate) {
      var wrapped = function (next) {
        if (quizPassed() || lsGet(CODE_KEY) === '1') { try { return gate(next); } catch (e) { return; } }
        buildCodeMask(function (ok) {
          if (ok === false) { try { gate(next); } catch (e) {} return; }
          if (typeof next === 'function') next();
        });
      };
      wrapped.__slimWrapped = 1;
      return wrapped;
    }
    var hooked = false;
    /* v9 的 bug：entry-quiz.js 其实比本补丁先执行，属性早就存在了。
       直接 defineProperty 会把已有函数抹成 undefined，导致密码框再也不弹。
       所以先接住旧值，再劫持后续赋值。 */
    var existing = window.mochiEntryQuizGate;
    var current = (typeof existing === 'function' && !existing.__slimWrapped) ? makeWrapped(existing) : existing;
    try {
      Object.defineProperty(window, 'mochiEntryQuizGate', {
        configurable: true,
        get: function () { return current; },
        set: function (v) {
          if (typeof v === 'function' && !v.__slimWrapped) current = makeWrapped(v);
          else current = v;
        }
      });
      hooked = true;
    } catch (e) { hooked = false; }
    if (hooked) return;
    var tries = 0;
    var t = setInterval(function () {
      var g = window.mochiEntryQuizGate;
      if (typeof g === 'function' && !g.__slimWrapped) { window.mochiEntryQuizGate = makeWrapped(g); clearInterval(t); return; }
      if (++tries > 240) clearInterval(t);
    }, 25);
  })();

  /* 第二套入站问卷（entry-rules.js，24 题）：这类问卷没有 window 门函数，
     只有 DOMContentLoaded 后自己 boot()，所以只能在它判定前把「已通过」写进去。 */
  function passEntryRules() {
    try {
      var t = window.__entryRulesTest;
      if (t && typeof t.pass === 'function') { t.pass(); return true; }
    } catch (e) {}
    return false;
  }
  (function autoPassRules() {
    if (lsGet(CODE_KEY) !== '1') return;   // 没授权过就别替用户放行
    if (passEntryRules()) return;
    var n = 0;
    var t = setInterval(function () {
      if (passEntryRules() || ++n > 120) clearInterval(t);
    }, 25);
  })();

  function autoEnterSplash() {
    var tries = 0;
    var timer = setInterval(function () {
      var splash = document.getElementById('splash');
      if (!splash || splash.classList.contains('hide') || tries++ > 80) { clearInterval(timer); return; }
      var box = document.getElementById('splash-box');
      if (box && box.scrollHeight - box.scrollTop - box.clientHeight > 8) {
        box.scrollTop = box.scrollHeight;
        try { box.dispatchEvent(new Event('scroll')); } catch (e) {}
      }
      var enter = document.getElementById('splash-enter');
      if (enter && !enter.hidden && !enter.classList.contains('is-disabled')) {
        try { enter.click(); } catch (e) {}
      }
      var mand = document.getElementById('splash-mandatory');
      var mandEnter = document.getElementById('splash-mandatory-enter');
      if (mand && !mand.hidden && mandEnter) {
        var mandScroll = document.getElementById('splash-mandatory-scroll');
        if (mandScroll && mandScroll.scrollHeight - mandScroll.scrollTop - mandScroll.clientHeight > 8) {
          mandScroll.scrollTop = mandScroll.scrollHeight;
          try { mandScroll.dispatchEvent(new Event('scroll')); } catch (e) {}
        }
        if (!mandEnter.classList.contains('is-disabled')) { try { mandEnter.click(); } catch (e) {} }
      }
    }, 150);
  }

  if (ageOk && (quizPassed() || lsGet(CODE_KEY) === '1')) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', autoEnterSplash, { once: true });
    else autoEnterSplash();
    setTimeout(autoEnterSplash, 1200);
  }

  /* ---------- 2. 版本检查锁死 ---------- */
  (function lockVersion() {
    var nativeFetch = window.fetch;
    if (!nativeFetch) return;
    window.fetch = function (input, init) {
      var url = '';
      try { url = typeof input === 'string' ? input : (input && input.url) || ''; } catch (e) {}
      if (url && url.indexOf('version.json') > -1) {
        var ts = Number((document.documentElement && document.documentElement.getAttribute('data-build-ts')) || 0);
        var payload = { ts: ts, info: '私人精简版 · 不再跟进更新' };
        try {
          return Promise.resolve(new Response(JSON.stringify(payload), {
            status: 200, headers: { 'Content-Type': 'application/json' }
          }));
        } catch (e) {
          return Promise.resolve({
            ok: true, status: 200,
            json: function () { return Promise.resolve(payload); },
            text: function () { return Promise.resolve(JSON.stringify(payload)); }
          });
        }
      }
      return nativeFetch.apply(this, arguments);
    };
  })();

  /* ---------- 3. 挡住被隐藏模块的点击入口（视觉由 CSS 负责） ---------- */
  function appLabel(app) {
    var n = app.querySelector ? app.querySelector('.app-name') : null;
    return n ? String(n.textContent || '').replace(/\s+/g, '') : '';
  }
  function isBlockedApp(app) {
    if (!app) return false;
    var d = String(app.getAttribute('data-app') || '');
    if (BLOCK_APPS.indexOf(d) > -1) return true;
    return BLOCK_NAMES.indexOf(appLabel(app)) > -1;
  }
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var app = t.closest('.app');
    if (app && isBlockedApp(app)) {
      e.preventDefault();
      e.stopPropagation();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    }
  }, true);

  /* ---------- 4. 释放 localStorage（只删 IDB 里已有的重复快照） ---------- */
  function cleanBigSnapshots() {
    if (lsGet(CLEAN_KEY) === '1') return;
    var keys = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && /:chat-msgs$/.test(k)) keys.push(k);
      }
    } catch (e) { return; }
    if (!keys.length) { lsSet(CLEAN_KEY, '1'); return; }

    var done = 0, pendingN = 0;
    keys.forEach(function (k) {
      var raw = '';
      try { raw = localStorage.getItem(k) || ''; } catch (e) { return; }
      if (raw.length <= 200 * 1024) return;
      var prefix = k.replace(/:chat-msgs$/, '');
      if (!window.idbGet) return;
      pendingN++;
      try {
        Promise.resolve(window.idbGet(prefix + ':chat-meta')).then(function (meta) {
          if (!meta) return;
          lsDel(k); done++;
        }).catch(function () {}).then(function () {
          if (--pendingN === 0) { lsSet(CLEAN_KEY, '1'); log('已清理重复聊天快照', done, '个'); }
        });
      } catch (e) { if (--pendingN === 0) lsSet(CLEAN_KEY, '1'); }
    });
    if (!pendingN) { lsSet(CLEAN_KEY, '1'); }
    setTimeout(function () { lsSet(CLEAN_KEY, '1'); }, 4000);
  }
  function scheduleClean() {
    if (window.requestIdleCallback) requestIdleCallback(cleanBigSnapshots, { timeout: 3000 });
    else setTimeout(cleanBigSnapshots, 2500);
  }
  if (document.readyState === 'complete') scheduleClean();
  else window.addEventListener('load', scheduleClean, { once: true });

  log('私人精简补丁 v11 已生效');
})();
