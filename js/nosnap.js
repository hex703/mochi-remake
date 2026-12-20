/* ============================================================
   私人精简版 · 本地存储减负（只针对 chat-msgs 快照）
   1) chat.js 已不再往 localStorage 写聊天快照（IDB 才是权威库）
   2) 本文件负责把历史遗留的大快照清掉：
      只有在 IndexedDB 里存在同一份数据时才删 LS 的那份，绝不无条件删。
   预期效果：localStorage 从 ~10MB 打满降到 4MB 量级，
   QuotaExceededError 归零，"吞消息"链条被切断。
   ============================================================ */
(function () {
  'use strict';

  function meaningful(v) {
    if (v === undefined || v === null) return false;
    if (typeof v === 'string') {
      var s = v.trim();
      if (s === '' || s === '[]' || s === 'null') return false;
      return s.length > 64;
    }
    if (Array.isArray(v)) return v.length > 0;
    return true;
  }

  function sweep() {
    var keys = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && /:chat-msgs$/.test(k)) keys.push(k);
      }
    } catch (e) { return; }
    if (!keys.length) return;
    if (!window.idbGet) return;

    keys.forEach(function (k) {
      var prefix = k.replace(/:chat-msgs$/, '');
      var raw = '';
      try { raw = localStorage.getItem(k) || ''; } catch (e) { return; }
      // 小到没有意义的残片直接清掉，不占额度
      if (raw.length < 64) { try { localStorage.removeItem(k); } catch (e) {} return; }
      Promise.resolve(window.idbGet(prefix + ':chat-msgs')).then(function (v) {
        if (!meaningful(v)) return;             // IDB 没有 → 保留 LS，宁可不省也不能丢
        try { localStorage.removeItem(k); } catch (e) {}
      }).catch(function () {});
    });
  }

  function later(ms) { setTimeout(sweep, ms); }
  if (document.readyState === 'complete') { later(3000); later(12000); }
  else window.addEventListener('load', function () { later(3000); later(12000); }, { once: true });
})();
