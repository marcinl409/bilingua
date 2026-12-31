// Stan aplikacji
const state = {
    leftName: "",
    rightName: "",
    leftParagraphs: [],
    rightParagraphs: [],
    viewMode: "aligned", // 'aligned' | 'columns'
    syncScroll: true,
    fontSize: 18,
    fontFamily: "serif", // 'serif' | 'sans'
    theme: "light",      // 'light' | 'sepia' | 'dark'
    blurTranslation: false,
    activeIndex: -1,
    storageKey: ""
};

let isScrollingSync = false;

// Elementy DOM
const el = {
    uploadView: document.getElementById("upload-view"),
    readerView: document.getElementById("reader-view"),
    readerControls: document.getElementById("reader-controls"),
    homeThemeSwitcher: document.getElementById("home-theme-switcher"),
    bookTitleBadge: document.getElementById("book-title-badge"),
    btnHome: document.getElementById("btn-home"),
    dropLeft: document.getElementById("drop-left"),
    dropRight: document.getElementById("drop-right"),
    fileLeft: document.getElementById("file-left"),
    fileRight: document.getElementById("file-right"),
    statusLeft: document.getElementById("status-left"),
    statusRight: document.getElementById("status-right"),
    btnStartReading: document.getElementById("btn-start-reading"),
    btnLoadSample: document.getElementById("btn-load-sample"),
    alignedContainer: document.getElementById("aligned-container"),
    columnsContainer: document.getElementById("columns-container"),
    colLeftScroll: document.getElementById("col-left-scroll"),
    colRightScroll: document.getElementById("col-right-scroll"),
    modeAligned: document.getElementById("mode-aligned"),
    modeColumns: document.getElementById("mode-columns"),
    btnSyncScroll: document.getElementById("btn-sync-scroll"),
    btnFontDec: document.getElementById("btn-font-dec"),
    btnFontInc: document.getElementById("btn-font-inc"),
    fontSizeLabel: document.getElementById("font-size-label"),
    btnFontFamily: document.getElementById("btn-font-family"),
    fontFamilyLabel: document.getElementById("font-family-label"),
    btnToggleBlur: document.getElementById("btn-toggle-blur"),
    blurLabel: document.getElementById("blur-label"),
    labelLeftName: document.getElementById("label-left-name"),
    labelRightName: document.getElementById("label-right-name"),
    progressIndicator: document.getElementById("progress-indicator"),
    toast: document.getElementById("toast")
};

// Inicjalizacja ikon Lucide i ustawień
function init() {
    lucide.createIcons();
    loadPreferences();
    applyTheme(state.theme);
    applyTypography();
    setupEventListeners();
}

// Czy pojedynczy enter oznacza nowy akapit, a nie tylko łamanie długiej linii?
// Akapity zwykle kończą się znakiem interpunkcyjnym, a linie złamane w pół zdania nie.
function singleNewlinesSeparateParagraphs(blocks) {
    let breaks = 0;
    let sentenceEnds = 0;
    blocks.forEach(block => {
        block.split("\n").slice(0, -1).forEach(line => {
            breaks++;
            if (/[.!?…:;]["'”’»«)\]]*\s*$/.test(line)) sentenceEnds++;
        });
    });
    return breaks > 0 && sentenceEnds / breaks > 0.6;
}

// Podział tekstu na akapity (obsługuje puste linie lub pojedyncze nowe linie)
function parseTextToParagraphs(text) {
    const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
    if (!normalized) return [];

    // Dzielimy po pustych liniach, chyba że ich nie ma albo oddzielają tylko np. tytuły rozdziałów
    const blocks = normalized.split(/\n\s*\n/);
    const rawParts = blocks.length === 1 || singleNewlinesSeparateParagraphs(blocks)
        ? normalized.split(/\n+/)
        : blocks;

    return rawParts
        .map(p => p.trim())
        .filter(p => p.length > 0);
}

// Powiadomienie toast
let toastTimeout;
function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.remove("translate-y-20", "opacity-0");
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
        el.toast.classList.add("translate-y-20", "opacity-0");
    }, 2200);
}

// Zapis i odczyt preferencji z localStorage
function savePreferences() {
    try {
        localStorage.setItem("bilingua_prefs", JSON.stringify({
            theme: state.theme,
            fontSize: state.fontSize,
            fontFamily: state.fontFamily,
            viewMode: state.viewMode,
            syncScroll: state.syncScroll
        }));
    } catch (e) {}
}

