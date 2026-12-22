(function (global) {
  var QF = global.QF, S = QF.store, U = QF.utils, esc = U.escapeHtml;
  var TYPES = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', txt: 'text/plain' };

  async function rpc(fn, params) {
    var cfg = S.getSupabaseConfig(), session = S.getSession();
    if (!cfg || !cfg.url || !cfg.anonKey) throw new Error('Chưa cấu hình Supabase.');
    var headers = { 'Content-Type': 'application/json', apikey: cfg.anonKey };
    if (cfg.anonKey.indexOf('eyJ') === 0) headers.Authorization = 'Bearer ' + cfg.anonKey;
    var res = await fetch(cfg.url.replace(/\/+$/, '') + '/rest/v1/rpc/' + fn, {
      method: 'POST', headers: headers,
      body: JSON.stringify(Object.assign({ p_token: session ? session.token : '' }, params))
    });
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok) throw new Error(data.message || 'Lỗi máy chủ (HTTP ' + res.status + ')');
    return data;
  }

  function fail(err) { QF.ui.toast(err.message, 'error'); }
  function ext(name) { return name.split('.').pop().toLowerCase(); }
  function toBlob(f) {
    var bin = atob(f.data);
    var bytes = Uint8Array.from(bin, function (c) { return c.charCodeAt(0); });
    return new Blob([bytes], { type: TYPES[ext(f.name)] || 'application/octet-stream' });
  }
  function loadScript(src) {
    return new Promise(function (ok, no) {
      if (document.querySelector('script[src="' + src + '"]')) return ok();
      var s = document.createElement('script');
      s.src = src; s.onload = ok;
      s.onerror = function () { s.remove(); no(new Error('Không tải được trình xem. Hãy tải file về.')); };
      document.head.appendChild(s);
    });
  }

  async function download(id) {
    var f = await rpc('qf_get_file', { p_id: id });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(toBlob(f)); a.download = f.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
  }

  async function view(id) {
    var f = await rpc('qf_get_file', { p_id: id }), e = ext(f.name), blob = toBlob(f), html;
    var style = ' style="width:100%;height:65vh;border:0;background:#fff;color:#000"';
    function frame(doc) { return '<iframe sandbox=""' + style + ' srcdoc="' + esc('<meta charset="utf-8"><style>body{font-family:sans-serif}td{border:1px solid #ccc;padding:4px}</style>' + doc) + '"></iframe>'; }
    if (e === 'docx') {
      await loadScript('https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.8.0/mammoth.browser.min.js');
      html = frame((await global.mammoth.convertToHtml({ arrayBuffer: await blob.arrayBuffer() })).value);
    } else if (e === 'xlsx' || e === 'xls') {
      await loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
      var wb = global.XLSX.read(await blob.arrayBuffer());
      html = frame(wb.SheetNames.map(function (n) { return '<h3>' + esc(n) + '</h3>' + global.XLSX.utils.sheet_to_html(wb.Sheets[n]); }).join(''));
    } else if (e === 'txt') {
      html = frame('<pre>' + esc(await blob.text()) + '</pre>');
    } else if (TYPES[e]) {
      var url = URL.createObjectURL(blob);
      html = e === 'pdf'
        ? '<p><a href="' + url + '" target="_blank">Mở trong tab mới</a></p><iframe src="' + url + '"' + style + '></iframe>'
        : '<img src="' + url + '" alt="">';
    } else {
      html = '<p>Loại file này không xem trực tiếp được. Hãy bấm "Tải về" để mở trên máy.</p>';
    }
    QF.ui.openModal({ title: f.name, size: 'lg', bodyHtml: html });
  }

  function render(el, isDev) {
    el.innerHTML = '<div class="container"><div class="page-header"><div><h1 class="page-title">Tin học MOS</h1>' +
      '<p class="page-subtitle">' + (isDev ? 'Tải tài liệu lên cho Học viên (tối đa 10 MB mỗi file).' : 'Xem và tải tài liệu ôn thi.') + '</p></div>' +
      '<button type="button" class="btn btn-secondary" data-act="refresh">Làm mới</button></div>' +
      (isDev ? '<div class="card" style="padding:16px;margin-bottom:16px"><input type="file" multiple accept=".doc,.docx,.xls,.xlsx,.ppt,.pptx,.pdf,.txt,.png,.jpg,.jpeg,.zip,.rar,.accdb"> <button type="button" class="btn btn-primary" data-act="upload">Tải lên</button></div>' : '') +
      '<div data-list>Đang tải...</div></div>';
    var box = el.querySelector('.container'), list = box.querySelector('[data-list]');

    async function load() {
      try {
        var files = await rpc('qf_list_files');
        list.innerHTML = files.map(function (f) {
          return '<div class="card" data-id="' + f.id + '" style="padding:14px 16px;margin-bottom:10px;display:flex;gap:10px;flex-wrap:wrap;align-items:center">' +
            '<div style="flex:1;min-width:200px;overflow-wrap:anywhere"><strong>' + esc(f.name) + '</strong><div class="text-muted">' +
            (f.size / 1048576).toFixed(2) + ' MB, đăng ngày ' + new Date(f.createdAt).toLocaleDateString('vi-VN') + '</div></div>' +
            '<button class="btn btn-secondary btn-sm" data-act="view">Xem</button><button class="btn btn-primary btn-sm" data-act="download">Tải về</button>' +
            (isDev ? '<button class="btn btn-danger btn-sm" data-act="delete">Xóa</button>' : '') + '</div>';
        }).join('') || '<p class="text-muted">' + (isDev ? 'Chưa có file. Hãy chọn file và bấm Tải lên.' : 'Chưa có tài liệu nào.') + '</p>';
      } catch (err) { list.textContent = err.message; }
    }

    async function upload(btn) {
      var input = box.querySelector('input[type=file]');
      if (!input.files.length) return fail(new Error('Bạn chưa chọn file.'));
      btn.disabled = true;
      try {
        for (var file of Array.from(input.files)) {
          if (file.size > 10485760) throw new Error(file.name + ' vượt quá 10 MB.');
          var data = await new Promise(function (ok, no) {
            var r = new FileReader();
            r.onload = function () { ok(r.result.split(',')[1] || ''); };
            r.onerror = no; r.readAsDataURL(file);
          });
          await rpc('qf_save_file', { p_name: file.name, p_size: file.size, p_data: data });
          QF.ui.toast('Đã tải lên ' + file.name, 'success');
        }
        input.value = '';
      } catch (err) { fail(err); }
      btn.disabled = false;
      load();
    }

    box.addEventListener('click', async function (ev) {
      var btn = ev.target.closest('[data-act]');
      if (!btn) return;
      var act = btn.dataset.act, row = btn.closest('[data-id]');
      if (act === 'refresh') return load();
      if (act === 'upload') return upload(btn);
      if (act === 'delete' && !global.confirm('Xóa file này?')) return;
      btn.disabled = true;
      try {
        if (act === 'view') await view(row.dataset.id);
        else if (act === 'download') await download(row.dataset.id);
        else { await rpc('qf_delete_file', { p_id: row.dataset.id }); await load(); }
      } catch (err) { fail(err); }
      btn.disabled = false;
    });

    load();
    var timer = setInterval(function () { if (!box.isConnected) clearInterval(timer); else load(); }, 30000);
  }

  QF.mos = { render: render };
})(window);
