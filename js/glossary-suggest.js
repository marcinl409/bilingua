// Podpowiedzi tłumaczenia z serwisu MyMemory.
// Słowo jest wysyłane dopiero po kliknięciu „Podpowiedz”.
const SUGGEST_URL = "https://api.mymemory.translated.net/get";
const SUGGEST_LANGS_KEY = "bilingua_suggest_langs";
const SUGGEST_TIMEOUT = 10000;

const sug = {
    btn: document.getElementById("suggest-btn"),
    status: document.getElementById("suggest-status"),
    list: document.getElementById("suggest-list")
};
let suggestRequest = null;

// Języki są pamiętane osobno dla każdej książki; "" to ostatnio użyte
function loadSuggestLangs() {
    try {
        return JSON.parse(localStorage.getItem(SUGGEST_LANGS_KEY)) || {};
    } catch (e) {
        return {};
    }
}

function saveSuggestLangs() {
    const pair = [gl.wordLang.value, gl.translationLang.value];
    try {
        localStorage.setItem(SUGGEST_LANGS_KEY, JSON.stringify({ ...loadSuggestLangs(), "": pair, [editedBook]: pair }));
    } catch (e) {}
}

function clearSuggestions() {
    if (suggestRequest) suggestRequest.abort();
    suggestRequest = null;
    sug.btn.disabled = false;
    sug.status.textContent = "";
    sug.list.innerHTML = "";
}

// Języki wpisu, a gdy ich nie ma, ostatnio wybrane dla tej książki
function setEntryLanguages(entry) {
    const saved = loadSuggestLangs();
    const [wordLang, translationLang] = saved[editedBook] || saved[""] || ["it", "pl"];
    selectLanguage(gl.wordLang, entry.wordLang || wordLang);
    selectLanguage(gl.translationLang, entry.translationLang || translationLang);
}

// Język spoza listy (np. z importu) dopisuje, aby edycja go nie skasowała
function selectLanguage(select, code) {
    if (![...select.options].some(option => option.value === code)) select.add(new Option(code, code));
    select.value = code;
}

// Tylko tłumaczenia całego wyrażenia; słabsze dopasowania dotyczą innych zdań
function pickTranslations(data) {
    const seen = new Set();
    return (Array.isArray(data.matches) ? data.matches : [])
        .filter(match => match.match >= 0.8 && match.translation)
        .map(match => match.translation.trim())
        .filter(text => {
            const key = text.toLocaleLowerCase();
            return text && !seen.has(key) && seen.add(key);
        })
        .slice(0, 5);
}

async function fetchSuggestions() {
    const word = gl.word.value.trim();
    clearSuggestions();
    if (!word) {
        sug.status.textContent = "Najpierw wpisz słowo.";
        gl.word.focus();
        return;
    }
    if (gl.wordLang.value === gl.translationLang.value) {
        sug.status.textContent = "Wybierz dwa różne języki.";
        return;
    }

    const request = new AbortController();
    suggestRequest = request;
    const timeout = setTimeout(() => request.abort(), SUGGEST_TIMEOUT);
    sug.btn.disabled = true;
    sug.status.textContent = "Szukam…";

    let message = "";
    let translations = [];
    try {
        const params = new URLSearchParams({ q: word, langpair: `${gl.wordLang.value}|${gl.translationLang.value}` });
        const response = await fetch(`${SUGGEST_URL}?${params}`, { signal: request.signal, referrerPolicy: "no-referrer" });
        const data = await response.json();
        if (data.quotaFinished || response.status === 429 || Number(data.responseStatus) === 429) {
            message = "Dzienny limit podpowiedzi został wyczerpany.";
        } else if (Number(data.responseStatus) !== 200) {
            message = "Serwis tłumaczeń zwrócił błąd.";
        } else {
            translations = pickTranslations(data);
            message = translations.length ? "Kliknij, aby wstawić:" : "Brak podpowiedzi dla tego słowa.";
        }
    } catch (e) {
        message = "Nie udało się połączyć z serwisem tłumaczeń.";
    }
    clearTimeout(timeout);
    if (suggestRequest !== request) return; // formularz zamknięto lub zmieniono słowo

    clearSuggestions();
    sug.status.textContent = message;
    translations.forEach(text => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "btn-secondary";
        chip.textContent = text;
        chip.addEventListener("click", () => {
            gl.translation.value = text;
            gl.translation.focus();
        });
        sug.list.appendChild(chip);
    });
}

[gl.wordLang, gl.translationLang].forEach(select => {
    Object.entries(LANGUAGES).forEach(([code, name]) => select.add(new Option(name, code)));
    select.addEventListener("change", () => {
        saveSuggestLangs();
        clearSuggestions();
    });
});
sug.btn.addEventListener("click", fetchSuggestions);
gl.word.addEventListener("input", clearSuggestions);
// Zdarzenie przychodzi z opóźnieniem, więc formularz mógł już zostać otwarty ponownie
gl.formDialog.addEventListener("close", () => {
    if (!gl.formDialog.open) clearSuggestions();
});