function loadPreferences() {
    try {
        const raw = localStorage.getItem("bilingua_prefs");
        if (!raw) return;
        const prefs = JSON.parse(raw);
        if (prefs.theme) state.theme = prefs.theme;
        if (prefs.fontSize) state.fontSize = prefs.fontSize;
        if (prefs.fontFamily) state.fontFamily = prefs.fontFamily;
        if (prefs.viewMode) state.viewMode = prefs.viewMode;
        if (typeof prefs.syncScroll === "boolean") state.syncScroll = prefs.syncScroll;
    } catch (e) {}
}

function saveProgress() {
    if (!state.storageKey) return;
    try {
        localStorage.setItem(state.storageKey, JSON.stringify({
            activeIndex: state.activeIndex,
            updatedAt: Date.now()
        }));
    } catch (e) {}
}

function loadProgress() {
    if (!state.storageKey) return -1;
    try {
        const raw = localStorage.getItem(state.storageKey);
        if (!raw) return -1;
        const data = JSON.parse(raw);
        return typeof data.activeIndex === "number" ? data.activeIndex : -1;
    } catch (e) {
        return -1;
    }
}

// Aplikowanie motywu
function applyTheme(theme) {
    state.theme = theme;
    document.documentElement.setAttribute("data-theme", theme);
    savePreferences();
}

// Aplikowanie typografii
function applyTypography() {
    const fontClass = state.fontFamily === "serif" ? "font-reader-serif" : "font-reader-sans";
    const removeClass = state.fontFamily === "serif" ? "font-reader-sans" : "font-reader-serif";

    [el.alignedContainer, el.colLeftScroll, el.colRightScroll].forEach(container => {
        container.classList.remove(removeClass);
        container.classList.add(fontClass);
        container.style.fontSize = `${state.fontSize}px`;
    });

    el.fontSizeLabel.textContent = state.fontSize;
    el.fontFamilyLabel.textContent = state.fontFamily === "serif" ? "Szeryfowa" : "Bezszeryfowa";
    savePreferences();
}

// Aktualizacja przycisków trybu widoku
function updateViewModeUI() {
    const isAligned = state.viewMode === "aligned";

    el.alignedContainer.classList.toggle("hidden", !isAligned);
    el.columnsContainer.classList.toggle("hidden", isAligned);
    el.btnSyncScroll.classList.toggle("hidden", isAligned);

    // Podświetlenie aktywnego przycisku
    if (isAligned) {
        el.modeAligned.style.backgroundColor = "var(--accent)";
        el.modeAligned.style.color = "#fff";
        el.modeColumns.style.backgroundColor = "transparent";
        el.modeColumns.style.color = "var(--text-main)";
    } else {
        el.modeColumns.style.backgroundColor = "var(--accent)";
        el.modeColumns.style.color = "#fff";
        el.modeAligned.style.backgroundColor = "transparent";
        el.modeAligned.style.color = "var(--text-main)";
    }

    // Stan przycisku synchronizacji przewijania
    if (state.syncScroll) {
        el.btnSyncScroll.style.backgroundColor = "var(--accent)";
        el.btnSyncScroll.style.color = "#fff";
    } else {
        el.btnSyncScroll.style.backgroundColor = "var(--bg-secondary)";
        el.btnSyncScroll.style.color = "var(--text-main)";
    }

    savePreferences();
}

// Obsługa wczytywania pliku
function handleFile(file, side) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        const text = e.target.result;
        const paragraphs = parseTextToParagraphs(text);
        if (side === "left") {
            state.leftName = file.name;
            state.leftParagraphs = paragraphs;
            el.statusLeft.innerHTML = `<span class="font-medium text-emerald-600 dark:text-emerald-400">✓ ${escapeHtml(file.name)}</span><br><span class="text-xs">${paragraphs.length} akapitów</span>`;
        } else {
            state.rightName = file.name;
            state.rightParagraphs = paragraphs;
            el.statusRight.innerHTML = `<span class="font-medium text-emerald-600 dark:text-emerald-400">✓ ${escapeHtml(file.name)}</span><br><span class="text-xs">${paragraphs.length} akapitów</span>`;
        }
        checkReadyToStart();
    };
    reader.onerror = () => showToast("Błąd odczytu pliku.");
    reader.readAsText(file, "UTF-8");
}

