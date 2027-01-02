// Słowniczek: słowa zaznaczone w czytniku wraz z tłumaczeniem i przykładem
const GLOSSARY_KEY = "bilingua_glossary";
const MAX_SELECTION_LENGTH = 100;
const LANGUAGES = {
    en: "angielski", cs: "czeski", fr: "francuski", es: "hiszpański", nl: "niderlandzki",
    de: "niemiecki", pl: "polski", pt: "portugalski", ru: "rosyjski", sv: "szwedzki",
    uk: "ukraiński", it: "włoski"
};

const gl = {
    btnOpen: document.getElementById("btn-glossary"),
    count: document.getElementById("glossary-count"),
    btnAddSelection: document.getElementById("btn-add-selection"),
    listDialog: document.getElementById("glossary-dialog"),
    search: document.getElementById("glossary-search"),
    list: document.getElementById("glossary-list"),
    btnNew: document.getElementById("glossary-new"),
    btnExport: document.getElementById("glossary-export"),
    formDialog: document.getElementById("entry-dialog"),
    form: document.getElementById("entry-form"),
    formTitle: document.getElementById("entry-title"),
    word: document.getElementById("entry-word"),
    translation: document.getElementById("entry-translation"),
    example: document.getElementById("entry-example"),
    exampleTranslation: document.getElementById("entry-example-translation"),
    wordLang: document.getElementById("entry-word-lang"),
    translationLang: document.getElementById("entry-translation-lang"),
    context: document.getElementById("entry-context"),
    contextLabel: document.getElementById("entry-context-label"),
    contextText: document.getElementById("entry-context-text")
};

let glossary = loadGlossary();
let pendingSelection = null;
let editedId = null;
let editedBook = "";

// Zapis i odczyt
function loadGlossary() {
    try {
        const data = JSON.parse(localStorage.getItem(GLOSSARY_KEY));
        return Array.isArray(data) ? data : [];
    } catch (e) {
        return [];
    }
}

// Zapisuje nową wersję listy; przy błędzie zostawia poprzednią
function commitGlossary(next) {
    try {
        localStorage.setItem(GLOSSARY_KEY, JSON.stringify(next));
    } catch (e) {
        alert("Nie udało się zapisać słowniczka w pamięci przeglądarki.");
        return false;
    }
    glossary = next;
    renderGlossary();
    return true;
}

function newEntryId() {
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

// Usuwa cudzysłowy i interpunkcję z brzegów zaznaczenia
function cleanWord(text) {
    return text
        .replace(/\s+/g, " ")
        .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
}

function languageName(code) {
    return LANGUAGES[code] || code || "";
}

function splitSentences(text) {
    if (!("Segmenter" in Intl)) return [{ segment: text, index: 0 }];
    return [...new Intl.Segmenter(undefined, { granularity: "sentence" }).segment(text)];
}

// Zdanie z podanej pozycji i jego odpowiednik w drugim języku.
// Odpowiednik podajemy tylko dla akapitów jednozdaniowych: w dłuższych kolejność zdań
// w przekładzie bywa inna i łatwo o błędną parę.
function sentencePairAt(text, offset, otherText) {
    const sentences = splitSentences(text);
    const others = splitSentences(otherText);
    const next = sentences.findIndex(s => s.index > offset);
    const i = (next < 0 ? sentences.length : next) - 1;
    return {
        sentence: sentences[i].segment.trim(),
        otherSentence: sentences.length === 1 && others.length === 1 ? otherText.trim() : ""
    };
}

// Odczytuje zaznaczenie, o ile mieści się w jednym akapicie książki
function readSelection() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;

    const range = sel.getRangeAt(0);
    const startNode = range.startContainer;
    const startEl = startNode.nodeType === Node.ELEMENT_NODE ? startNode : startNode.parentElement;
    const p = startEl && startEl.closest("#aligned-container p, .paragraph-col");
    if (!p || !p.contains(range.endContainer)) return null;

    const raw = sel.toString();
    const text = cleanWord(raw);
    if (!text || text.length > MAX_SELECTION_LENGTH) return null;

    const row = p.closest(".paragraph-row");
    const index = Number(row ? row.dataset.rowIndex : p.dataset.colIndex);
    const isRight = p.matches(".right-text-content") || el.colRightScroll.contains(p);
    const paragraph = (isRight ? state.rightParagraphs : state.leftParagraphs)[index];
    if (!paragraph) return null; // np. napis „(pusty akapit)”

    const before = document.createRange();
    before.setStart(p, 0);
    before.setEnd(range.startContainer, range.startOffset);
    const offset = before.toString().length + (raw.length - raw.trimStart().length);

    const otherParagraph = (isRight ? state.leftParagraphs : state.rightParagraphs)[index] || "";

    return {
        text,
        isRight,
        ...sentencePairAt(p.textContent, offset, otherParagraph),
        otherParagraph,
        rect: range.getBoundingClientRect()
    };
}

