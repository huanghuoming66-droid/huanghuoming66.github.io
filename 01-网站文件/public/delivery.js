/* Support buttons demonstrate a flow; they never dial or submit anything. */
(() => {
  'use strict';
  const allowedNumbers = new Set(['12355', '12356', '120', '110']);
  document.querySelectorAll('[data-demo-support]').forEach(button => {
    button.addEventListener('click', () => {
      const number = button.dataset.demoSupport;
      if (!allowedNumbers.has(number)) return;
      const result = document.getElementById('support-' + number + '-demo');
      if (!result) return;
      result.hidden = false;
      result.textContent = 'Demo only: no call, report or alert was sent. For real help, dial ' + number + ' using your phone. 演示提示：未拨号、未提交报告、未发送警报。真实求助请使用手机自行拨打 ' + number + '。';
    });
  });
})();