function checkReadyToStart() {
    const ready = state.leftParagraphs.length > 0 && state.rightParagraphs.length > 0;
    el.btnStartReading.disabled = !ready;
}

// Uruchomienie widoku czytania
function openReader() {
    state.storageKey = `bilingua_prog_${state.leftName}__${state.rightName}`;
    const savedIdx = loadProgress();
    state.activeIndex = savedIdx >= 0 ? savedIdx : 0;

    el.uploadView.classList.add("hidden");
    el.readerView.classList.remove("hidden");
    el.readerControls.classList.remove("hidden");
    el.homeThemeSwitcher.classList.add("hidden");

    el.labelLeftName.textContent = state.leftName;
    el.labelRightName.textContent = state.rightName;
    el.bookTitleBadge.textContent = state.rightName.replace(/\.txt$/i, "");
    el.bookTitleBadge.classList.remove("hidden");

    updateViewModeUI();
    renderReader();

    // Przewinięcie do ostatnio czytanego akapitu
    if (state.activeIndex > 0) {
        setTimeout(() => {
            const target = el.alignedContainer.querySelector(`[data-row-index="${state.activeIndex}"]`);
            if (target) {
                target.scrollIntoView({ behavior: "smooth", block: "center" });
                showToast(`Przywrócono postęp: akapit ${state.activeIndex + 1}`);
            }
        }, 150);
    }
}

function openHome() {
    el.readerView.classList.add("hidden");
    el.readerControls.classList.add("hidden");
    el.uploadView.classList.remove("hidden");
    el.homeThemeSwitcher.classList.remove("hidden");
    el.bookTitleBadge.classList.add("hidden");
}