// Przycisk „Do słowniczka” przy zaznaczeniu
function hideSelectionButton() {
    pendingSelection = null;
    gl.btnAddSelection.hidden = true;
}

function updateSelectionButton() {
    pendingSelection = readSelection();
    gl.btnAddSelection.hidden = !pendingSelection;
    if (!pendingSelection) return;

    const { rect } = pendingSelection;
    if (rect.bottom < 0 || rect.top > window.innerHeight) {
        hideSelectionButton();
        return;
    }
    const { offsetWidth: w, offsetHeight: h } = gl.btnAddSelection;
    const left = Math.min(Math.max(8, rect.left + rect.width / 2 - w / 2), window.innerWidth - w - 8);
    // Pod zaznaczeniem, a gdy brakuje miejsca, nad nim
    const top = rect.bottom + h + 16 < window.innerHeight ? rect.bottom + 8 : rect.top - h - 8;
    gl.btnAddSelection.style.left = `${left}px`;
    gl.btnAddSelection.style.top = `${Math.max(8, top)}px`;
}

// Formularz wpisu
function openEntryForm(entry, context = null) {
    const { id = null, word = "", translation = "", example = "", exampleTranslation = "", book = "" } = entry;
    editedId = id;
    editedBook = book;
    setEntryLanguages(entry);
    gl.formTitle.textContent = id ? "Edytuj wpis" : "Dodaj do słowniczka";
    gl.word.value = word;
    gl.translation.value = translation;
    gl.example.value = example;
    gl.exampleTranslation.value = exampleTranslation;
    gl.context.hidden = !(context && context.text);
    if (context) {
        gl.contextLabel.textContent = context.label;
        gl.contextText.textContent = context.text;
    }
    clearSuggestions();
    gl.formDialog.showModal();
    (word ? gl.translation : gl.word).focus();
}

function addFromSelection() {
    const s = pendingSelection;
    if (!s) return;
    hideSelectionButton();
    window.getSelection().removeAllRanges();

    const context = {
        label: s.isRight ? "Ten akapit w oryginale" : "Ten akapit w tłumaczeniu",
        text: s.otherParagraph
    };
    const existing = !s.isRight && glossary.find(
        entry => entry.word.toLocaleLowerCase() === s.text.toLocaleLowerCase()
    );
    if (existing) {
        openEntryForm(existing, context);
        gl.formTitle.textContent = "To słowo już jest w słowniczku";
        return;
    }
    openEntryForm({
        word: s.isRight ? "" : s.text,
        translation: s.isRight ? s.text : "",
        example: s.isRight ? s.otherSentence : s.sentence,
        exampleTranslation: s.isRight ? s.sentence : s.otherSentence,
        book: state.leftName.replace(/\.txt$/i, "")
    }, context);
}

function submitEntry(e) {
    e.preventDefault();
    const values = {
        word: gl.word.value.trim(),
        translation: gl.translation.value.trim(),
        example: gl.example.value.trim(),
        exampleTranslation: gl.exampleTranslation.value.trim(),
        wordLang: gl.wordLang.value,
        translationLang: gl.translationLang.value
    };
    // Same spacje nie wystarczą w polach wymaganych
    const empty = !values.word ? gl.word : !values.translation ? gl.translation : null;
    if (empty) {
        empty.value = "";
        empty.reportValidity();
        return;
    }

    const next = editedId
        ? glossary.map(entry => entry.id === editedId ? { ...entry, ...values } : entry)
        : [{ id: newEntryId(), ...values, book: editedBook, addedAt: Date.now() }, ...glossary];
    if (!commitGlossary(next)) return;
    gl.formDialog.close();
    showToast(editedId ? "Zapisano zmiany" : `Dodano do słowniczka: ${values.word}`);
}

// Np. „włoski → polski · Il Piccolo Principe”
function entryDetails(entry) {
    const languages = [entry.wordLang, entry.translationLang].map(languageName).filter(Boolean).join(" → ");
    return [languages, entry.book].filter(Boolean).join(" · ");
}

