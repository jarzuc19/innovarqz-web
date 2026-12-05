/* ==========================================================================
   VISOR UNIVERSAL MULTIMEDIA & LECTOR PDF PROTEGIDO — INNOVARQZ
   ========================================================================== */

const VisorUniversal = (() => {
    let gallery = [];
    let currentIndex = 0;
    let mode = 'gallery'; // 'gallery' | 'pdf'

    // Estado de Zoom y Pan (Imágenes)
    let scale = 1;
    let posX = 0;
    let posY = 0;
    let isDragging = false;
    let startDragX = 0;
    let startDragY = 0;

    // Estado de Swipe Táctil
    let touchStartX = 0;
    let initialPinchDist = 0;
    let initialScale = 1;

    // Estado de PDF.js
    let pdfDoc = null;
    let pdfPageNum = 1;
    let pdfTotalPages = 0;
    let pdfScale = 1.2;
    let pdfRendering = false;
    let pdfPagePending = null;

    function init() {
        if (document.getElementById('vu-universal-overlay')) return;

        const html = `
            <div class="vu-overlay" id="vu-universal-overlay" oncontextmenu="return false;">
                <div class="vu-toolbar" id="vuToolbar">
                    <button type="button" class="vu-tool-btn" id="vuBtnZoomOut" title="Alejar (-)">
                        <i data-lucide="zoom-out" style="width:17px;height:17px;"></i>
                    </button>
                    <span class="vu-zoom-badge" id="vuZoomLabel">100%</span>
                    <button type="button" class="vu-tool-btn" id="vuBtnZoomIn" title="Acercar (+)">
                        <i data-lucide="zoom-in" style="width:17px;height:17px;"></i>
                    </button>
                    <button type="button" class="vu-tool-btn" id="vuBtnReset" title="Encuadre Original (100%)">
                        <i data-lucide="maximize" style="width:16px;height:16px;"></i>
                    </button>

                    <!-- Controles exclusivos para PDF -->
                    <div class="vu-pdf-nav" id="vuPdfNav">
                        <div class="vu-divider"></div>
                        <button type="button" class="vu-tool-btn" id="vuPdfPrev" title="Página Anterior">
                            <i data-lucide="chevron-left" style="width:17px;height:17px;"></i>
                        </button>
                        <span>Pág.</span>
                        <input type="number" class="vu-pdf-input" id="vuPdfPageInput" min="1" value="1">
                        <span>de <strong id="vuPdfTotalPages">1</strong></span>
                        <button type="button" class="vu-tool-btn" id="vuPdfNext" title="Página Siguiente">
                            <i data-lucide="chevron-right" style="width:17px;height:17px;"></i>
                        </button>
                    </div>
                </div>

                <button type="button" class="vu-close-btn" id="vuBtnClose" title="Cerrar Visor">
                    <i data-lucide="x" style="width:20px;height:20px;"></i>
                </button>

                <button type="button" class="vu-arrow vu-prev" id="vuArrowPrev" title="Anterior">
                    <i data-lucide="chevron-left"></i>
                </button>
                <button type="button" class="vu-arrow vu-next" id="vuArrowNext" title="Siguiente">
                    <i data-lucide="chevron-right"></i>
                </button>

                <div class="vu-stage" id="vuStage">
                    <div class="vu-media-wrapper" id="vuMediaWrapper">
                        <img id="vuImg" class="vu-img" src="" alt="Entregable" style="display:none;">
                        <video id="vuVideo" class="vu-video" controls autoplay loop playsinline style="display:none;"></video>
                        <iframe id="vuIframe" class="vu-iframe" src="" frameborder="0" allow="autoplay; fullscreen" allowfullscreen style="display:none;"></iframe>
                    </div>

                    <div class="vu-pdf-scroll-area" id="vuPdfScrollArea">
                        <canvas id="vuPdfCanvas" class="vu-pdf-canvas"></canvas>
                    </div>
                </div>

                <div class="vu-caption" id="vuCaption"></div>
            </div>
        `;

        document.body.insertAdjacentHTML('beforeend', html);
        if (window.lucide) lucide.createIcons();
        bindEvents();
    }

    function bindEvents() {
        document.getElementById('vuBtnClose').onclick = cerrar;
        document.getElementById('vuBtnZoomIn').onclick = () => ajustarZoom(0.35);
        document.getElementById('vuBtnZoomOut').onclick = () => ajustarZoom(-0.35);
        document.getElementById('vuBtnReset').onclick = resetZoom;

        document.getElementById('vuArrowPrev').onclick = anterior;
        document.getElementById('vuArrowNext').onclick = siguiente;

        // Eventos PDF
        document.getElementById('vuPdfPrev').onclick = () => cambiarPaginaPdf(pdfPageNum - 1);
        document.getElementById('vuPdfNext').onclick = () => cambiarPaginaPdf(pdfPageNum + 1);
        const pageInput = document.getElementById('vuPdfPageInput');
        pageInput.addEventListener('change', (e) => {
            const val = parseInt(e.target.value, 10);
            if (!isNaN(val)) cambiarPaginaPdf(val);
        });
        pageInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                pageInput.blur();
            }
        });

        // Arrastre (Pan) con ratón cuando hay zoom en imagen
        const stage = document.getElementById('vuStage');
        const wrapper = document.getElementById('vuMediaWrapper');

        stage.addEventListener('mousedown', (e) => {
            if (mode !== 'gallery' || scale <= 1) return;
            isDragging = true;
            startDragX = e.clientX - posX;
            startDragY = e.clientY - posY;
        });

        window.addEventListener('mousemove', (e) => {
            if (!isDragging) return;
            e.preventDefault();
            posX = e.clientX - startDragX;
            posY = e.clientY - startDragY;
            aplicarTransformacion();
        });

        window.addEventListener('mouseup', () => {
            isDragging = false;
        });

        // Rueda del ratón para Zoom en imágenes
        stage.addEventListener('wheel', (e) => {
            const overlay = document.getElementById('vu-universal-overlay');
            if (!overlay.classList.contains('active') || mode !== 'gallery') return;
            if (document.getElementById('vuImg').style.display === 'none') return;
            e.preventDefault();
            ajustarZoom(e.deltaY < 0 ? 0.25 : -0.25);
        }, { passive: false });

        // Gestos táctiles (Swipe y Pinch-to-Zoom)
        stage.addEventListener('touchstart', (e) => {
            if (mode !== 'gallery') return;
            if (e.touches.length === 2) {
                initialPinchDist = Math.hypot(
                    e.touches[0].clientX - e.touches[1].clientX,
                    e.touches[0].clientY - e.touches[1].clientY
                );
                initialScale = scale;
            } else if (e.touches.length === 1) {
                touchStartX = e.touches[0].clientX;
                if (scale > 1) {
                    isDragging = true;
                    startDragX = e.touches[0].clientX - posX;
                    startDragY = e.touches[0].clientY - posY;
                }
            }
        }, { passive: true });

        stage.addEventListener('touchmove', (e) => {
            if (mode !== 'gallery') return;
            if (e.touches.length === 2 && initialPinchDist > 0) {
                const dist = Math.hypot(
                    e.touches[0].clientX - e.touches[1].clientX,
                    e.touches[0].clientY - e.touches[1].clientY
                );
                scale = Math.min(Math.max(1, initialScale * (dist / initialPinchDist)), 4);
                aplicarTransformacion();
            } else if (e.touches.length === 1 && isDragging && scale > 1) {
                posX = e.touches[0].clientX - startDragX;
                posY = e.touches[0].clientY - startDragY;
                aplicarTransformacion();
            }
        }, { passive: true });

        stage.addEventListener('touchend', (e) => {
            if (mode !== 'gallery') return;
            isDragging = false;
            initialPinchDist = 0;

            if (scale === 1 && e.changedTouches.length === 1) {
                const diff = touchStartX - e.changedTouches[0].clientX;
                if (Math.abs(diff) > 45) {
                    if (diff > 0) siguiente();
                    else anterior();
                }
            }
        }, { passive: true });

        // Teclado global y bloqueo de impresión/guardado en PDF
        window.addEventListener('keydown', (e) => {
            const overlay = document.getElementById('vu-universal-overlay');
            if (!overlay || !overlay.classList.contains('active')) return;

            if (e.key === 'Escape') cerrar();
            if (mode === 'gallery') {
                if (e.key === 'ArrowRight') siguiente();
                if (e.key === 'ArrowLeft') anterior();
            } else if (mode === 'pdf') {
                if (e.key === 'ArrowRight') cambiarPaginaPdf(pdfPageNum + 1);
                if (e.key === 'ArrowLeft') cambiarPaginaPdf(pdfPageNum - 1);
                if ((e.ctrlKey || e.metaKey) && ['p', 'P', 's', 'S', 'u', 'U'].includes(e.key)) {
                    e.preventDefault();
                    e.stopPropagation();
                }
            }
        });
    }

    // ======================================================================
    // LÓGICA DE GALERÍA (IMÁGENES Y VIDEOS)
    // ======================================================================
    function abrirGaleria(urlsArray, startIndex = 0) {
        init();
        if (!Array.isArray(urlsArray) || urlsArray.length === 0) return;

        const targetUrl = urlsArray[startIndex];
        const isVid = esVideo(targetUrl);

        // En pantallas < 600px, los videos abren directo en el reproductor nativo de Google Drive
        if (isVid && window.innerWidth <= 600) {
            const driveId = obtenerDriveId(targetUrl);
            if (driveId) {
                window.open(`https://drive.google.com/file/d/${driveId}/view`, '_blank');
                return;
            }
        }

        mode = 'gallery';
        gallery = urlsArray;
        currentIndex = startIndex;

        document.getElementById('vuPdfNav').style.display = 'none';
        document.getElementById('vuPdfScrollArea').style.display = 'none';
        document.getElementById('vuMediaWrapper').style.display = 'flex';
        document.getElementById('vuArrowPrev').style.display = gallery.length > 1 ? 'flex' : 'none';
        document.getElementById('vuArrowNext').style.display = gallery.length > 1 ? 'flex' : 'none';

        renderizarSlideActual();
        document.getElementById('vu-universal-overlay').classList.add('active');
        document.body.style.overflow = 'hidden';
    }

    function renderizarSlideActual() {
        resetZoom();
        const url = gallery[currentIndex];
        const img = document.getElementById('vuImg');
        const video = document.getElementById('vuVideo');
        const iframe = document.getElementById('vuIframe');
        const caption = document.getElementById('vuCaption');
        const toolbar = document.getElementById('vuToolbar');

        // Detener medios previos
        video.pause();
        video.src = '';
        video.style.display = 'none';
        iframe.src = '';
        iframe.style.display = 'none';
        img.style.display = 'none';

        if (esVideo(url)) {
            toolbar.style.display = 'none'; // Oculta controles de zoom en video
            const fileId = obtenerDriveId(url);
            if (fileId || url.includes('drive.google.com')) {
                iframe.src = fileId ? `https://drive.google.com/file/d/${fileId}/preview` : url;
                iframe.style.display = 'block';
            } else {
                video.src = url;
                video.style.display = 'block';
                video.play().catch(() => {});
            }
            caption.innerText = `Video ${currentIndex + 1} de ${gallery.length}`;
        } else {
            toolbar.style.display = 'flex';
            img.src = url;
            img.style.display = 'block';
            caption.innerText = `Entregable ${currentIndex + 1} de ${gallery.length}`;
        }
    }

    function siguiente() {
        if (gallery.length <= 1) return;
        currentIndex = (currentIndex + 1) % gallery.length;
        if (esVideo(gallery[currentIndex]) && window.innerWidth <= 600) {
            const driveId = obtenerDriveId(gallery[currentIndex]);
            if (driveId) {
                window.open(`https://drive.google.com/file/d/${driveId}/view`, '_blank');
                return;
            }
        }
        renderizarSlideActual();
    }

    function anterior() {
        if (gallery.length <= 1) return;
        currentIndex = (currentIndex - 1 + gallery.length) % gallery.length;
        if (esVideo(gallery[currentIndex]) && window.innerWidth <= 600) {
            const driveId = obtenerDriveId(gallery[currentIndex]);
            if (driveId) {
                window.open(`https://drive.google.com/file/d/${driveId}/view`, '_blank');
                return;
            }
        }
        renderizarSlideActual();
    }

    // ======================================================================
    // LÓGICA DE ZOOM Y ENCUADRE (IMÁGENES Y PDF)
    // ======================================================================
    function ajustarZoom(delta) {
        if (mode === 'gallery') {
            scale = Math.min(Math.max(1, scale + delta), 4);
            if (scale === 1) {
                posX = 0;
                posY = 0;
            }
            aplicarTransformacion();
        } else if (mode === 'pdf' && pdfDoc) {
            pdfScale = Math.min(Math.max(0.6, pdfScale + delta), 3.0);
            document.getElementById('vuZoomLabel').innerText = Math.round((pdfScale / 1.2) * 100) + '%';
            renderizarPaginaPdf(pdfPageNum);
        }
    }

    function resetZoom() {
        if (mode === 'gallery') {
            scale = 1;
            posX = 0;
            posY = 0;
            aplicarTransformacion();
        } else if (mode === 'pdf' && pdfDoc) {
            pdfScale = window.innerWidth <= 768 ? 0.75 : 1.2;
            document.getElementById('vuZoomLabel').innerText = '100%';
            renderizarPaginaPdf(pdfPageNum);
        }
    }

    function aplicarTransformacion() {
        const wrapper = document.getElementById('vuMediaWrapper');
        wrapper.style.transform = `translate(${posX}px, ${posY}px) scale(${scale})`;
        document.getElementById('vuZoomLabel').innerText = Math.round(scale * 100) + '%';
        if (scale > 1) wrapper.classList.add('is-zoomed');
        else wrapper.classList.remove('is-zoomed');
    }

    // ======================================================================
    // LECTOR DE PDF CON CONTADOR DE PÁGINAS (PDF.js)
    // ======================================================================
    async function abrirPDF(pdfUrl, tituloDocumento = 'Documento Oficial • Solo Lectura') {
        init();
        mode = 'pdf';

        document.getElementById('vuToolbar').style.display = 'flex';
        document.getElementById('vuPdfNav').style.display = 'flex';
        document.getElementById('vuMediaWrapper').style.display = 'none';
        document.getElementById('vuArrowPrev').style.display = 'none';
        document.getElementById('vuArrowNext').style.display = 'none';
        document.getElementById('vuPdfScrollArea').style.display = 'flex';
        document.getElementById('vuCaption').innerText = tituloDocumento;
        document.getElementById('vu-universal-overlay').classList.add('active');
        document.body.style.overflow = 'hidden';

        pdfScale = window.innerWidth <= 768 ? 0.75 : 1.2;
        document.getElementById('vuZoomLabel').innerText = '100%';

        try {
            await cargarLibreriaPdfJs();
            const loadingTask = window.pdfjsLib.getDocument(pdfUrl);
            pdfDoc = await loadingTask.promise;
            pdfTotalPages = pdfDoc.numPages;
            pdfPageNum = 1;

            document.getElementById('vuPdfTotalPages').innerText = pdfTotalPages;
            const inputEl = document.getElementById('vuPdfPageInput');
            inputEl.max = pdfTotalPages;
            inputEl.value = 1;

            renderizarPaginaPdf(pdfPageNum);
        } catch (error) {
            console.warn('Fallback a iframe protegido de Drive:', error);
            // Si el PDF está en Google Drive y bloquea lectura externa por CORS, usa preview protegido
            const driveId = obtenerDriveId(pdfUrl);
            const fallbackSrc = driveId ? `https://drive.google.com/file/d/${driveId}/preview` : pdfUrl;
            
            document.getElementById('vuPdfNav').style.display = 'none';
            document.getElementById('vuPdfScrollArea').style.display = 'none';
            document.getElementById('vuMediaWrapper').style.display = 'flex';
            const iframe = document.getElementById('vuIframe');
            iframe.src = fallbackSrc;
            iframe.style.display = 'block';
        }
    }

    function cargarLibreriaPdfJs() {
        return new Promise((resolve, reject) => {
            if (window.pdfjsLib) return resolve();
            const script = document.createElement('script');
            script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
            script.onload = () => {
                window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
                resolve();
            };
            script.onerror = reject;
            document.head.appendChild(script);
        });
    }

    function renderizarPaginaPdf(num) {
        if (!pdfDoc) return;
        pdfRendering = true;
        pdfDoc.getPage(num).then((page) => {
            const canvas = document.getElementById('vuPdfCanvas');
            const ctx = canvas.getContext('2d');
            const viewport = page.getViewport({ scale: pdfScale });

            canvas.height = viewport.height;
            canvas.width = viewport.width;

            const renderTask = page.render({ canvasContext: ctx, viewport: viewport });
            renderTask.promise.then(() => {
                pdfRendering = false;
                if (pdfPagePending !== null) {
                    const nextNum = pdfPagePending;
                    pdfPagePending = null;
                    renderizarPaginaPdf(nextNum);
                }
            });
        });
        document.getElementById('vuPdfPageInput').value = num;
    }

    function cambiarPaginaPdf(num) {
        if (!pdfDoc) return;
        const target = Math.min(Math.max(1, num), pdfTotalPages);
        if (target === pdfPageNum) {
            document.getElementById('vuPdfPageInput').value = target;
            return;
        }
        pdfPageNum = target;
        if (pdfRendering) {
            pdfPagePending = pdfPageNum;
        } else {
            renderizarPaginaPdf(pdfPageNum);
        }
    }

    function cerrar() {
        const overlay = document.getElementById('vu-universal-overlay');
        if (!overlay) return;
        overlay.classList.remove('active');

        const video = document.getElementById('vuVideo');
        const iframe = document.getElementById('vuIframe');
        if (video) { video.pause(); video.src = ''; video.style.display = 'none'; }
        if (iframe) { iframe.src = ''; iframe.style.display = 'none'; }

        document.body.style.overflow = 'auto';
    }

    // ======================================================================
    // UTILIDADES
    // ======================================================================
    function esVideo(url) {
        if (typeof url !== 'string') return false;
        return url.endsWith('.mp4') || url.endsWith('.webm') || url.includes('type=video') || url.includes('/preview') || url.toLowerCase().includes('video');
    }

    function obtenerDriveId(url) {
        if (!url || typeof url !== 'string') return null;
        const match = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/) || url.match(/\/d\/([a-zA-Z0-9_-]+)/) || url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
        return match ? match[1] : null;
    }

    return {
        abrirGaleria,
        abrirPDF,
        cerrar
    };
})();
