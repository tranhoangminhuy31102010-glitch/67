(function (global) {
  var QF = global.QuizFlow, S = QF.store, U = QF.utils, esc = U.escapeHtml;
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
    var title = isDev ? 'MOS Workspace' : 'Trung tâm ôn luyện MOS';
    var subtitle = isDev
      ? 'Quản lý tài liệu và học liệu MOS dành riêng cho học viên.'
      : 'Không gian tài liệu MOS độc lập — tách biệt hoàn toàn với các bài trắc nghiệm thông thường.';
    el.innerHTML =
      '<section class="mos-page ' + (isDev ? 'mos-page-dev' : 'mos-page-student') + '">' +
        '<header class="mos-hero">' +
          '<div class="mos-hero-copy">' +
            '<div class="mos-eyebrow"><span class="mos-eyebrow-dot"></span> QUIZFLOW · MICROSOFT OFFICE SPECIALIST</div>' +
            '<h1>' + title + '</h1><p>' + subtitle + '</p>' +
            '<div class="mos-hero-tags"><span>Word</span><span>Excel</span><span>PowerPoint</span><span>Microsoft 365</span></div>' +
          '</div>' +
          '<div class="mos-hero-mark" aria-hidden="true"><div class="mos-mark-ring"></div><div class="mos-mark-core">MOS</div><span class="mos-mark-caption">CERTIFICATION</span></div>' +
        '</header>' +
        '<div class="mos-section-head"><div><div class="mos-kicker">MOS RESOURCE CENTER</div><h2>' + (isDev ? 'Quản lý học liệu' : 'Kho tài liệu ôn thi') + '</h2><p>' + (isDev ? 'Tải lên, cập nhật và quản lý tài liệu dùng chung.' : 'Tìm kiếm, xem trước và tải tài liệu phục vụ quá trình ôn thi.') + '</p></div>' +
          '<button type="button" class="btn btn-secondary" data-act="refresh">↻ Làm mới</button></div>' +
        (isDev
          ? '<section class="mos-upload-panel"><div class="mos-upload-icon">↑</div><div class="mos-upload-copy"><strong>Thêm tài liệu MOS mới</strong><span>Chọn nhiều tệp cùng lúc · Tối đa 10 MB mỗi tệp</span><div class="mos-selected-files" data-selected>Chưa chọn tệp nào.</div></div><label class="mos-file-picker"><input type="file" multiple data-file-input accept=".doc,.docx,.xls,.xlsx,.ppt,.pptx,.pdf,.txt,.png,.jpg,.jpeg,.zip,.rar,.accdb"><span>Chọn tệp</span></label><button type="button" class="btn btn-dev" data-act="upload">Tải lên tài liệu</button></section>'
          : '<div class="mos-student-note"><span class="mos-note-icon">✦</span><span><strong>Lộ trình ôn tập MOS</strong> — Chọn tài liệu theo ứng dụng Office, xem trước nội dung rồi tải về để luyện tập.</span></div>') +
        '<div class="mos-toolbar"><div class="mos-search"><span>⌕</span><input type="search" data-search placeholder="Tìm tên tài liệu..." aria-label="Tìm tài liệu MOS"></div><div class="mos-file-count" data-count>Đang tải tài liệu...</div></div>' +
        '<div class="mos-file-grid" data-list><div class="mos-loading"><span class="mos-spinner"></span> Đang tải thư viện MOS...</div></div>' +
        '<footer class="mos-footer"><span>QUIZFLOW MOS</span><span>Không gian học liệu chuyên biệt</span></footer>' +
      '</section>';

    var box = el.querySelector('.mos-page'), list = box.querySelector('[data-list]');
    var search = box.querySelector('[data-search]'), allFiles = [];
    function fileKind(name) {
      var e = ext(name);
      if (['doc','docx'].indexOf(e) >= 0) return { label:'WORD', cls:'word', icon:'W' };
      if (['xls','xlsx'].indexOf(e) >= 0) return { label:'EXCEL', cls:'excel', icon:'X' };
      if (['ppt','pptx'].indexOf(e) >= 0) return { label:'POWERPOINT', cls:'powerpoint', icon:'P' };
      if (e === 'pdf') return { label:'PDF', cls:'pdf', icon:'PDF' };
      if (['png','jpg','jpeg'].indexOf(e) >= 0) return { label:'HÌNH ẢNH', cls:'image', icon:'IMG' };
      return { label:e.toUpperCase() || 'FILE', cls:'other', icon:'↗' };
    }
    function renderFiles() {
      var q = (search.value || '').trim().toLowerCase();
      var files = allFiles.filter(function(f){ return f.name.toLowerCase().indexOf(q) >= 0; });
      box.querySelector('[data-count]').textContent = files.length + ' / ' + allFiles.length + ' tài liệu';
      list.innerHTML = files.map(function(f) {
        var k = fileKind(f.name);
        return '<article class="mos-file-card" data-id="' + esc(String(f.id)) + '">' +
          '<div class="mos-file-top"><div class="mos-file-type ' + k.cls + '">' + k.icon + '</div><span class="mos-file-label ' + k.cls + '">' + k.label + '</span></div>' +
          '<h3 title="' + esc(f.name) + '">' + esc(f.name) + '</h3>' +
          '<div class="mos-file-meta"><span>' + (f.size / 1048576).toFixed(2) + ' MB</span><span>·</span><span>' + new Date(f.createdAt).toLocaleDateString('vi-VN') + '</span></div>' +
          '<div class="mos-file-actions"><button type="button" class="btn btn-secondary btn-sm" data-act="view">Xem trước</button><button type="button" class="btn btn-primary btn-sm" data-act="download">Tải xuống</button>' +
          (isDev ? '<button type="button" class="btn btn-danger btn-sm" data-act="delete" title="Xóa tài liệu">Xóa</button>' : '') + '</div>' +
        '</article>';
      }).join('') || '<div class="mos-empty"><div class="mos-empty-symbol">⌕</div><strong>' + (q ? 'Không tìm thấy tài liệu phù hợp' : (isDev ? 'Thư viện đang trống' : 'Chưa có tài liệu MOS')) + '</strong><p>' + (q ? 'Thử một từ khóa khác.' : (isDev ? 'Tải lên tài liệu đầu tiên để học viên có thể truy cập.' : 'Tài liệu ôn thi sẽ xuất hiện tại đây khi được đăng tải.')) + '</p></div>';
    }
    async function load() {
      list.innerHTML = '<div class="mos-loading"><span class="mos-spinner"></span> Đang đồng bộ thư viện...</div>';
      try { allFiles = await rpc('qf_list_files'); renderFiles(); }
      catch (err) { list.innerHTML = '<div class="mos-empty"><strong>Không thể tải thư viện MOS</strong><p>' + esc(err.message) + '</p><button class="btn btn-secondary btn-sm" data-act="refresh">Thử lại</button></div>'; }
    }
    var fileInput = box.querySelector('[data-file-input]');
    var selectedBox = box.querySelector('[data-selected]');
    function formatSize(bytes) {
      return bytes < 1048576 ? (bytes / 1024).toFixed(0) + ' KB' : (bytes / 1048576).toFixed(2) + ' MB';
    }
    function showSelectedFiles() {
      var files = Array.from(fileInput.files || []);
      if (!files.length) {
        selectedBox.textContent = 'Chưa chọn tệp nào.';
        selectedBox.classList.remove('has-files');
        return;
      }
      selectedBox.classList.add('has-files');
      selectedBox.innerHTML = '<strong>' + files.length + ' tệp đã chọn</strong><ul>' +
        files.map(function(f) { return '<li><span title="' + esc(f.name) + '">' + esc(f.name) + '</span><small>' + formatSize(f.size) + '</small></li>'; }).join('') +
        '</ul>';
    }
    if (fileInput) fileInput.addEventListener('change', showSelectedFiles);

    async function upload(btn) {
      var input = fileInput;
      var files = Array.from(input.files || []);
      if (!files.length) return fail(new Error('Bạn chưa chọn tài liệu. Hãy bấm “Chọn tệp” trước.'));
      var oversized = files.find(function(f) { return f.size > 10485760; });
      if (oversized) return fail(new Error(oversized.name + ' vượt quá giới hạn 10 MB.'));
      btn.disabled = true;
      var succeeded = 0;
      try {
        for (var i = 0; i < files.length; i++) {
          var file = files[i];
          btn.textContent = 'Đang tải ' + (i + 1) + '/' + files.length + '...';
          selectedBox.innerHTML = '<strong>Đang tải lên ' + (i + 1) + '/' + files.length + '</strong><span>' + esc(file.name) + '</span>';
          var data = await new Promise(function(ok, no) {
            var reader = new FileReader();
            reader.onload = function() { ok(String(reader.result).split(',')[1] || ''); };
            reader.onerror = function() { no(new Error('Không đọc được tệp ' + file.name + '.')); };
            reader.readAsDataURL(file);
          });
          await rpc('qf_save_file', { p_name:file.name, p_size:file.size, p_data:data });
          succeeded++;
        }
        QF.ui.toast('Đã tải lên thành công ' + succeeded + '/' + files.length + ' tệp.', 'success');
        input.value = '';
        showSelectedFiles();
      } catch(err) {
        fail(err);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Tải lên tài liệu';
        await load();
      }
    }
    search.addEventListener('input', renderFiles);
    box.addEventListener('click', async function(ev) {
      var btn = ev.target.closest('[data-act]'); if (!btn) return;
      var act = btn.dataset.act, row = btn.closest('[data-id]');
      if (act === 'refresh') return load();
      if (act === 'upload') return upload(btn);
      if (!row) return;
      if (act === 'delete' && !global.confirm('Bạn có chắc muốn xóa tài liệu này?')) return;
      btn.disabled = true;
      try {
        if (act === 'view') await view(row.dataset.id);
        else if (act === 'download') await download(row.dataset.id);
        else if (act === 'delete') { await rpc('qf_delete_file', { p_id:row.dataset.id }); QF.ui.toast('Đã xóa tài liệu.', 'success'); await load(); }
      } catch(err) { fail(err); }
      btn.disabled = false;
    });
    load();
    var timer = setInterval(function(){ if (!box.isConnected) clearInterval(timer); else load(); }, 30000);
  }

  QF.mos = { render: render };
})(window);
