/**
 * VisorUniversal - Módulo unificado de visualización de imágenes, videos, galerías y documentos PDF
 * InnovArqZ Soluciones Integrales S.A.S.
 * En dispositivos táctiles (móvil y tablet), los videos abren en el reproductor web nativo del navegador.
 */
const VisorUniversal = (() => {
    let overlayEl = null;
    let stageEl = null;
    let wrapperEl = null;
    let captionEl = null;
    let zoomBadgeEl = null;
    let prevBtn = null;
    let nextBtn = null;

    let currentItems = [];
    let currentIndex = 0;
    let currentMode = 'gallery'; // 'gallery' | 'video' | 'pdf'

    // Estado de Zoom y Arrastre (Pan)
    let scale = 1;
    let translateX = 0;
    let translateY = 0;
    let isDragging = false;
    let dragStartX = 0;
    let dragStartY = 0;

    // Estado Pinch-to-Zoom (2 dedos)
    let isPinching = false;
    let initialPinchDist = 0;
    let initialPinchScale = 1;
    let lastTapTime = 0;

    function ensureDOM() {
        if (overlayEl) return;

        overlayEl = document.createElement('div');
        overlayEl.id = 'vu-universal-overlay';
        overlayEl.className = 'vu-overlay';
        overlayEl.innerHTML = `
            <div class="vu-toolbar" id="vuToolbar">
                <button type="button" class="vu-tool-btn" id="vuZoomOutBtn" title="Alejar (-)" aria-label="Alejar">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
                </button>
                <span class="vu-zoom-badge" id="vuZoomBadge">100%</span>
                <button type="button" class="vu-tool-btn" id="vuZoomInBtn" title="Acercar (+)" aria-label="Acercar">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
                </button>
                <div class="vu-divider"></div>
                <button type="button" class="vu-tool-btn" id="vuResetZoomBtn" title="Ajustar a pantalla (100%)" aria-label="Restablecer zoom">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>
                </button>
            </div>

            <button type="button" class="vu-close-btn" id="vuCloseBtn" title="Cerrar (Esc)" aria-label="Cerrar visor">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>

            <button type="button" class="vu-arrow vu-prev" id="vuPrevBtn" title="Anterior (←)" aria-label="Anterior">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
            </button>

            <div class="vu-stage" id="vuStage">
                <div class="vu-media-wrapper" id="vuMediaWrapper"></div>
            </div>

            <button type="button" class="vu-arrow vu-next" id="vuNextBtn" title="Siguiente (→)" aria-label="Siguiente">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
            </button>

            <div class="vu-caption" id="vuCaption">1 / 1</div>
        `;

        document.body.appendChild(overlayEl);

        stageEl = document.getElementById('vuStage');
        wrapperEl = document.getElementById('vuMediaWrapper');
        captionEl = document.getElementById('vuCaption');
        zoomBadgeEl = document.getElementById('vuZoomBadge');
        prevBtn = document.getElementById('vuPrevBtn');
        nextBtn = document.getElementById('vuNextBtn');

        document.getElementById('vuCloseBtn').addEventListener('click', cerrar);
        document.getElementById('vuZoomInBtn').addEventListener('click', (e) => { e.stopPropagation(); ajustarZoom(0.35); });
        document.getElementById('vuZoomOutBtn').addEventListener('click', (e) => { e.stopPropagation(); ajustarZoom(-0.35); });
        document.getElementById('vuResetZoomBtn').addEventListener('click', (e) => { e.stopPropagation(); resetearZoom(); });

        prevBtn.addEventListener('click', (e) => { e.stopPropagation(); navegar(-1); });
        nextBtn.addEventListener('click', (e) => { e.stopPropagation(); navegar(1); });

        stageEl.addEventListener('click', (e) => {
            if (e.target === stageEl) cerrar();
        });

        // Zoom con rueda del mouse en escritorio (imágenes y PDF)
        stageEl.addEventListener('wheel', (e) => {
            if (!overlayEl.classList.contains('active') || currentMode === 'video') return;
            e.preventDefault();
            const delta = e.deltaY < 0 ? 0.25 : -0.25;
            ajustarZoom(delta);
        }, { passive: false });

        // Doble clic en PC para alternar zoom (100% <-> 200%)
        wrapperEl.addEventListener('dblclick', (e) => {
            if (currentMode === 'video') return;
            e.stopPropagation();
            if (scale > 1) {
                resetearZoom();
            } else {
                scale = 2;
                aplicarTransformacion();
            }
        });

        // Arrastre (Pan) con Mouse cuando hay zoom
        wrapperEl.addEventListener('mousedown', (e) => {
            if (scale <= 1 || currentMode === 'video') return;
            e.preventDefault();
            isDragging = true;
            wrapperEl.classList.add('is-dragging');
            dragStartX = e.clientX - translateX;
            dragStartY = e.clientY - translateY;
        });

        window.addEventListener('mousemove', (e) => {
            if (!isDragging) return;
            translateX = e.clientX - dragStartX;
            translateY = e.clientY - dragStartY;
            aplicarTransformacion();
        });

        window.addEventListener('mouseup', () => {
            if (isDragging) {
                isDragging = false;
                if (wrapperEl) wrapperEl.classList.remove('is-dragging');
            }
        });

        // Gestos táctiles en móvil/tablet: Pinch-to-Zoom (2 dedos), Pan (1 dedo con zoom), Swipe (1 dedo sin zoom) y Doble Toque
        let touchStartX = 0;
        let touchStartY = 0;

        function getTouchDistance(touches) {
            const dx = touches[0].clientX - touches[1].clientX;
            const dy = touches[0].clientY - touches[1].clientY;
            return Math.hypot(dx, dy);
        }

        stageEl.addEventListener('touchstart', (e) => {
            if (!overlayEl.classList.contains('active')) return;

            if (e.touches.length === 2 && currentMode !== 'video') {
                isPinching = true;
                isDragging = false;
                wrapperEl.classList.add('is-dragging');
                initialPinchDist = getTouchDistance(e.touches);
                initialPinchScale = scale;
                return;
            }

            if (e.touches.length === 1) {
                touchStartX = e.touches[0].clientX;
                touchStartY = e.touches[0].clientY;

                const now = Date.now();
                if (currentMode !== 'video' && (now - lastTapTime) < 280) {
                    if (scale > 1) resetearZoom();
                    else {
                        scale = 2;
                        aplicarTransformacion();
                    }
                    lastTapTime = 0;
                    return;
                }
                lastTapTime = now;

                if (scale > 1 && currentMode !== 'video') {
                    isDragging = true;
                    wrapperEl.classList.add('is-dragging');
                    dragStartX = touchStartX - translateX;
                    dragStartY = touchStartY - translateY;
                }
            }
        }, { passive: true });

        stageEl.addEventListener('touchmove', (e) => {
            if (!overlayEl.classList.contains('active')) return;

            if (isPinching && e.touches.length === 2 && currentMode !== 'video') {
                e.preventDefault();
                const currentDist = getTouchDistance(e.touches);
                if (initialPinchDist > 0) {
                    const nextScale = initialPinchScale * (currentDist / initialPinchDist);
                    scale = Math.min(4, Math.max(1, Number(nextScale.toFixed(2))));
                    if (scale === 1) {
                        translateX = 0;
                        translateY = 0;
                    }
                    aplicarTransformacion();
                }
                return;
            }

            if (isDragging && scale > 1 && e.touches.length === 1 && currentMode !== 'video') {
                e.preventDefault();
                translateX = e.touches[0].clientX - dragStartX;
                translateY = e.touches[0].clientY - dragStartY;
                aplicarTransformacion();
            }
        }, { passive: false });

        stageEl.addEventListener('touchend', (e) => {
            if (isPinching && e.touches.length < 2) {
                isPinching = false;
                wrapperEl.classList.remove('is-dragging');
                return;
            }

            if (scale <= 1 && currentMode !== 'pdf' && e.changedTouches.length === 1) {
                const diffX = touchStartX - e.changedTouches[0].clientX;
                const diffY = touchStartY - e.changedTouches[0].clientY;
                if (Math.abs(diffX) > 45 && Math.abs(diffX) > Math.abs(diffY)) {
                    navegar(diffX > 0 ? 1 : -1);
                }
            }

            isDragging = false;
            wrapperEl.classList.remove('is-dragging');
        }, { passive: true });

        // Atajos de teclado
        window.addEventListener('keydown', (e) => {
            if (!overlayEl || !overlayEl.classList.contains('active')) return;
            if (e.key === 'Escape') cerrar();
            if (currentItems.length > 1 && currentMode !== 'pdf') {
                if (e.key === 'ArrowLeft') navegar(-1);
                if (e.key === 'ArrowRight') navegar(1);
            }
            if (currentMode !== 'video') {
                if (e.key === '+' || e.key === '=') ajustarZoom(0.35);
                if (e.key === '-') ajustarZoom(-0.35);
                if (e.key === '0') resetearZoom();
            }
        });
    }

    function aplicarTransformacion() {
        if (!wrapperEl) return;
        wrapperEl.style.transform = `translate(${translateX}px, ${translateY}px) scale(${scale})`;
        if (zoomBadgeEl) {
            zoomBadgeEl.textContent = `${Math.round(scale * 100)}%`;
        }
        if (scale > 1) {
            wrapperEl.classList.add('is-zoomed');
        } else {
            wrapperEl.classList.remove('is-zoomed');
        }
    }

    function ajustarZoom(delta) {
        const nextScale = Math.min(4, Math.max(1, Number((scale + delta).toFixed(2))));
        scale = nextScale;
        if (scale === 1) {
            translateX = 0;
            translateY = 0;
        }
        aplicarTransformacion();
    }

    function resetearZoom() {
        scale = 1;
        translateX = 0;
        translateY = 0;
        aplicarTransformacion();
    }

    function setZoomToolbarVisible(visible) {
        const toolbar = document.getElementById('vuToolbar');
        if (toolbar) toolbar.style.display = visible ? 'flex' : 'none';
    }

    function normalizeItem(entry, idx) {
        if (typeof entry === 'string') {
            return { url: entry, descripcion: `Entregable ${idx + 1}` };
        }
        if (entry && typeof entry === 'object') {
            return {
                url: entry.url || '',
                descripcion: entry.descripcion || entry.desc || `Entregable ${idx + 1}`
            };
        }
        return { url: '', descripcion: '' };
    }

    function getDriveFileId(url) {
        if (!url || typeof url !== 'string') return null;
        const match = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/) || url.match(/\/d\/([a-zA-Z0-9_-]+)/) || url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
        return match ? match[1] : null;
    }

    function isVideo(entry) {
        const url = (entry && typeof entry === 'object') ? (entry.url || '') : entry;
        if (typeof url !== 'string') return false;
        const lower = url.toLowerCase();
        return lower.endsWith('.mp4') ||
               lower.endsWith('.webm') ||
               lower.endsWith('.mov') ||
               lower.includes('type=video') ||
               lower.includes('/preview') ||
               lower.includes('video');
    }

    function isTouchOrMobileDevice() {
        const coarsePointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
        const mobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
        return coarsePointer || mobileUA || window.innerWidth <= 1024;
    }

    function getVideoExternalUrl(entry) {
        const url = (entry && typeof entry === 'object') ? (entry.url || '') : entry;
        const driveId = getDriveFileId(url);
        if (driveId) {
            // /preview en pestaña nueva abre el reproductor web nativo sin que la app móvil de Drive intercepte el enlace
            return `https://drive.google.com/file/d/${driveId}/preview`;
        }
        return typeof url === 'string' ? url.replace(/[?&]type=video/g, '') : '';
    }

    function renderCurrentMedia() {
        const item = currentItems[currentIndex];
        if (!item) return;

        resetearZoom();

        const desc = item.descripcion || `Entregable ${currentIndex + 1}`;
        captionEl.textContent = currentItems.length > 1
            ? `${currentIndex + 1} / ${currentItems.length} • ${desc}`
            : desc;

        if (isVideo(item.url)) {
            currentMode = 'video';
            setZoomToolbarVisible(false);

            const driveId = getDriveFileId(item.url);

            // En móvil y tablet al deslizar en galería: tarjeta con enlace directo <a> al reproductor web
            if (isTouchOrMobileDevice()) {
                const extUrl = getVideoExternalUrl(item.url);
                const posterUrl = driveId ? `https://lh3.googleusercontent.com/d/${driveId}` : '';
                wrapperEl.innerHTML = `
                    <div style="position:relative; width:min(90vw, 560px); aspect-ratio:16/9; border-radius:14px; overflow:hidden; border:1px solid #334155; background:#0f172a; display:flex; align-items:center; justify-content:center; box-shadow:0 18px 40px rgba(0,0,0,0.65);">
                        ${posterUrl ? `<img src="${posterUrl}" alt="${desc}" style="position:absolute; inset:0; width:100%; height:100%; object-fit:cover; opacity:0.55;">` : ''}
                        <a href="${extUrl}" target="_blank" rel="noopener" style="position:relative; z-index:2; display:inline-flex; align-items:center; gap:0.6rem; background:#d97706; color:#ffffff; text-decoration:none; font-weight:800; font-size:0.95rem; padding:0.85rem 1.45rem; border-radius:30px; box-shadow:0 8px 24px rgba(217,119,6,0.55);">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>
                            <span>Reproducir Video</span>
                        </a>
                    </div>
                `;
                return;
            }

            // En PC de escritorio: reproducción integrada
            if (driveId) {
                const previewUrl = `https://drive.google.com/file/d/${driveId}/preview`;
                wrapperEl.innerHTML = `<iframe src="${previewUrl}" class="vu-video-iframe" allow="autoplay; fullscreen" allowfullscreen></iframe>`;
            } else {
                wrapperEl.innerHTML = `<video src="${item.url}" class="vu-video" controls autoplay playsinline></video>`;
            }
        } else {
            currentMode = 'gallery';
            setZoomToolbarVisible(true);
            wrapperEl.innerHTML = `<img src="${item.url}" alt="${desc}" class="vu-img">`;
        }
    }

    function navegar(delta) {
        if (currentMode === 'pdf' || currentItems.length <= 1) return;
        currentIndex = (currentIndex + delta + currentItems.length) % currentItems.length;
        renderCurrentMedia();
    }

    function abrirGaleria(items, startIndex = 0) {
        if (!Array.isArray(items) || items.length === 0) return;
        const normalized = items.map((entry, idx) => normalizeItem(entry, idx));
        const safeIdx = Math.max(0, Math.min(startIndex, normalized.length - 1));

        ensureDOM();
        currentItems = normalized;
        currentIndex = safeIdx;

        prevBtn.style.display = currentItems.length > 1 ? 'flex' : 'none';
        nextBtn.style.display = currentItems.length > 1 ? 'flex' : 'none';
        captionEl.style.display = 'block';

        renderCurrentMedia();
        overlayEl.classList.add('active');
        document.body.style.overflow = 'hidden';
        history.pushState({ level: 'visor' }, '');
    }

    function abrirPDF(url, titulo = 'Documento Oficial') {
        ensureDOM();
        currentMode = 'pdf';
        currentItems = [];
        resetearZoom();

        setZoomToolbarVisible(true);
        prevBtn.style.display = 'none';
        nextBtn.style.display = 'none';

        wrapperEl.innerHTML = `
            <div class="vu-pdf-frame-box">
                <iframe src="${url}" class="vu-pdf-iframe" allowfullscreen></iframe>
            </div>
        `;

        captionEl.textContent = titulo;
        captionEl.style.display = 'block';

        overlayEl.classList.add('active');
        document.body.style.overflow = 'hidden';
        history.pushState({ level: 'visor' }, '');
    }

    function cerrar() {
        if (!overlayEl || !overlayEl.classList.contains('active')) return;
        overlayEl.classList.remove('active');
        wrapperEl.innerHTML = '';
        resetearZoom();
        document.body.style.overflow = 'auto';
    }

    return {
        abrirGaleria,
        abrirPDF,
        cerrar,
        isVideo,
        isTouchOrMobileDevice,
        getVideoExternalUrl
    };
})();
            
