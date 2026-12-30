// 预览图切分：把长截图切成约 40 张 16:9 预览图网格（与 ltxlib 详情页同款效果）
(function () {
  var btn = null, grid = null, curImg = null;

  function isSheet(img) {
    return img && img.naturalWidth > 0 && img.naturalHeight / img.naturalWidth > 3 &&
      img.getBoundingClientRect().height > 300;
  }

  function closeGrid() {
    if (grid) { grid.remove(); grid = null; }
    if (btn) btn.textContent = '切成预览图';
  }

  function openGrid(img) {
    closeGrid();
    var W = img.naturalWidth, H = img.naturalHeight;
    var cols = 2;
    var rows = Math.max(1, Math.round(H / (W / cols * 9 / 16)));
    grid = document.createElement('div');
    grid.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#0b0b10;overflow-y:auto;padding:12px;box-sizing:border-box';
    var head = document.createElement('div');
    head.style.cssText = 'display:flex;justify-content:space-between;align-items:center;color:#fff;font:14px sans-serif;margin-bottom:10px';
    head.innerHTML = '<span>预览图 · ' + (cols * rows) + ' 张</span>';
    var close = document.createElement('button');
    close.textContent = '关闭';
    close.style.cssText = 'background:#26262f;color:#fff;border:0;border-radius:8px;padding:6px 14px;font-size:14px';
    close.onclick = closeGrid;
    head.appendChild(close);
    grid.appendChild(head);
    var wrap = document.createElement('div');
    wrap.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:6px';
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var cell = document.createElement('div');
        cell.style.cssText = 'aspect-ratio:16/9;border-radius:6px;background-repeat:no-repeat;' +
          'background-image:url("' + img.currentSrc + '");' +
          'background-size:' + (cols * 100) + '% ' + (rows * 100) + '%;' +
          'background-position:' + (cols > 1 ? c / (cols - 1) * 100 : 0) + '% ' +
          (rows > 1 ? r / (rows - 1) * 100 : 0) + '%';
        wrap.appendChild(cell);
      }
    }
    grid.appendChild(wrap);
    document.body.appendChild(grid);
    if (btn) btn.textContent = '看长图';
  }

  function ensureBtn(img) {
    curImg = img;
    if (!btn) {
      btn = document.createElement('button');
      btn.textContent = '切成预览图';
      btn.style.cssText = 'position:fixed;right:14px;bottom:22px;z-index:100000;background:#e5484d;color:#fff;border:0;border-radius:999px;padding:10px 18px;font-size:15px;box-shadow:0 4px 16px rgba(0,0,0,.4)';
      btn.onclick = function () { grid ? closeGrid() : openGrid(curImg); };
      document.body.appendChild(btn);
    }
    btn.style.display = '';
  }

  function scan() {
    var imgs = document.querySelectorAll('img');
    var found = null;
    for (var i = 0; i < imgs.length; i++) if (isSheet(imgs[i])) { found = imgs[i]; break; }
    if (found) ensureBtn(found);
    else { if (btn) btn.style.display = 'none'; closeGrid(); }
  }

  new MutationObserver(function () { setTimeout(scan, 300); })
    .observe(document.body, { childList: true, subtree: true });
  setInterval(scan, 1500);
})();
