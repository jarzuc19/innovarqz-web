/**
 * VisorUniversal - Módulo unificado de visualización de imágenes, galerías y documentos PDF
 * InnovArqZ Soluciones Integrales S.A.S.
 * Soporta strings de URL y objetos enriquecidos { url, descripcion }
 */
const VisorUniversal = (() => {
    let overlayEl = null;
    let bodyEl = null;
    let titleEl = null;
    let counterEl = null;
    let prevBtn = null;
    let nextBtn = null;

    let currentItems = [];
    let currentIndex = 0;
    let isGalleryMode = false;

    function ensureDOM() {
        if (overlayEl) return;

        overlayEl = document.createElement('div');
        overlayEl.id = 'vu-universal-overlay';
        overlayEl.className = 'vu-overlay';
        overlayEl.innerHTML = `
            <div class="vu-topbar">
                <div class="vu-title-group">
                    <span class="vu-counter" id="vuCounter" style="display:none;">1 / 1</span>
                    <span class="vu-title" id="vuTitle">Vista Previa</span>
                </div>
                <button type="button" class="vu-close-btn" id="vuCloseBtn" aria-label="Cerrar visor">&times;</button>
            </div>
            <button type="button" class="vu-nav-btn vu-prev" id="vuPrevBtn" aria-label="Anterior">&#10094;</button>
            <div class="vu-stage" id="vuBody"></div>
            <button type="button" class="vu-nav-btn vu-next" id="vuNextBtn" aria-label="Siguiente">&#10095;</button>
        `;

        document.body.appendChild(overlayEl);

        bodyEl = document.getElementById('vuBody');
        titleEl = document.getElementById('vuTitle');
        counterEl = document.getElementById('vuCounter');
        prevBtn = document.getElementById('vuPrevBtn');
        nextBtn = document.getElementById('vuNextBtn');

        document.getElementById('vuCloseBtn').addEventListener('click', cerrar);
        prevBtn.addEventListener('click', (e) => { e.stopPropagation(); navegar(-1); });
        nextBtn.addEventListener('click', (e) => { e.stopPropagation(); navegar(1); });

        overlayEl.addEventListener('click', (e) => {
            if (e.target === overlayEl || e.target === bodyEl) cerrar();
        });

        window.addEventListener('keydown', (e) => {
            if (!overlayEl || !overlayEl.classList.contains('active')) return;
            if (e.key === 'Escape') cerrar();
            if (isGalleryMode && e.key === 'ArrowLeft') navegar(-1);
            if (isGalleryMode && e.key === 'ArrowRight') navegar(1);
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

        titleEl.textContent = item.descripcion || `Entregable ${currentIndex + 1}`;
        counterEl.textContent = `${currentIndex + 1} / ${currentItems.length}`;

        if (isVideo(item.url)) {
            if (item.url.includes('drive.google.com')) {
                bodyEl.innerHTML = `<iframe src="${item.url}" class="vu-iframe" allow="autoplay; fullscreen" allowfullscreen></iframe>`;
            } else {
                bodyEl.innerHTML = `<video src="${item.url}" class="vu-media" controls autoplay playsinline></video>`;
            }
        } else {
            bodyEl.innerHTML = `<img src="${item.url}" alt="${item.descripcion || 'Entregable'}" class="vu-media">`;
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

        counterEl.style.display = 'inline-block';
        prevBtn.style.display = currentItems.length > 1 ? 'flex' : 'none';
        nextBtn.style.display = currentItems.length > 1 ? 'flex' : 'none';

        renderCurrentMedia();
        overlayEl.classList.add('active');
        document.body.style.overflow = 'hidden';
        history.pushState({ level: 'visor' }, '');
    }

    function abrirPDF(url, titulo = 'Documento Oficial') {
        ensureDOM();
        isGalleryMode = false;
        currentItems = [];

        counterEl.style.display = 'none';
        prevBtn.style.display = 'none';
        nextBtn.style.display = 'none';
        titleEl.textContent = titulo;

        bodyEl.innerHTML = `<iframe src="${url}" class="vu-iframe" allowfullscreen></iframe>`;
        overlayEl.classList.add('active');
        document.body.style.overflow = 'hidden';
        history.pushState({ level: 'visor' }, '');
    }

    function cerrar() {
        if (!overlayEl || !overlayEl.classList.contains('active')) return;
        overlayEl.classList.remove('active');
        bodyEl.innerHTML = '';
        document.body.style.overflow = 'auto';
    }

    return {
        abrirGaleria,
        abrirPDF,
        cerrar
    };
})();
