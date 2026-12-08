/**
 * VisorUniversal - Módulo unificado de visualización de imágenes, galerías y documentos PDF
 * InnovArqZ Soluciones Integrales S.A.S.
 * Compatible con visor-universal.css (Zoom, Pan, Flechas Circulares y Descripciones por Entregable)
 */
const VisorUniversal = (() => {
    let overlayEl = null;
    let stageEl = null;
    let wrapperEl = null;
    let pdfScrollEl = null;
    let captionEl = null;
    let zoomBadgeEl = null;
    let prevBtn = null;
    let nextBtn = null;
    let zoomControls = [];

    let currentItems = [];
    let currentIndex = 0;
    let isGalleryMode = false;

    // Estado de Zoom y Arrastre (Pan)
    let scale = 1;
    let translateX = 0;
    let translateY = 0;
    let isDragging = false;
    let dragStartX = 0;
    let dragStartY = 0;

    function ensureDOM() {
        if (overlayEl) return;

        overlayEl = document.createElement('div');
        overlayEl.id = 'vu-universal-overlay';
        overlayEl.className = 'vu-overlay';
        overlayEl.innerHTML = `
            <div class="vu-toolbar" id="vuToolbar">
                <button type="button" class="vu-tool-btn vu-zoom-ctrl" id="vuZoomOutBtn" title="Alejar (-)" aria-label="Alejar">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
                </button>
                <span class="vu-zoom-badge vu-zoom-ctrl" id="vuZoomBadge">100%</span>
                <button type="button" class="vu-tool-btn vu-zoom-ctrl" id="vuZoomInBtn" title="Acercar (+)" aria-label="Acercar">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
                </button>
                <div class="vu-divider vu-zoom-ctrl"></div>
                <button type="button" class="vu-tool-btn vu-zoom-ctrl" id="vuResetZoomBtn" title="Ajustar a pantalla (100%)" aria-label="Restablecer zoom">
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
                <div class="vu-pdf-scroll-area" id="vuPdfScrollArea"></div>
            </div>

            <button type="button" class="vu-arrow vu-next" id="vuNextBtn" title="Siguiente (→)" aria-label="Siguiente">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
            </button>

            <div class="vu-caption" id="vuCaption">1 / 1</div>
        `;

        document.body.appendChild(overlayEl);

        stageEl = document.getElementById('vuStage');
        wrapperEl = document.getElementById('vuMediaWrapper');
        pdfScrollEl = document.getElementById('vuPdfScrollArea');
        captionEl = document.getElementById('vuCaption');
        zoomBadgeEl = document.getElementById('vuZoomBadge');
        prevBtn = document.getElementById('vuPrevBtn');
        nextBtn = document.getElementById('vuNextBtn');
        zoomControls = Array.from(overlayEl.querySelectorAll('.vu-zoom-ctrl'));

        document.getElementById('vuCloseBtn').addEventListener('click', cerrar);
        document.getElementById('vuZoomInBtn').addEventListener('click', (e) => { e.stopPropagation(); ajustarZoom(0.35); });
        document.getElementById('vuZoomOutBtn').addEventListener('click', (e) => { e.stopPropagation(); ajustarZoom(-0.35); });
        document.getElementById('vuResetZoomBtn').addEventListener('click', (e) => { e.stopPropagation(); resetearZoom(); });

        prevBtn.addEventListener('click', (e) => { e.stopPropagation(); navegar(-1); });
        nextBtn.addEventListener('click', (e) => { e.stopPropagation(); navegar(1); });

        // Cerrar al hacer clic fuera de la imagen / controles
        stageEl.addEventListener('click', (e) => {
            if (e.target === stageEl) cerrar();
        });

        // Zoom con rueda del mouse en escritorio
        stageEl.addEventListener('wheel', (e) => {
            if (!overlayEl.classList.contains('active') || !isGalleryMode) return;
            e.preventDefault();
            const delta = e.deltaY < 0 ? 0.25 : -0.25;
            ajustarZoom(delta);
        }, { passive: false });

        // Doble clic para alternar zoom rápido (100% <-> 200%)
        wrapperEl.addEventListener('dblclick', (e) => {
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
            if (scale <= 1) return;
            e.preventDefault();
            isDragging = true;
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
            isDragging = false;
        });

        // Soporte táctil en móvil (arrastre con zoom + swipe entre imágenes sin zoom)
        let touchStartX = 0;
        let touchStartY = 0;

        wrapperEl.addEventListener('touchstart', (e) => {
            if (e.touches.length !== 1) return;
            touchStartX = e.touches[0].clientX;
            touchStartY = e.touches[0].clientY;
            if (scale > 1) {
                isDragging = true;
                dragStartX = touchStartX - translateX;
                dragStartY = touchStartY - translateY;
            }
        }, { passive: true });

        wrapperEl.addEventListener('touchmove', (e) => {
            if (!isDragging || scale <= 1 || e.touches.length !== 1) return;
            translateX = e.touches[0].clientX - dragStartX;
            translateY = e.touches[0].clientY - dragStartY;
            aplicarTransformacion();
        }, { passive: true });

        wrapperEl.addEventListener('touchend', (e) => {
            if (scale <= 1 && isGalleryMode && e.changedTouches.length === 1) {
                const diffX = touchStartX - e.changedTouches[0].clientX;
                const diffY = touchStartY - e.changedTouches[0].clientY;
                if (Math.abs(diffX) > 45 && Math.abs(diffX) > Math.abs(diffY)) {
                    navegar(diffX > 0 ? 1 : -1);
                }
            }
            isDragging = false;
        }, { passive: true });

        // Atajos de teclado
        window.addEventListener('keydown', (e) => {
            if (!overlayEl || !overlayEl.classList.contains('active')) return;
            if (e.key === 'Escape') cerrar();
            if (isGalleryMode) {
                if (e.key === 'ArrowLeft') navegar(-1);
                if (e.key === 'ArrowRight') navegar(1);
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
        zoomControls.forEach(el => {
            el.style.display = visible ? '' : 'none';
        });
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

    function isVideo(url) {
        if (typeof url !== 'string') return false;
        return url.endsWith('.mp4') || url.endsWith('.webm') || url.includes('type=video') || url.includes('/preview') || url.toLowerCase().includes('video');
    }

    function renderCurrentMedia() {
        const item = currentItems[currentIndex];
        if (!item) return;

        resetearZoom();

        const desc = item.descripcion || `Entregable ${currentIndex + 1}`;
        captionEl.textContent = currentItems.length > 1
            ? `${currentIndex + 1} / ${currentItems.length} • ${desc}`
            : desc;

        pdfScrollEl.style.display = 'none';
        pdfScrollEl.innerHTML = '';
        wrapperEl.style.display = 'flex';

        if (isVideo(item.url)) {
            setZoomToolbarVisible(false);
            if (item.url.includes('drive.google.com')) {
                wrapperEl.innerHTML = `<iframe src="${item.url}" class="vu-iframe" allow="autoplay; fullscreen" allowfullscreen></iframe>`;
            } else {
                wrapperEl.innerHTML = `<video src="${item.url}" class="vu-video" controls autoplay playsinline></video>`;
            }
        } else {
            setZoomToolbarVisible(true);
            wrapperEl.innerHTML = `<img src="${item.url}" alt="${desc}" class="vu-img">`;
        }
    }

    function navegar(delta) {
        if (!isGalleryMode || currentItems.length <= 1) return;
        currentIndex = (currentIndex + delta + currentItems.length) % currentItems.length;
        renderCurrentMedia();
    }

    function abrirGaleria(items, startIndex = 0) {
        if (!Array.isArray(items) || items.length === 0) return;
        ensureDOM();

        currentItems = items.map((entry, idx) => normalizeItem(entry, idx));
        currentIndex = Math.max(0, Math.min(startIndex, currentItems.length - 1));
        isGalleryMode = true;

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
        isGalleryMode = false;
        currentItems = [];
        resetearZoom();

        setZoomToolbarVisible(false);
        prevBtn.style.display = 'none';
        nextBtn.style.display = 'none';

        pdfScrollEl.style.display = 'none';
        pdfScrollEl.innerHTML = '';
        wrapperEl.style.display = 'flex';
        wrapperEl.innerHTML = `<iframe src="${url}" class="vu-iframe" allowfullscreen></iframe>`;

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
        pdfScrollEl.innerHTML = '';
        resetearZoom();
        document.body.style.overflow = 'auto';
    }

    return {
        abrirGaleria,
        abrirPDF,
        cerrar
    };
})();
