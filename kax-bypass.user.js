// ==UserScript==
// @name         KAX BYPASS [KX] — Trigon and Aurora Bypass
// @namespace    Scripter [KAX Bypass]
// @version      1.0
// @description  Skips sponsor/offer/adblock flow on Trigon and Aurora. Calls the APIs directly.
// @match        *://key.trigonevo.com/*
// @match        *://mobile.aurorahub.dev/Keysys.php*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(async () => {
    'use strict';

    const IS_TRIGON = /key\.trigonevo\.com$/.test(location.hostname);
    const IS_AURORA = /mobile\.aurorahub\.dev$/.test(location.hostname);
    if (!IS_TRIGON && !IS_AURORA) return;

    const SITE         = IS_TRIGON ? 'TRIGON' : 'AURORA';
    const COLOR        = IS_TRIGON ? '#7fe0b0' : '#a9a6ff';
    const STORAGE_KEY  = IS_TRIGON ? 'kx:trigon' : 'kx:aurora';
    const TRIGON_API   = 'https://api.trigonevo.com/v1';
    const log = (...a) => console.log(`%c[KX:${SITE}]`, `color:${COLOR};font-weight:bold`, ...a);

    // ---------- 1. block ad-network scripts ----------
    const BLOCK_SRC = IS_TRIGON ? [
        /googlesyndication\.com/i, /doubleclick\.net/i, /adsbygoogle/i,
        /google-analytics\.com/i, /googletagmanager\.com/i,
        /cloudflareinsights\.com/i, /static\.hotjar\.com/i,
        /\/prebid\.js/i, /\/dfp\.js/i, /\/adserver\.js/i, /\/admanager\.js/i, /\/gpt\.js/i,
    ] : [
        /dl\.zentrova\.dev/i,
        /\/assets\/sponsor\.js/i,
    ];
    const blocked = (src) => src && BLOCK_SRC.some(r => r.test(src));

    // JS-created <script> elements
    const _create = Document.prototype.createElement;
    Document.prototype.createElement = function (tag, ...rest) {
        const el = _create.call(this, tag, ...rest);
        if (String(tag).toLowerCase() === 'script') {
            const _set = el.setAttribute.bind(el);
            el.setAttribute = function (name, value) {
                if (name === 'src' && blocked(value)) { log('blocked', value); return; }
                return _set(name, value);
            };
        }
        return el;
    };

    // HTML-parsed <script> elements (Aurora's zentrova tag is in HTML)
    const killParsed = (node) => {
        if (node.nodeType === 1) {
            if (node.tagName === 'SCRIPT' && blocked(node.src)) {
                log('blocked (parsed)', node.src);
                node.type = 'javascript/blocked';
                node.remove();
                return;
            }
            if (node.querySelectorAll) node.querySelectorAll('script[src]').forEach(killParsed);
        }
    };
    new MutationObserver((muts) => {
        for (const m of muts) for (const n of m.addedNodes) killParsed(n);
    }).observe(document.documentElement || document, { childList: true, subtree: true });

    // ---------- 2. site-specific cleanup ----------
    if (IS_TRIGON) {
        const killAdblockModal = () => {
            document.querySelectorAll('.kab').forEach(e => e.remove());
            if (document.body) document.body.style.overflow = '';
        };
        new MutationObserver(killAdblockModal)
            .observe(document.documentElement, { childList: true, subtree: true });
    } else {
        const hideAd = () => {
            document.querySelectorAll('.sponsor-card, #key-offer, .key-banner-ad').forEach(e => {
                if (e) e.style.display = 'none';
            });
        };
        new MutationObserver(hideAd)
            .observe(document.documentElement, { childList: true, subtree: true });
    }

    // ---------- 3. overlay ----------
    const HOST_ID = '__kx_' + (IS_TRIGON ? 'trigon' : 'aurora') + '__';
    function buildOverlay(title) {
        if (document.getElementById(HOST_ID)) return null;
        const host = document.createElement('div');
        host.id = HOST_ID;
        host.setAttribute('popover', 'manual');
        host.style.cssText =
            'all:initial;position:fixed;inset:auto;top:16px;right:16px;left:auto;bottom:auto;' +
            'margin:0;padding:0;border:0;background:transparent;overflow:visible;' +
            'width:auto;height:auto;z-index:2147483647;';
        const root = host.attachShadow({ mode: 'open' });
        root.innerHTML = `
            <style>
                :host { all: initial; }
                .panel {
                    width: 400px; max-width: calc(100vw - 32px);
                    background: #0b0e20; color: #e8ecff;
                    border: 1px solid rgba(169,166,255,.35);
                    border-radius: 14px;
                    box-shadow: 0 20px 60px rgba(0,0,0,.65);
                    overflow: hidden;
                    font-family: ui-monospace, Menlo, Consolas, monospace;
                }
                .hdr {
                    padding: 10px 12px; background: #0e1424;
                    border-bottom: 1px solid rgba(255,255,255,.08);
                    display: flex; align-items: center; gap: 8px;
                    font-size: 12px; font-weight: 700; letter-spacing: .04em;
                }
                .dot { width: 8px; height: 8px; border-radius: 50%; background: #ff5c5c; transition: background .2s; }
                .dot.ok { background: #7fe0b0; }
                .spacer { flex: 1; }
                .x { background: transparent; color: #9aa4c7; border: 0; cursor: pointer; font-size: 14px; padding: 2px 6px; border-radius: 4px; }
                .x:hover { background: rgba(255,255,255,.08); color: #fff; }
                .body { padding: 12px; display: flex; flex-direction: column; gap: 10px; }
                .status { font-size: 12px; color: #a9b2cc; min-height: 16px; }
                .key {
                    font: 600 18px/1.35 ui-monospace, Menlo, monospace;
                    letter-spacing: .04em; color: #e8ecff;
                    background: rgba(3,6,16,.55);
                    border: 1px solid rgba(190,205,255,.09);
                    border-radius: 10px; padding: 12px;
                    user-select: all; -webkit-user-select: all;
                    word-break: break-all; display: none;
                }
                .key.show { display: block; }
                .expires { font-size: 11px; color: #6f7894; min-height: 14px; }
                .row { display: flex; gap: 8px; }
                .btn {
                    flex: 1; padding: 9px 10px; border-radius: 8px;
                    border: 1px solid rgba(169,166,255,.5);
                    background: #a9a6ff; color: #15143a;
                    font: 700 12px/1 ui-monospace, Menlo, monospace;
                    cursor: pointer; transition: background .15s, transform .1s;
                }
                .btn:active:not(:disabled) { transform: scale(.98); }
                .btn:disabled { opacity: .45; cursor: default; }
                .btn.ghost { background: transparent; color: #b9c2e6; border-color: rgba(255,255,255,.15); }
                .btn.copied { background: #7fe0b0; color: #0b2018; }
                .progress {
                    height: 4px; border-radius: 2px;
                    background: rgba(255,255,255,.06); overflow: hidden; display: none;
                }
                .progress.show { display: block; }
                .progress > i { display: block; height: 100%; width: 0%; background: #a9a6ff; transition: width .15s linear; }
            </style>
            <div class="panel">
                <div class="hdr">
                    <span class="dot"></span>
                    <span>${title}</span>
                    <span class="spacer"></span>
                    <button class="x" data-act="close">×</button>
                </div>
                <div class="body">
                    <div class="status">starting…</div>
                    <div class="progress"><i></i></div>
                    <div class="key"></div>
                    <div class="expires"></div>
                    <div class="row">
                        <button class="btn" data-act="copy" disabled>Copy key</button>
                        <button class="btn ghost" data-act="new" disabled>New key</button>
                    </div>
                </div>
            </div>
        `;
        document.documentElement.appendChild(host);
        try { host.showPopover(); } catch {}
        if (!('showPopover' in HTMLElement.prototype) || !host.matches(':popover-open')) {
            new MutationObserver(() => {
                if (document.body && document.body.lastElementChild !== host) document.body.appendChild(host);
            }).observe(document.body, { childList: true });
        }

        const q = (s) => root.querySelector(s);
        const statusEl = q('.status'), keyEl = q('.key'), expEl = q('.expires');
        const dot = q('.dot'), copyBtn = q('[data-act="copy"]');
        const newBtn = q('[data-act="new"]'), closeBtn = q('[data-act="close"]');
        const prog = q('.progress'), progBar = q('.progress > i');

        let currentKey = null, expTimer = 0;

        function setStatus(text, ok) { statusEl.textContent = text; dot.classList.toggle('ok', !!ok); }
        function setProgress(pct) {
            if (pct == null) { prog.classList.remove('show'); return; }
            prog.classList.add('show');
            progBar.style.width = Math.max(0, Math.min(100, pct * 100)) + '%';
        }
        function setKey(key, expiresAt) {
            currentKey = key;
            keyEl.textContent = key;
            keyEl.classList.add('show');
            copyBtn.disabled = false;
            newBtn.disabled = false;
            clearInterval(expTimer);

            let expMs = null;
            if (expiresAt != null) {
                if (typeof expiresAt === 'number') expMs = expiresAt < 1e12 ? expiresAt * 1000 : expiresAt;
                else { const p = Date.parse(expiresAt); if (!isNaN(p)) expMs = p; }
            }
            if (expMs) {
                const tick = () => {
                    const ms = expMs - Date.now();
                    if (ms <= 0) { expEl.textContent = 'expired'; return; }
                    const h = Math.floor(ms / 3600000);
                    const m = Math.floor((ms % 3600000) / 60000);
                    expEl.textContent = `expires in ${h}h ${m}m`;
                };
                tick();
                expTimer = setInterval(tick, 30000);
            } else {
                expEl.textContent = 'never expires';
            }
            try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ key, expiresAt })); } catch {}
        }
        function resetKey() {
            currentKey = null;
            keyEl.textContent = '';
            keyEl.classList.remove('show');
            expEl.textContent = '';
            copyBtn.disabled = true;
            copyBtn.textContent = 'Copy key';
            copyBtn.classList.remove('copied');
        }

        copyBtn.addEventListener('click', async () => {
            if (!currentKey) return;
            try {
                await navigator.clipboard.writeText(currentKey);
                copyBtn.textContent = 'Copied ✓';
                copyBtn.classList.add('copied');
                setTimeout(() => {
                    copyBtn.textContent = 'Copy key';
                    copyBtn.classList.remove('copied');
                }, 1400);
            } catch { copyBtn.textContent = 'Copy failed'; }
        });
        closeBtn.addEventListener('click', () => host.remove());

        return { setStatus, setProgress, setKey, resetKey, newBtn };
    }

    // ---------- 4. Trigon flow (unchanged from your original) ----------
    async function apiTrigon(method, path, body) {
        const res = await fetch(TRIGON_API + path, {
            method, cache: 'no-store',
            headers: body ? { 'Content-Type': 'application/json' } : {},
            body: body ? JSON.stringify(body) : undefined,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            const e = new Error(data.error || 'HTTP ' + res.status);
            e.status = res.status; e.data = data; throw e;
        }
        return data;
    }

    async function getKeyTrigon(ui) {
        ui.resetKey();
        ui.setStatus('requesting ticket…');
        ui.setProgress(0);
        let ticket, wait;
        try {
            const r = await apiTrigon('POST', '/key/start');
            ticket = r.ticket;
            wait = Math.max(1, r.wait || 5);
            log('ticket', ticket, 'wait', wait);
        } catch (e) {
            ui.setStatus('start failed: ' + e.message);
            ui.setProgress(null);
            throw e;
        }
        const end = Date.now() + wait * 1000;
        while (Date.now() < end) {
            const remaining = (end - Date.now()) / 1000;
            ui.setStatus(`waiting ${remaining.toFixed(1)}s…`);
            ui.setProgress(1 - remaining / wait);
            await new Promise(r => setTimeout(r, 100));
        }
        ui.setProgress(1);

        for (let i = 0; i < 20; i++) {
            ui.setStatus('claiming…');
            try {
                const k = await apiTrigon('POST', '/key/claim', { ticket });
                log('key', k.key);
                ui.setKey(k.key, k.expiresAt);
                ui.setStatus('ready ✓', true);
                ui.setProgress(null);
                return k;
            } catch (e) {
                if (e.status === 425 && e.data && typeof e.data.wait === 'number') {
                    const extra = Math.max(1, e.data.wait);
                    ui.setStatus(`server wants ${extra}s more…`);
                    const end2 = Date.now() + extra * 1000;
                    while (Date.now() < end2) {
                        ui.setProgress(1 - (end2 - Date.now()) / (extra * 1000));
                        await new Promise(r => setTimeout(r, 100));
                    }
                    continue;
                }
                ui.setStatus('claim failed: ' + e.message);
                ui.setProgress(null);
                throw e;
            }
        }
        ui.setStatus('claim gave up after 20 retries');
        ui.setProgress(null);
    }

    // ---------- 5. Aurora flow (exact endpoints from keys.js) ----------
    async function apiAurora(method, path, body) {
        const res = await fetch(path, {
            method,
            credentials: 'same-origin',
            cache: 'no-store',
            headers: body ? { 'Content-Type': 'application/json' } : {},
            body: body ? JSON.stringify(body) : undefined,
        });
        let data;
        try { data = await res.json(); }
        catch { throw new Error('The key service is temporarily unavailable.'); }
        if (!res.ok || data.ok === false) throw new Error(data.message || 'HTTP ' + res.status);
        return data;
    }

    async function getKeyAurora(ui) {
        ui.resetKey();
        ui.setStatus('requesting session…');
        ui.setProgress(0);

        let csrf;
        try {
            const s = await apiAurora('GET', '/api/session.php');
            csrf = s.csrf;
            log('csrf', csrf);

            // session.php may already return a live key
            if (s.key) {
                const k = s.key.value ?? (typeof s.key === 'string' ? s.key : null);
                const e = s.key.expires_at ?? s.expires_at ?? null;
                if (k) {
                    ui.setKey(k, e);
                    ui.setStatus('ready ✓ (reused)', true);
                    ui.setProgress(null);
                    return;
                }
            }
        } catch (e) {
            ui.setStatus('session failed: ' + e.message);
            ui.setProgress(null);
            throw e;
        }

        ui.setProgress(1);
        ui.setStatus('issuing key…');
        try {
            const r = await apiAurora('POST', '/api/issue.php', {
                csrf,
                offer_done: true,
            });
            const key = r.key ?? r.license ?? r.access_key;
            const exp = r.expires_at ?? r.expiresAt ?? null;
            if (!key) throw new Error('no key in response');
            log('key', key, 'expires', exp);
            ui.setKey(key, exp);
            ui.setStatus('ready ✓', true);
            ui.setProgress(null);
            return r;
        } catch (e) {
            ui.setStatus('issue failed: ' + e.message);
            ui.setProgress(null);
            throw e;
        }
    }

    // ---------- 6. boot ----------
    async function boot() {
        const ui = buildOverlay(IS_TRIGON ? 'KAX BYPASS [KX] — TRIGON BYPASS' : 'KAX BYPASS [KX] — AURORA BYPASS');
        if (!ui) return;

        // hide the page's own card
        if (IS_TRIGON) {
            const card = document.getElementById('card');
            if (card) card.style.display = 'none';
        } else {
            document.querySelectorAll('.key-card, .key-intro').forEach(e => { e.style.display = 'none'; });
        }

        // try saved key first
        let saved = null;
        try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch {}

        const savedValid = saved && saved.key && (() => {
            if (!saved.expiresAt) return true;
            const t = typeof saved.expiresAt === 'number'
                ? (saved.expiresAt < 1e12 ? saved.expiresAt * 1000 : saved.expiresAt)
                : Date.parse(saved.expiresAt);
            return isNaN(t) || t > Date.now();
        })();

        if (savedValid) {
            ui.setKey(saved.key, saved.expiresAt);
            ui.setStatus('restored from local storage ✓', true);
            if (IS_TRIGON) {
                apiTrigon('GET', '/key/check?key=' + encodeURIComponent(saved.key))
                    .then(r => {
                        if (r && r.valid === false) {
                            ui.setStatus('saved key no longer valid, fetching new…');
                            localStorage.removeItem(STORAGE_KEY);
                            getKeyTrigon(ui).catch(() => {});
                        }
                    })
                    .catch(() => {});
            }
        } else {
            const flow = IS_TRIGON ? getKeyTrigon : getKeyAurora;
            flow(ui).catch(e => console.error(`[KX:${SITE}]`, e));
        }

        ui.newBtn.addEventListener('click', () => {
            const flow = IS_TRIGON ? getKeyTrigon : getKeyAurora;
            flow(ui).catch(e => console.error(`[KX:${SITE}]`, e));
        });

        log('overlay mounted');
    }

    if (document.body) boot();
    else document.addEventListener('DOMContentLoaded', boot, { once: true });
})();
