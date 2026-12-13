/* ============================================================
   私人精简版：开屏「有新版请刷新」弹窗已停用（原 update-remind.js）
   原因：私人部署由本人在 Cloudflare 手动覆盖上传，何时更新自己清楚；
   而这段强提醒是按「本页构建号」硬判定的，只要判定为本页是旧包，
   每次点「点击刷新」重载回来还是同一包 → 无限重复弹，且必须点
   「暂不刷新」才能进。私人版不需要它，直接留空实现。
   保留同名接口，避免其它脚本的调用/自检报错。
   ============================================================ */
(function () {
  'use strict';
  window.mochiUpdateRemindShow = function () { return false; };
  window.__updateRemindReady = true;
  try { if (window.__mochiLoaded) window.__mochiLoaded.push("update-remind.js"); } catch (e) {}
})();
