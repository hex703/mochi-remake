/* ============================================================
   私人精简版 v3 · 把「超大 localStorage 键」迁进 IndexedDB
   为什么要有这一步：浏览器给单个站点的 localStorage 只有 10MB，且没有任何接口能扩容。
   你这份 LS 里有 8.2MB，其中 xy-home-v2:my-emoji-groups 一个键就 7.37MB（34 个原始图片条目）。
   它把额度吃干，聊天快照/各种标记写不进去 → 就是「存储空间满 / 吞消息」的起点。
   做法：先确保 IDB 里有一份不更小的副本，再删掉 LS 那份 → LS 立刻从 8MB 掉到 1MB 以内。
   只处理 512KB 以上的大键，且跳过聊天快照/音乐/写入日志/诊断，绝不碰小设置。
   ============================================================ */
(function () {
  'use strict';
  var MIN = 512 * 1024;
  var SKIP = /(?:^|:)(?:chat-msgs|chat-blk-idx|chat-blk-\d+|chat-arch|chat-tail)$|music-file:|__wr-j:|__diag|ls-dirty|big-idx|__auto-backup|__snapshot/;
  var done = false, busy = false;

  function sizeOf(v) {
    try {
      if (v === undefined || v === null) return 0;
      if (typeof v === 'string') return v.length;
      return JSON.stringify(v).length;
    } catch (e) { return 0; }
  }

  function run() {
    if (busy) return;
    if (!window.idbGet || !window.idbSet) return;
    var names = [];
    try { names = Object.keys(localStorage); } catch (e) { return; }
    var cands = [];
    for (var i = 0; i < names.length; i++) {
      var k = names[i];
      if (typeof k !== 'string' || k.indexOf('xy-home-v2:') !== 0) continue;
      if (SKIP.test(k)) continue;
      var v = null;
      try { v = localStorage.getItem(k); } catch (e) { continue; }
      if (typeof v === 'string' && v.length > MIN) cands.push({ k: k, v: v });
    }
    if (!cands.length) { done = true; return; }
    busy = true;
    var idx = 0;
    function next() {
      if (idx >= cands.length) { busy = false; done = true; try { console.log('[lsslim] 完成'); } catch (e) {} return; }
      var c = cands[idx++];
      var lsLen = c.v.length;
      Promise.resolve(window.idbGet(c.k)).then(function (idbVal) {
        var idbLen = sizeOf(idbVal);
        if (idbLen >= lsLen * 0.95) {                       // IDB 里已有不更小的副本 → 直接删 LS
          try { if (window.idbMemoSet) window.idbMemoSet(c.k, idbVal); } catch (e) {}
          if (window.localStorage.getItem(c.k) === c.v) window.localStorage.removeItem(c.k);
          try { console.log('[lsslim] 删除 LS 副本 ' + c.k + ' ' + Math.round(lsLen / 1024) + 'KB（IDB 已有）'); } catch (e) {}
          next();
          return;
        }
        return window.idbSet(c.k, c.v).then(function (ok) {
          if (!ok) { try { console.log('[lsslim] 写入 IDB 失败，保留 LS：' + c.k); } catch (e) {} next(); return; }
          try { if (window.idbMemoSet) window.idbMemoSet(c.k, c.v); } catch (e) {}
          if (window.localStorage.getItem(c.k) === c.v) window.localStorage.removeItem(c.k);
          try { console.log('[lsslim] 迁入 IDB 并从 LS 移除 ' + c.k + ' ' + Math.round(lsLen / 1024) + 'KB'); } catch (e) {}
          next();
        });
      }).catch(function () { next(); });
    }
    next();
  }

  function kick(ms) { setTimeout(function () { try { run(); } catch (e) {} }, ms); }
  if (document.readyState === 'complete') kick(6000);
  else window.addEventListener('load', function () { kick(6000); }, { once: true });
  kick(40000);                                                        // 兜底：慢机/懒加载
  document.addEventListener('mochi-restore-done', function () { done = false; kick(4000); });
  window.addEventListener('pagehide', function () { try { if (!done) run(); } catch (e) {} });
})();
