(function () {
  var ENDPOINT = 'https://lead-tracker-y5au.vercel.app/api/track';
  var COOLDOWN_MS = 30 * 60 * 1000;
  var PENDING_TTL_MS = 6000;
  var loadTime = Date.now();
  var pendingLead = null;

  var GADS_MAP = {
    CALL: 'AW-18331495058/OkN-CNjhxNgdEJLVkaVE',
    ZALO: 'AW-18331495058/dwuvCNXhxNgdEJLVkaVE',
    FORM_SOP: 'AW-18331495058/uhMDCNvhxNgdEJLVkaVE',
    FORM_WEB: 'AW-18331495058/b2s5CN7hxNgdEJLVkaVE'
  };

  function canTrack(actionType) {
    try {
      var key = 'lt_lock_' + actionType;
      var last = Number(localStorage.getItem(key) || 0);
      if (Date.now() - last < COOLDOWN_MS) return false;
      localStorage.setItem(key, String(Date.now()));
      return true;
    } catch (e) {
      return true;
    }
  }

  function getDeviceInfo() {
    var ua = navigator.userAgent || '';
    var isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
    var os = /Windows/i.test(ua) ? 'Windows'
      : /Android/i.test(ua) ? 'Android'
      : /iPhone|iPad|iPod/i.test(ua) ? 'iOS'
      : /Mac/i.test(ua) ? 'macOS' : 'Other';
    var browser = /Edg/i.test(ua) ? 'Edge'
      : /Chrome/i.test(ua) ? 'Chrome'
      : /Safari/i.test(ua) ? 'Safari'
      : /Firefox/i.test(ua) ? 'Firefox' : 'Browser';
    return {
      device_type: isMobile ? 'Mobile' : 'Desktop',
      os_browser: os + ' / ' + browser
    };
  }

  function getButtonLabel(el) {
    if (!el) return '';
    var text = (el.innerText || el.textContent || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    var id = el.id ? '#' + el.id : '';
    var cls = typeof el.className === 'string' && el.className.trim()
      ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.')
      : '';
    return [text, id + cls].filter(Boolean).join(' ');
  }

  function findPhoneInDoc(root) {
    if (!root) return '';
    var inputs = root.querySelectorAll('input[type="tel"], input[type="text"], input[type="number"]');
    for (var i = 0; i < inputs.length; i++) {
      var val = (inputs[i].value || '').trim();
      var digits = val.replace(/\D/g, '');
      if (digits.length >= 8 && digits.length <= 13) return val;
    }
    return '';
  }

  function extractFormData(root) {
    var data = {};
    if (!root) return data;
    var nameMap = {
      'select-74': 'Gói cước',
      'menu-001': 'Gói cước',
      'menu-174': 'Thanh toán',
      'menu-390': 'Phí dịch vụ',
      'text-003': 'Họ tên',
      'tel-002': 'SĐT',
      'email-001': 'Email',
      'text-004': 'Địa chỉ',
      'text-005': 'Địa chỉ',
      'cities': 'Tỉnh/TP',
      'district': 'Quận/Huyện',
      'wards': 'Phường/Xã'
    };

    var els = root.querySelectorAll('input, select, textarea');
    var checkboxVals = [];
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var type = (el.type || '').toLowerCase();
      var name = el.name || '';
      if (type === 'hidden' || type === 'submit' || type === 'button' || name.indexOf('_wpcf7') === 0 || name === 'pum_form_popup_id') continue;

      if (type === 'checkbox') {
        if (el.checked) {
          var lbl = el.closest('label');
          var txt = lbl ? (lbl.innerText || '').trim() : (el.value || '');
          if (txt && txt !== 'on') checkboxVals.push(txt);
        }
        continue;
      }

      if (type === 'radio') {
        if (!el.checked) continue;
      }

      var val = '';
      if (el.tagName === 'SELECT') {
        var opt = el.options && el.selectedIndex >= 0 ? el.options[el.selectedIndex] : null;
        val = opt ? (opt.text || opt.value || '').trim() : '';
        if (val.indexOf('Vui lòng chọn') !== -1) val = '';
      } else {
        val = (el.value || '').trim();
      }
      if (!val) continue;

      var ph = (el.placeholder || '').normalize ? el.placeholder.normalize('NFC').trim() : (el.placeholder || '').trim();
      var key = nameMap[name] || (ph ? ph.replace(/^VD:\s*/i, '') : '') || name || ('Trường ' + (i + 1));
      if (/nguyễn văn a/i.test(key)) key = 'Họ tên';
      if (/0912345678/i.test(key)) key = 'SĐT';
      if (/vidu@mail/i.test(key)) key = 'Email';
      if (/nhập địa chỉ/i.test(key)) key = 'Địa chỉ';

      data[key] = val.slice(0, 200);
    }
    if (checkboxVals.length > 0) {
      data['Dịch vụ'] = checkboxVals.join(', ').slice(0, 300);
    }
    return data;
  }

  function sendPayload(actionType, targetValue, el, timeOnPage, isBot, formData) {
    var params = new URLSearchParams(window.location.search);
    var dev = getDeviceInfo();

    var bodyStr = JSON.stringify({
      action_type: actionType,
      target_value: targetValue || '',
      page_url: window.location.pathname + window.location.search,
      button_label: getButtonLabel(el),
      device_type: dev.device_type,
      os_browser: dev.os_browser,
      referrer: document.referrer || 'Direct',
      utm_source: params.get('utm_source') || '',
      utm_medium: params.get('utm_medium') || '',
      utm_campaign: params.get('utm_campaign') || '',
      gclid: params.get('gclid') || '',
      time_on_page: timeOnPage,
      status: isBot ? 'NGHI_NGO_BOT' : 'HOP_LE',
      form_data: formData || {}
    });

    var sent = false;
    try {
      if (navigator.sendBeacon) {
        sent = navigator.sendBeacon(ENDPOINT, bodyStr);
      }
    } catch (e) {}

    if (!sent) {
      try {
        fetch(ENDPOINT, {
          method: 'POST',
          mode: 'cors',
          keepalive: true,
          headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
          body: bodyStr
        });
      } catch (e) {}
    }
  }

  function sendLead(actionType, targetValue, el, formData) {
    if (!canTrack(actionType)) return;

    var timeOnPage = Math.round((Date.now() - loadTime) / 1000);
    var isBot = timeOnPage < 2;

    if (!isBot && GADS_MAP[actionType] && typeof window.gtag === 'function') {
      try {
        window.gtag('event', 'conversion', {
          send_to: GADS_MAP[actionType],
          value: 1.0,
          currency: 'VND',
          transport_type: 'beacon'
        });
      } catch (e) {}
    }

    sendPayload(actionType, targetValue, el, timeOnPage, isBot, formData);
  }

  // Ghi nhận IP khách mới vào trang (1 lần / phiên truy cập)
  try {
    if (!sessionStorage.getItem('lt_pv_sent')) {
      sessionStorage.setItem('lt_pv_sent', '1');
      sendPayload('PAGE_VIEW', document.title ? document.title.slice(0, 80) : 'Truy cập trang', null, 0, false);
    }
  } catch (e) {}

  var blurTimer = null;

  function flushPendingLead() {
    if (blurTimer) {
      clearTimeout(blurTimer);
      blurTimer = null;
    }
    if (!pendingLead) return;
    var item = pendingLead;
    pendingLead = null;
    if (Date.now() - item.ts <= PENDING_TTL_MS) {
      sendLead(item.actionType, item.targetValue, item.el);
    }
  }

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') flushPendingLead();
  }, true);

  window.addEventListener('pagehide', flushPendingLead, true);

  // iOS CallKit / Dynamic Island khi bấm Gọi có thể chỉ bắn blur mà không ẩn Safari
  window.addEventListener('blur', function () {
    if (!pendingLead || pendingLead.actionType !== 'CALL') return;
    if (blurTimer) clearTimeout(blurTimer);
    blurTimer = setTimeout(function () {
      flushPendingLead();
    }, 1500);
  }, true);

  window.addEventListener('focus', function () {
    if (blurTimer) {
      clearTimeout(blurTimer);
      blurTimer = null;
    }
  }, true);

  document.addEventListener('click', function (e) {
    var link = e.target.closest('a[href^="tel:"], a[href*="zalo.me"]');
    if (!link) {
      var box = e.target.closest('.btn-phone, .btn-zalo');
      if (box) link = box.querySelector('a');
    }
    if (!link) return;

    var href = link.getAttribute('href') || '';
    if (href.indexOf('tel:') === 0) {
      pendingLead = { actionType: 'CALL', targetValue: href.replace('tel:', '').trim(), el: link, ts: Date.now() };
    } else if (href.indexOf('zalo.me') !== -1) {
      pendingLead = { actionType: 'ZALO', targetValue: href, el: link, ts: Date.now() };
    }
  }, true);

  function onCf7Done(e) {
    var form = e.target;
    if (!form) return;
    sendLead('FORM_WEB', findPhoneInDoc(form) || form.getAttribute('action') || 'Form Đăng Ký', form, extractFormData(form));
  }

  document.addEventListener('wpcf7mailsent', onCf7Done, false);
  document.addEventListener('wpcf7mailfailed', onCf7Done, false);

  document.addEventListener('submit', function (e) {
    var form = e.target;
    if (!form || form.tagName !== 'FORM') return;
    if (form.classList.contains('searchform') || form.classList.contains('wpcf7-form')) return;
    sendLead('FORM_WEB', findPhoneInDoc(form) || form.id || 'Form', form, extractFormData(form));
  }, true);

  function hookSopIframes() {
    var sopFrames = document.querySelectorAll('#livechat-sop iframe');
    for (var i = 0; i < sopFrames.length; i++) {
      try {
        var doc = sopFrames[i].contentDocument || sopFrames[i].contentWindow.document;
        if (!doc || doc._ltHooked) continue;
        doc._ltHooked = true;

        (function (d) {
          d.addEventListener('submit', function (e) {
            var phone = findPhoneInDoc(d);
            if (phone) sendLead('FORM_SOP', phone, e.target, extractFormData(d));
          }, true);

          d.addEventListener('click', function (e) {
            var btn = e.target.closest('button');
            if (!btn) return;
            var phone = findPhoneInDoc(d);
            if (phone) sendLead('FORM_SOP', phone, btn, extractFormData(d));
          }, true);
        })(doc);
      } catch (err) {}
    }
  }
  setInterval(hookSopIframes, 800);
})();
