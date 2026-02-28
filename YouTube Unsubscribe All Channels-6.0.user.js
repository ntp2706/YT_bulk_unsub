// ==UserScript==
// @name         YouTube Unsubscribe All Channels
// @namespace    http://tampermonkey.net/
// @version      6.0
// @description  Unsubscribe all YouTube channels
// @author       Claude
// @match        https://www.youtube.com/*
// @grant        none
// @run-at       document-end
// ==/UserScript==

(function() {
    'use strict';

    let running = false;
    let count = 0;
    const sleep = ms => new Promise(r => setTimeout(r, ms));

    function el(tag, style) {
        const e = document.createElement(tag);
        if (style) e.style.cssText = style;
        return e;
    }

    function findUnsubBtn() {
        // ✅ Tìm đúng nút: ariaLabel chứa "Hủy đăng ký" trong ytd-subscribe-button-renderer
        return [...document.querySelectorAll('ytd-subscribe-button-renderer button')].find(b =>
            (b.getAttribute('aria-label') || '').includes('Hủy đăng ký') ||
            (b.getAttribute('aria-label') || '').toLowerCase().includes('unsubscribe')
        );
    }

    function injectPanel() {
        if (document.getElementById('yt-unsub-panel')) return;
        if (!document.body) return;

        const panel = el('div', 'position:fixed;top:80px;right:20px;z-index:2147483647;background:#fff;border:3px solid #ff0000;border-radius:12px;padding:16px;width:290px;box-shadow:0 6px 24px rgba(0,0,0,0.5);font-family:Arial;');
        panel.id = 'yt-unsub-panel';

        const titleRow = el('div', 'display:flex;align-items:center;justify-content:space-between;margin-bottom:10px');
        const titleTxt = el('span', 'font-weight:bold;font-size:14px;color:#cc0000');
        titleTxt.textContent = '🔴 YT Unsubscribe All';
        const closeBtn = el('span', 'cursor:pointer;font-size:18px;color:#999;padding:0 4px');
        closeBtn.textContent = '✕';
        closeBtn.onclick = () => { running = false; panel.remove(); };
        titleRow.append(titleTxt, closeBtn);

        const statusBox = el('div', 'background:#f7f7f7;border-radius:6px;padding:8px;margin-bottom:10px;min-height:38px;font-size:12px;color:#555;line-height:1.5');
        statusBox.id = 'ytu-status';
        statusBox.textContent = 'Nhấn ▶ Start để bắt đầu hủy đăng ký.';

        const btnRow = el('div', 'display:flex;gap:8px;margin-bottom:8px');
        const startBtn = el('button', 'flex:1;padding:8px 0;background:#ff0000;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:bold;font-size:13px');
        startBtn.textContent = '▶ Start';
        const stopBtn = el('button', 'flex:1;padding:8px 0;background:#bbb;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:bold;font-size:13px');
        stopBtn.textContent = '⏹ Stop';
        stopBtn.disabled = true;
        btnRow.append(startBtn, stopBtn);

        const countRow = el('div', 'text-align:center;color:#888;font-size:12px');
        const countNum = el('b', 'color:#cc0000;font-size:15px');
        countNum.id = 'ytu-count';
        countNum.textContent = '0';
        countRow.append(document.createTextNode('Đã hủy: '), countNum, document.createTextNode(' kênh'));

        panel.append(titleRow, statusBox, btnRow, countRow);
        document.body.appendChild(panel);

        const setStatus = txt => { statusBox.textContent = txt; };

        async function clickConfirmDialog() {
            // Thử nhiều cách click nút xác nhận
            const attempts = [
                () => document.querySelector('#confirm-button button.yt-spec-button-shape-next'),
                () => document.querySelector('yt-confirm-dialog-renderer #confirm-button button'),
                () => document.querySelector('#confirm-button button'),
                () => document.querySelector('#confirm-button'),
                () => [...document.querySelectorAll('button.yt-spec-button-shape-next')].find(b => {
                    const t = (b.innerText || b.textContent || '').trim();
                    const r = b.getBoundingClientRect();
                    return (t === 'Hủy đăng ký' || t === 'Unsubscribe') && r.width > 0;
                }),
            ];
            for (const fn of attempts) {
                const el = fn();
                if (el) { el.click(); return true; }
                await sleep(100);
            }
            return false;
        }

        async function startUnsub() {
            if (!location.href.includes('/feed/channels')) {
                setStatus('⚠️ Hãy vào youtube.com/feed/channels trước!');
                return;
            }

            running = true;
            count = 0;
            countNum.textContent = '0';
            startBtn.disabled = true;
            stopBtn.disabled = false;

            while (running) {
                await sleep(800);

                // ✅ Tìm đúng nút hủy đăng ký qua aria-label
                const unsubBtn = findUnsubBtn();

                if (!unsubBtn) {
                    // Cuộn xuống tải thêm
                    window.scrollTo(0, document.body.scrollHeight);
                    setStatus('⏬ Đang cuộn tải thêm kênh...');
                    await sleep(2500);
                    if (!findUnsubBtn()) {
                        setStatus(`✅ Xong! Đã hủy ${count} kênh.`);
                        running = false;
                        startBtn.disabled = false;
                        stopBtn.disabled = true;
                        break;
                    }
                    continue;
                }

                // Lấy tên kênh
                const card = unsubBtn.closest('ytd-channel-renderer');
                const nameEl = card && card.querySelector('#channel-title, yt-formatted-string');
                const name = nameEl ? (nameEl.innerText || '').trim().slice(0, 25) : 'Kênh';

                setStatus('🔄 Đang hủy: ' + name);

                // Bước 1: Click nút unsubscribe (có aria-label "Hủy đăng ký...")
                unsubBtn.click();
                await sleep(1500);

                // Bước 2: Tìm "Hủy đăng ký" trong dropdown (nếu có)
                let menuItem = null;
                for (let i = 0; i < 5; i++) {
                    menuItem = [...document.querySelectorAll('ytd-menu-service-item-renderer, tp-yt-paper-item')]
                        .find(e => {
                            const t = (e.innerText || e.textContent || '').trim();
                            return t === 'Hủy đăng ký' || t === 'Unsubscribe';
                        });
                    if (menuItem) break;
                    await sleep(300);
                }

                if (menuItem) {
                    menuItem.click();
                    await sleep(1500);
                }

                // Bước 3: Xác nhận dialog
                const confirmed = await clickConfirmDialog();

                if (confirmed) {
                    count++;
                    countNum.textContent = count;
                    setStatus('✓ Đã hủy: ' + name);
                    await sleep(1500);
                } else {
                    console.warn('[YT-Unsub] Không tìm thấy nút confirm');
                    document.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true}));
                    await sleep(500);
                }
            }

            startBtn.disabled = false;
            stopBtn.disabled = true;
        }

        startBtn.onclick = startUnsub;
        stopBtn.onclick = () => {
            running = false;
            setStatus('⏹ Đã dừng.');
            startBtn.disabled = false;
            stopBtn.disabled = true;
        };
    }

    const tryInject = () => { if (document.body) injectPanel(); };
    tryInject();
    document.addEventListener('DOMContentLoaded', tryInject);
    window.addEventListener('load', () => [500, 1500, 3000].forEach(t => setTimeout(tryInject, t)));

    let lastUrl = '';
    new MutationObserver(() => {
        if (location.href !== lastUrl) {
            lastUrl = location.href;
            [1500, 3000].forEach(t => setTimeout(tryInject, t));
        }
        if (!document.getElementById('yt-unsub-panel')) tryInject();
    }).observe(document.documentElement, {childList: true, subtree: true});

})();