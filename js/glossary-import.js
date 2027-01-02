// Import słowniczka z pliku CSV
const imp = {
    btn: document.getElementById("glossary-import"),
    file: document.getElementById("glossary-import-file"),
    status: document.getElementById("glossary-status")
};

const CSV_HEADERS = {
    word: ["słowo", "word"],
    translation: ["tłumaczenie", "translation"],
    example: ["przykład", "example"],
    exampleTranslation: ["tłumaczenie przykładu", "example translation"],
    book: ["książka", "book"],
    wordLang: ["język słowa", "word language"],
    translationLang: ["język tłumaczenia", "translation language"]
};

// Excel potrafi zapisać CSV w kodowaniu Windows-1250 zamiast UTF-8
function decodeCsv(buffer) {
    try {
        return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    } catch (e) {
        return new TextDecoder("windows-1250").decode(buffer);
    }
}

// Najczęstszy separator w pierwszym wierszu, z pominięciem tekstu w cudzysłowach
function detectSeparator(text) {
    const firstLine = text.replace(/"(?:[^"]|"")*"/g, "").trimStart().split(/\r|\n/, 1)[0];
    const count = separator => firstLine.split(separator).length;
    return [";", ",", "\t"].reduce((best, s) => count(s) > count(best) ? s : best);
}

// Obsługuje cudzysłowy, podwojone cudzysłowy i entery wewnątrz pól
function parseCsv(text) {
    const separator = detectSeparator(text);
    const rows = [];
    let row = [];
    let field = "";
    let quoted = false;
    const endField = () => { row.push(field.trim()); field = ""; };
    const endRow = () => {
        endField();
        if (row.some(Boolean)) rows.push(row);
        row = [];
    };

    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (quoted) {
            if (ch !== '"') field += ch;
            else if (text[i + 1] === '"') { field += '"'; i++; }
            else quoted = false;
        } else if (ch === '"' && !field.trim()) {
            field = "";
            quoted = true;
        } else if (ch === separator) endField();
        else if (ch === "\n" || ch === "\r") endRow();
        else field += ch;
    }
    endRow();
    return rows;
}

// „włoski” lub „IT” → „it”; nieznany język zostaje bez zmian
function languageCode(value) {
    const name = value.toLocaleLowerCase();
    return Object.keys(LANGUAGES).find(code => code === name || LANGUAGES[code] === name) || value;
}

// Kolumny rozpoznaje po nagłówkach, a bez nagłówków po kolejności
function csvToEntries(text) {
    const rows = parseCsv(text);
    let columns = Object.fromEntries(Object.keys(CSV_HEADERS).map((key, index) => [key, index]));

    const header = (rows[0] || []).map(name => name.toLocaleLowerCase());
    const find = key => header.findIndex(name => CSV_HEADERS[key].includes(name));
    if (find("word") >= 0 && find("translation") >= 0) {
        columns = Object.fromEntries(Object.keys(columns).map(key => [key, find(key)]));
        rows.shift();
    }
    return rows.map(row => {
        const entry = Object.fromEntries(
            Object.entries(columns).map(([key, index]) => [key, row[index] || ""])
        );
        entry.wordLang = languageCode(entry.wordLang);
        entry.translationLang = languageCode(entry.translationLang);
        return entry;
    });
}

function importEntries(entries) {
    const keyOf = entry => JSON.stringify([entry.word, entry.translation].map(v => v.toLocaleLowerCase()));
    const known = new Set(glossary.map(keyOf));
    const added = [];
    let duplicates = 0;
    let incomplete = 0;

    entries.forEach(entry => {
        if (!entry.word || !entry.translation) { incomplete++; return; }
        if (known.has(keyOf(entry))) { duplicates++; return; }
        known.add(keyOf(entry));
        added.push({ id: newEntryId(), ...entry, addedAt: Date.now() });
    });

    if (added.length && !commitGlossary([...added, ...glossary])) return "Import się nie powiódł.";
    return [
        `Dodane wpisy: ${added.length}.`,
        duplicates && `Pominięte, bo już są w słowniczku: ${duplicates}.`,
        incomplete && `Pominięte, bo brakuje słowa lub tłumaczenia: ${incomplete}.`
    ].filter(Boolean).join(" ");
}

async function importFile(file) {
    if (!file) return;
    try {
        const entries = csvToEntries(decodeCsv(await file.arrayBuffer()));
        imp.status.textContent = entries.length ? importEntries(entries) : "W pliku nie ma żadnych wpisów.";
    } catch (e) {
        imp.status.textContent = "Nie udało się odczytać pliku.";
    }
}

imp.btn.addEventListener("click", () => imp.file.click());
imp.file.addEventListener("change", async () => {
    await importFile(imp.file.files[0]);
    imp.file.value = ""; // pozwala wybrać ten sam plik ponownie
});
gl.listDialog.addEventListener("close", () => { imp.status.textContent = ""; });