// Bezpieczne escape HTML
function escapeHtml(str) {
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

// Narzędzia korekty wyrównania akapitów
function insertEmptyParagraph(side, index) {
    const arr = side === "left" ? state.leftParagraphs : state.rightParagraphs;
    arr.splice(index, 0, "");
    renderReader();
    showToast("Wstawiono pusty akapit");
}

function mergeWithNext(side, index) {
    const arr = side === "left" ? state.leftParagraphs : state.rightParagraphs;
    if (index >= arr.length - 1) return;
    const merged = [arr[index], arr[index + 1]].filter(Boolean).join(" ");
    arr.splice(index, 2, merged);
    renderReader();
    showToast("Połączono z następnym akapitem");
}

// Wybór aktywnego akapitu
function setActiveParagraph(index) {
    state.activeIndex = index;
    saveProgress();

    const total = Math.max(state.leftParagraphs.length, state.rightParagraphs.length);
    el.progressIndicator.textContent = `Akapit: ${index + 1} / ${total}`;

    // Aktualizacja podświetlenia w trybie akapitowym
    el.alignedContainer.querySelectorAll(".paragraph-row").forEach(row => {
        const rIdx = Number(row.dataset.rowIndex);
        row.classList.toggle("active-row", rIdx === index);
    });

    // Aktualizacja podświetlenia w trybie kolumn
    [el.colLeftScroll, el.colRightScroll].forEach(col => {
        col.querySelectorAll(".paragraph-col").forEach(p => {
            const pIdx = Number(p.dataset.colIndex);
            p.classList.toggle("active-col", pIdx === index);
        });
    });
}

// Renderowanie obu trybów widoku
function renderReader() {
    const total = Math.max(state.leftParagraphs.length, state.rightParagraphs.length);
    el.progressIndicator.textContent = total > 0 ? `Akapit: ${Math.max(1, state.activeIndex + 1)} / ${total}` : "Akapit: —";

    // 1. Tryb: Akapit obok akapitu
    const alignedFrag = document.createDocumentFragment();
    for (let i = 0; i < total; i++) {
        const leftText = state.leftParagraphs[i] ?? "";
        const rightText = state.rightParagraphs[i] ?? "";

        const row = document.createElement("div");
        row.className = `paragraph-row grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-6 px-3 sm:px-5 py-3 rounded-xl border-l-4 border-transparent transition cursor-pointer hover:bg-black/[0.02] dark:hover:bg-white/[0.02] ${i === state.activeIndex ? "active-row" : ""}`;
        row.dataset.rowIndex = i;
        row.addEventListener("click", (e) => {
            if (e.target.closest(".para-actions")) return;
            // Jeśli tłumaczenie jest zamazane, kliknięcie odkrywa ten akapit
            if (state.blurTranslation) {
                const blurEl = row.querySelector(".right-text-content");
                if (blurEl) blurEl.classList.toggle("revealed");
            }
            setActiveParagraph(i);
        });

        row.innerHTML = `
            <div class="para-cell relative group leading-relaxed">
                <div class="para-actions flex items-center gap-1 mb-1">
                    <button type="button" data-action="insert" data-side="left" data-idx="${i}" title="Wstaw pusty akapit tutaj" class="px-1.5 py-0.5 rounded text-[11px] theme-secondary border theme-border theme-text-muted hover:opacity-100">
                        + Pusty
                    </button>
                    ${i < state.leftParagraphs.length - 1 ? `
                    <button type="button" data-action="merge" data-side="left" data-idx="${i}" title="Połącz z następnym akapitem" class="px-1.5 py-0.5 rounded text-[11px] theme-secondary border theme-border theme-text-muted hover:opacity-100">
                        ⤓ Połącz
                    </button>` : ""}
                </div>
                <p class="${leftText ? "" : "italic opacity-30 text-sm"}">${leftText ? escapeHtml(leftText) : "(pusty akapit)"}</p>
            </div>
            <div class="para-cell relative group leading-relaxed md:border-l md:pl-6 theme-border">
                <div class="para-actions flex items-center gap-1 mb-1">
                    <button type="button" data-action="insert" data-side="right" data-idx="${i}" title="Wstaw pusty akapit tutaj" class="px-1.5 py-0.5 rounded text-[11px] theme-secondary border theme-border theme-text-muted hover:opacity-100">
                        + Pusty
                    </button>
                    ${i < state.rightParagraphs.length - 1 ? `
                    <button type="button" data-action="merge" data-side="right" data-idx="${i}" title="Połącz z następnym akapitem" class="px-1.5 py-0.5 rounded text-[11px] theme-secondary border theme-border theme-text-muted hover:opacity-100">
                        ⤓ Połącz
                    </button>` : ""}
                </div>
                <p class="right-text-content ${state.blurTranslation ? "blur-translation" : ""} ${rightText ? "" : "italic opacity-30 text-sm"}">${rightText ? escapeHtml(rightText) : "(pusty akapit)"}</p>
            </div>
        `;
        alignedFrag.appendChild(row);
    }
    el.alignedContainer.innerHTML = "";
    el.alignedContainer.appendChild(alignedFrag);

    // 2. Tryb: Dwie niezależne kolumny
    const leftFrag = document.createDocumentFragment();
    state.leftParagraphs.forEach((text, i) => {
        const p = document.createElement("p");
        p.className = `paragraph-col px-3 py-2 rounded-lg border-l-4 border-transparent leading-relaxed cursor-pointer transition ${i === state.activeIndex ? "active-col" : ""}`;
        p.dataset.colIndex = i;
        p.textContent = text || " ";
        p.addEventListener("click", () => setActiveParagraph(i));
        leftFrag.appendChild(p);
    });
    el.colLeftScroll.innerHTML = "";
    el.colLeftScroll.appendChild(leftFrag);

    const rightFrag = document.createDocumentFragment();
    state.rightParagraphs.forEach((text, i) => {
        const p = document.createElement("p");
        p.className = `paragraph-col px-3 py-2 rounded-lg border-l-4 border-transparent leading-relaxed cursor-pointer transition ${state.blurTranslation ? "blur-translation" : ""} ${i === state.activeIndex ? "active-col" : ""}`;
        p.dataset.colIndex = i;
        p.textContent = text || " ";
        p.addEventListener("click", () => {
            if (state.blurTranslation) p.classList.toggle("revealed");
            setActiveParagraph(i);
        });
        rightFrag.appendChild(p);
    });
    el.colRightScroll.innerHTML = "";
    el.colRightScroll.appendChild(rightFrag);
}

// Podpięcie zdarzeń
function setupEventListeners() {
    // Nawigacja
    el.btnHome.addEventListener("click", openHome);

    // Drag & Drop i kliknięcie w strefy plików
    [
        { zone: el.dropLeft, input: el.fileLeft, side: "left" },
        { zone: el.dropRight, input: el.fileRight, side: "right" }
    ].forEach(({ zone, input, side }) => {
        zone.addEventListener("click", () => input.click());
        input.addEventListener("change", (e) => handleFile(e.target.files[0], side));

        ["dragenter", "dragover"].forEach(evt => {
            zone.addEventListener(evt, (e) => {
                e.preventDefault();
                zone.classList.add("drag-over");
            });
        });
        ["dragleave", "drop"].forEach(evt => {
            zone.addEventListener(evt, (e) => {
                e.preventDefault();
                zone.classList.remove("drag-over");
            });
        });
        zone.addEventListener("drop", (e) => {
            const file = e.dataTransfer.files[0];
            handleFile(file, side);
        });
    });

    // Przycisk start
    el.btnStartReading.addEventListener("click", openReader);

    // Przycisk przykładowego tekstu
    el.btnLoadSample.addEventListener("click", () => {
        state.leftName = SAMPLE_LEFT_TITLE;
        state.rightName = SAMPLE_RIGHT_TITLE;
        state.leftParagraphs = parseTextToParagraphs(SAMPLE_LEFT_TEXT);
        state.rightParagraphs = parseTextToParagraphs(SAMPLE_RIGHT_TEXT);
        openReader();
        showToast("Załadowano fragment Małego Księcia (IT / PL)");
    });

    // Akcje korekty wyrównania (delegacja zdarzeń)
    el.alignedContainer.addEventListener("click", (e) => {
        const btn = e.target.closest("button[data-action]");
        if (!btn) return;
        e.stopPropagation();
        const action = btn.dataset.action;
        const side = btn.dataset.side;
        const idx = Number(btn.dataset.idx);
        if (action === "insert") insertEmptyParagraph(side, idx);
        if (action === "merge") mergeWithNext(side, idx);
    });

    // Przełączanie trybu widoku
    el.modeAligned.addEventListener("click", () => {
        state.viewMode = "aligned";
        updateViewModeUI();
    });
    el.modeColumns.addEventListener("click", () => {
        state.viewMode = "columns";
        updateViewModeUI();
    });

    // Synchronizacja przewijania w trybie kolumn
    el.btnSyncScroll.addEventListener("click", () => {
        state.syncScroll = !state.syncScroll;
        updateViewModeUI();
        showToast(state.syncScroll ? "Synchronizacja przewijania włączona" : "Synchronizacja przewijania wyłączona");
    });

    el.colLeftScroll.addEventListener("scroll", () => {
        if (!state.syncScroll || isScrollingSync) return;
        isScrollingSync = true;
        const ratio = el.colLeftScroll.scrollTop / Math.max(1, el.colLeftScroll.scrollHeight - el.colLeftScroll.clientHeight);
        el.colRightScroll.scrollTop = ratio * (el.colRightScroll.scrollHeight - el.colRightScroll.clientHeight);
        setTimeout(() => { isScrollingSync = false; }, 10);
    });

    el.colRightScroll.addEventListener("scroll", () => {
        if (!state.syncScroll || isScrollingSync) return;
        isScrollingSync = true;
        const ratio = el.colRightScroll.scrollTop / Math.max(1, el.colRightScroll.scrollHeight - el.colRightScroll.clientHeight);
        el.colLeftScroll.scrollTop = ratio * (el.colLeftScroll.scrollHeight - el.colLeftScroll.clientHeight);
        setTimeout(() => { isScrollingSync = false; }, 10);
    });

    // Rozmiar czcionki
    el.btnFontDec.addEventListener("click", () => {
        if (state.fontSize > 12) {
            state.fontSize -= 2;
            applyTypography();
        }
    });
    el.btnFontInc.addEventListener("click", () => {
        if (state.fontSize < 32) {
            state.fontSize += 2;
            applyTypography();
        }
    });

    // Krój czcionki
    el.btnFontFamily.addEventListener("click", () => {
        state.fontFamily = state.fontFamily === "serif" ? "sans" : "serif";
        applyTypography();
    });

    // Ukrywanie / pokazywanie tłumaczenia
    el.btnToggleBlur.addEventListener("click", () => {
        state.blurTranslation = !state.blurTranslation;
        el.blurLabel.textContent = state.blurTranslation ? "Pokaż tłumaczenie" : "Ukryj tłumaczenie";
        // Lucide podmienia <i> na <svg>, więc element trzeba pobrać na nowo
        document.getElementById("blur-icon").setAttribute("data-lucide", state.blurTranslation ? "eye-off" : "eye");
        lucide.createIcons();
        renderReader();
    });

    // Zmiana motywów
    document.querySelectorAll("[data-set-theme]").forEach(btn => {
        btn.addEventListener("click", () => {
            applyTheme(btn.dataset.setTheme);
        });
    });
}

// Uruchomienie aplikacji
init();