// Lista wpisów
function renderGlossary() {
    gl.count.textContent = glossary.length;
    gl.btnExport.disabled = glossary.length === 0;

    const query = gl.search.value.trim().toLocaleLowerCase();
    const visible = glossary.filter(entry =>
        [entry.word, entry.translation, entry.example, entry.exampleTranslation, entry.book]
            .some(value => (value || "").toLocaleLowerCase().includes(query))
    );

    if (!visible.length) {
        gl.list.innerHTML = `<li class="glossary-empty theme-text-muted">${glossary.length
            ? "Brak wyników."
            : "Słowniczek jest pusty. Zaznacz słowo w tekście książki, aby je dodać."}</li>`;
        return;
    }
    gl.list.innerHTML = visible.map(entry => `
        <li class="glossary-item">
            <div class="glossary-item-body">
                <p><strong>${escapeHtml(entry.word)}</strong> — ${escapeHtml(entry.translation)}</p>
                ${entry.example ? `<p class="glossary-example">${escapeHtml(entry.example)}</p>` : ""}
                ${entry.exampleTranslation ? `<p class="glossary-example theme-text-muted">${escapeHtml(entry.exampleTranslation)}</p>` : ""}
                <p class="glossary-book theme-text-muted">${escapeHtml(entryDetails(entry))}</p>
            </div>
            <div class="glossary-item-actions">
                <button type="button" class="btn-secondary" data-glossary-action="edit" data-id="${escapeHtml(entry.id)}">Edytuj</button>
                <button type="button" class="btn-secondary" data-glossary-action="delete" data-id="${escapeHtml(entry.id)}">Usuń</button>
            </div>
        </li>`).join("");
}

function handleListClick(e) {
    const btn = e.target.closest("[data-glossary-action]");
    if (!btn) return;
    const entry = glossary.find(item => item.id === btn.dataset.id);
    if (!entry) return;
    if (btn.dataset.glossaryAction === "edit") {
        openEntryForm(entry);
    } else if (confirm(`Usunąć „${entry.word}” ze słowniczka?`)) {
        commitGlossary(glossary.filter(item => item.id !== entry.id));
    }
}

// Eksport do CSV (średnik i BOM, aby polski Excel poprawnie otworzył plik)
function glossaryToCsv() {
    const cell = value => `"${String(value || "").replace(/"/g, '""')}"`;
    const rows = glossary.map(entry => [
        entry.word, entry.translation, entry.example, entry.exampleTranslation, entry.book,
        languageName(entry.wordLang), languageName(entry.translationLang)
    ]);
    return "\uFEFF" + [["Słowo", "Tłumaczenie", "Przykład", "Tłumaczenie przykładu", "Książka", "Język słowa", "Język tłumaczenia"], ...rows]
        .map(row => row.map(cell).join(";"))
        .join("\r\n");
}

function exportGlossary() {
    const url = URL.createObjectURL(new Blob([glossaryToCsv()], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "bilingua-slowniczek.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Podpięcie zdarzeń
function setupGlossary() {
    let selectionTimeout;
    const scheduleUpdate = () => {
        clearTimeout(selectionTimeout);
        selectionTimeout = setTimeout(updateSelectionButton, 200);
    };
    const hideAndSchedule = () => {
        hideSelectionButton();
        scheduleUpdate();
    };
    document.addEventListener("selectionchange", scheduleUpdate);
    // Przewijanie przesuwa tekst spod przycisku, więc wraca on dopiero po zatrzymaniu
    window.addEventListener("scroll", hideAndSchedule, true);
    window.addEventListener("resize", hideAndSchedule);

    // Zaznaczanie tekstu nie powinno zmieniać aktywnego akapitu ani zamazywać tłumaczenia
    el.readerView.addEventListener("click", (e) => {
        if (!e.target.closest("button") && readSelection()) e.stopPropagation();
    }, true);

    gl.btnAddSelection.addEventListener("mousedown", (e) => e.preventDefault());
    gl.btnAddSelection.addEventListener("click", addFromSelection);

    gl.btnOpen.addEventListener("click", () => {
        gl.search.value = "";
        renderGlossary();
        gl.listDialog.showModal();
    });
    gl.search.addEventListener("input", renderGlossary);
    gl.list.addEventListener("click", handleListClick);
    gl.btnNew.addEventListener("click", () => openEntryForm({}));
    gl.btnExport.addEventListener("click", exportGlossary);
    gl.form.addEventListener("submit", submitEntry);
    document.querySelectorAll("[data-close-dialog]").forEach(btn => {
        btn.addEventListener("click", () => btn.closest("dialog").close());
    });

    // Zmiany z innej karty przeglądarki
    window.addEventListener("storage", (e) => {
        if (e.key !== GLOSSARY_KEY) return;
        glossary = loadGlossary();
        renderGlossary();
    });

    renderGlossary();
}

setupGlossary();
