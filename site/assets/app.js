(() => {
  'use strict';

  const cfg = window.ESG_CONFIG || {};
  const ev = cfg.event || {};
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const REQUEST_TIMEOUT_MS = 20000;

  const hasEnded = () => Date.now() > new Date(ev.end).getTime();

  // Google Calendar "template" link used as a fallback when registration fails.
  function googleCalendarUrl() {
    const fmt = (iso) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: ev.title,
      dates: `${fmt(ev.start)}/${fmt(ev.end)}`,
      details: `${ev.details || ''}\n\nGoogle Meet: ${ev.meetUrl}`,
      location: ev.meetUrl,
      ctz: 'Asia/Ho_Chi_Minh',
    });
    return `https://calendar.google.com/calendar/render?${params}`;
  }

  // ---------- Dialog markup (shared by every page) ----------
  const ICON_SIZES = { 18: 'text-[18px]', 20: 'text-[20px]' };
  const icon = (name, size = 18, extra = '') =>
    `<span class="material-symbols-outlined ${ICON_SIZES[size] || 'text-[18px]'} ${extra}" aria-hidden="true">${name}</span>`;

  const joinDialogHtml = `
  <dialog id="join-event-dialog" class="modal m-auto w-[calc(100%-32px)] max-w-md rounded-lg bg-dark-surface-container text-dark-on-surface border border-dark-outline-variant p-gutter-lg backdrop:bg-dark-scrim/75" aria-labelledby="modal-join-title" aria-describedby="modal-join-desc">
    <header class="flex items-start justify-between gap-gutter-md mb-gutter-md">
      <div class="flex flex-col gap-gutter-xs">
        <h2 id="modal-join-title" class="font-headline text-headline-sm">Tham gia Elixir.SaiGon #${ev.number}</h2>
        <p id="modal-join-desc" class="font-label text-label-sm text-dark-primary tabular-nums">${ev.meta}</p>
      </div>
      <button type="button" data-close-join aria-label="Đóng hộp thoại" class="inline-flex items-center justify-center w-9 h-9 shrink-0 rounded-full bg-dark-surface-container-high border border-dark-outline-variant hover:bg-dark-surface-container-highest">
        ${icon('close')}
      </button>
    </header>

    <form id="join-form" class="flex flex-col gap-gutter-lg" novalidate>
      <label class="flex flex-col gap-gutter-xs w-full">
        <span class="font-label text-label-lg">Email của bạn</span>
        <span class="relative flex items-center">
          ${icon('mail', 20, 'text-dark-on-surface-variant absolute left-gutter-md pointer-events-none')}
          <input id="join-email-input" name="email" type="email" required autocomplete="email" inputmode="email" maxlength="254"
            placeholder="alchemist@saigon.ex" aria-describedby="join-email-hint"
            class="w-full rounded pl-[44px] pr-gutter-md py-gutter-sm min-h-[48px] bg-dark-surface-container-lowest text-dark-on-surface placeholder:text-dark-on-surface-variant/60 border border-dark-outline-variant focus:border-dark-primary focus:ring-2 focus:ring-dark-primary/30 focus:outline-none font-body text-body-md transition-colors duration-state-change aria-[invalid=true]:border-dark-error">
        </span>
        <span id="join-email-hint" class="font-body text-body-sm text-dark-on-surface-variant" aria-live="polite">Không cần tài khoản — chỉ cần email để giữ chỗ.</span>
      </label>

      <!-- Honeypot: hidden from humans, bots tend to fill it -->
      <div class="absolute -left-[9999px] w-px h-px overflow-hidden" aria-hidden="true">
        <label>Website <input type="text" name="website" tabindex="-1" autocomplete="off"></label>
      </div>

      <footer class="flex items-center justify-end gap-gutter-sm">
        <button type="button" data-close-join class="btn-secondary px-gutter-md"><span class="font-label text-label-lg">Hủy</span></button>
        <button type="submit" id="join-submit" class="btn-primary">
          ${icon('progress_activity', 18, 'hidden animate-spin')}
          <span class="font-label text-label-lg">Giữ chỗ ngay</span>
        </button>
      </footer>
    </form>

    <div id="join-result" class="hidden flex-col gap-gutter-md" role="status" aria-live="polite">
      <div class="rounded bg-dark-surface-container-low border border-dark-outline-variant p-gutter-md flex items-start gap-gutter-sm">
        <span id="join-result-icon" class="material-symbols-outlined text-[22px] text-dark-primary" aria-hidden="true">check_circle</span>
        <div class="flex flex-col gap-gutter-xs min-w-0">
          <p id="join-result-title" class="font-title text-title-md"></p>
          <p id="join-result-text" class="font-body text-body-sm text-dark-on-surface-variant break-words"></p>
        </div>
      </div>
      <div class="flex flex-wrap justify-end gap-gutter-sm">
        <a id="join-fallback" href="#" target="_blank" rel="noopener noreferrer" class="btn-secondary hidden">
          ${icon('event')}<span class="font-label text-label-lg">Thêm vào Google Calendar</span>
        </a>
        <button type="button" id="join-retry" class="btn-secondary hidden"><span class="font-label text-label-lg">Thử lại</span></button>
        <button type="button" data-close-join class="btn-primary"><span class="font-label text-label-lg">Xong</span></button>
      </div>
    </div>
  </dialog>`;

  const navDrawerHtml = `
  <dialog id="mobile-nav-drawer" class="drawer ml-auto mr-0 my-0 h-full max-h-full max-w-xs w-full bg-dark-surface-container text-dark-on-surface border-l border-dark-outline-variant p-gutter-lg backdrop:bg-dark-scrim/75" aria-labelledby="drawer-title">
    <header class="flex items-center justify-between mb-gutter-lg">
      <h2 id="drawer-title" class="font-headline text-headline-sm">Elixir.SaiGon</h2>
      <button type="button" data-close-nav aria-label="Đóng menu" class="inline-flex items-center justify-center w-9 h-9 rounded-full bg-dark-surface-container-high border border-dark-outline-variant">${icon('close')}</button>
    </header>
    <nav class="flex flex-col gap-gutter-md" aria-label="Điều hướng di động">
      <a href="./#upcoming" data-close-nav class="font-title text-title-md text-dark-primary">Sự kiện sắp tới</a>
      <a href="./#past" data-close-nav class="font-title text-title-md">Sự kiện đã qua</a>
    </nav>
  </dialog>`;

  document.body.insertAdjacentHTML('beforeend', joinDialogHtml + navDrawerHtml);

  const $ = (id) => document.getElementById(id);
  const dialog = $('join-event-dialog');
  const drawer = $('mobile-nav-drawer');
  const form = $('join-form');
  const emailInput = $('join-email-input');
  const hint = $('join-email-hint');
  const submitBtn = $('join-submit');
  const spinner = submitBtn.querySelector('.animate-spin');
  const result = $('join-result');
  const fallback = $('join-fallback');
  const retryBtn = $('join-retry');
  const HINT_DEFAULT = hint.textContent;

  fallback.href = googleCalendarUrl();

  // Close dialogs when clicking the backdrop.
  [dialog, drawer].forEach((d) =>
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));

  document.querySelectorAll('[data-open-nav]').forEach((b) => b.addEventListener('click', () => drawer.showModal()));
  drawer.querySelectorAll('[data-close-nav]').forEach((b) => b.addEventListener('click', () => drawer.close()));
  dialog.querySelectorAll('[data-close-join]').forEach((b) => b.addEventListener('click', () => dialog.close()));

  // ---------- Modal states ----------
  function showForm() {
    form.classList.remove('hidden');
    result.classList.add('hidden');
    result.classList.remove('flex');
    setLoading(false);
    setHint(HINT_DEFAULT, false);
  }

  function showResult({ title, text, iconName = 'check_circle', error = false, offerFallback = false, offerRetry = false }) {
    form.classList.add('hidden');
    result.classList.remove('hidden');
    result.classList.add('flex');
    $('join-result-title').textContent = title;
    $('join-result-text').textContent = text;
    const ic = $('join-result-icon');
    ic.textContent = iconName;
    ic.classList.toggle('text-dark-primary', !error);
    ic.classList.toggle('text-dark-error', error);
    fallback.classList.toggle('hidden', !offerFallback);
    retryBtn.classList.toggle('hidden', !offerRetry);
  }

  function setLoading(on) {
    submitBtn.disabled = on;
    spinner.classList.toggle('hidden', !on);
    emailInput.readOnly = on;
  }

  function setHint(text, isError) {
    hint.textContent = text;
    hint.classList.toggle('text-dark-error', isError);
    hint.classList.toggle('text-dark-on-surface-variant', !isError);
    emailInput.setAttribute('aria-invalid', String(isError));
  }

  function showClosed() {
    showResult({
      title: 'Sự kiện đã kết thúc',
      text: 'Cảm ơn bạn đã quan tâm! Hẹn gặp bạn ở buổi meetup tiếp theo.',
      iconName: 'event_busy',
    });
  }

  function openJoin() {
    if (hasEnded()) showClosed(); else showForm();
    dialog.showModal();
    if (!hasEnded()) emailInput.focus();
  }

  retryBtn.addEventListener('click', () => { showForm(); emailInput.focus(); });

  document.querySelectorAll('[data-join]').forEach((b) => b.addEventListener('click', openJoin));

  // ---------- Registration ----------
  async function register(email, honeypot) {
    const mock = new URLSearchParams(location.search).get('mock');
    if (mock) {
      await new Promise((r) => setTimeout(r, 600));
      if (mock === 'error') throw new Error('mock error');
      return { ok: mock === 'added' || mock === 'already', status: mock };
    }
    if (!cfg.endpoint) throw new Error('Registration endpoint is not configured');

    const res = await fetch(cfg.endpoint, {
      method: 'POST',
      // text/plain keeps this a "simple" CORS request, which Apps Script supports.
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ email, website: honeypot }),
      redirect: 'follow',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = emailInput.value.trim();
    if (!EMAIL_RE.test(email)) {
      setHint('Email chưa hợp lệ, bạn kiểm tra lại giúp nhé.', true);
      emailInput.focus();
      return;
    }
    if (hasEnded()) { showClosed(); return; }

    setHint(HINT_DEFAULT, false);
    setLoading(true);
    try {
      const data = await register(email, form.elements.website.value);
      switch (data.status) {
        case 'added':
          showResult({
            title: 'Đã giữ chỗ thành công!',
            text: `Lời mời Google Calendar đã được gửi đến ${email}. Hẹn gặp bạn lúc 19:00 ngày 16/12!`,
          });
          break;
        case 'already':
          showResult({
            title: 'Bạn đã giữ chỗ rồi!',
            text: `${email} đã có trong danh sách khách mời. Kiểm tra lời mời trong Google Calendar hoặc hộp thư của bạn nhé.`,
          });
          break;
        case 'closed':
          showClosed();
          break;
        case 'invalid':
          setLoading(false);
          setHint('Email chưa hợp lệ, bạn kiểm tra lại giúp nhé.', true);
          emailInput.focus();
          break;
        case 'rate_limited':
        case 'busy':
          showResult({
            title: 'Hệ thống đang bận',
            text: 'Có nhiều người đăng kí cùng lúc. Bạn thử lại sau ít phút, hoặc tự thêm sự kiện vào lịch của mình.',
            iconName: 'hourglass_top', error: true, offerFallback: true, offerRetry: true,
          });
          break;
        default:
          throw new Error(`Unexpected status: ${data.status}`);
      }
    } catch (err) {
      console.error('[join]', err);
      showResult({
        title: 'Chưa giữ chỗ được',
        text: 'Đã có lỗi khi kết nối. Bạn thử lại, hoặc thêm sự kiện vào Google Calendar của mình để không bỏ lỡ.',
        iconName: 'error', error: true, offerFallback: true, offerRetry: true,
      });
    }
  });

  // ---------- Ended state ----------
  function applyEndedState() {
    if (!hasEnded()) return;
    document.querySelectorAll('[data-join]').forEach((b) => {
      b.disabled = true;
      const label = b.querySelector('[data-join-label]');
      if (label) label.textContent = 'Sự kiện đã kết thúc';
    });
    const badge = document.querySelector('[data-status-label]');
    if (badge) badge.textContent = 'Đã kết thúc';
  }
  applyEndedState();
  const msLeft = new Date(ev.end).getTime() - Date.now();
  if (msLeft > 0 && msLeft < 2 ** 31 - 1) setTimeout(applyEndedState, msLeft + 1000);

  // ---------- Social share ----------
  async function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-9999px;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }

  document.querySelectorAll('[data-copy-link]').forEach((btn) => {
    let timer = null;
    const iconEl = btn.querySelector('[data-copy-icon]');
    const labelEl = btn.querySelector('[data-copy-label]');
    const defaultLabel = labelEl ? labelEl.textContent : 'Sao chép link';
    btn.addEventListener('click', async () => {
      try {
        await copyText(btn.dataset.copyLink || location.href);
        if (iconEl) iconEl.textContent = 'check';
        if (labelEl) labelEl.textContent = 'Đã sao chép!';
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (iconEl) iconEl.textContent = 'link';
          if (labelEl) labelEl.textContent = defaultLabel;
        }, 2000);
      } catch (err) {
        console.error('[copy]', err);
      }
    });
  });

  if (typeof navigator.share === 'function') {
    const canonicalUrl = document.querySelector('link[rel="canonical"]')?.href || location.href;
    document.querySelectorAll('[data-native-share]').forEach((btn) => {
      btn.classList.remove('hidden');
      btn.classList.add('inline-flex');
      btn.addEventListener('click', () => {
        navigator.share({
          title: ev.title || document.title,
          text: ev.meta || '',
          url: canonicalUrl,
        }).catch(() => {});
      });
    });
  }
})();
