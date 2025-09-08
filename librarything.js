// This is a workaround to the normal api, because it requires auth usually, currently unable to work due to CORS
import { hyphenate_isbn } from './hyphenator.js';

// Inspired by https://www.librarything.com/js2/newsearch_lt2.js
async function libraryThingSearch(query) {
    const params = new URLSearchParams({
        search: query,
        searchtype: "newwork_titles",
        page: "1",
        sortchoice: "0",
        optionidpotential: "",
        optionidreal: "",
        randomnumber: Math.floor(Math.random() * 10000)
    });

    const url = `https://corsproxy.io/?url=https://www.librarything.com/ajax_newsearch.php?${params}`;
    const resp = await fetch(url, { credentials: "omit" });
    const data = await resp.json();

    console.log(atob(data.text));

    // decode base64 -> HTML
    const html = atob(data.text);

    const doc = new DOMParser().parseFromString(html, "text/html");

    const rows = doc.querySelectorAll("table.msg tr");

    const results = [];
    rows.forEach(row => {
        const link = row.querySelector("a[data-workid]");
        if (!link) return;

        const workId = link.getAttribute("data-workid");
        const workUrl = "https://corsproxy.io/?url=https://www.librarything.com" + link.getAttribute("href");
        const title = link.textContent.trim();

        const img = row.querySelector("img");
        const coverUrl = img ? img.src : "";

        let el = row.querySelector("p.si");
        const meta = el && el.textContent ? el.textContent.trim() : "";

        results.push({ workId, title, workUrl, coverUrl, meta });
    });

    return results;
}

async function fetchEditions(workUrl) {
    const resp = await fetch(workUrl, { credentials: "include" });
    if (!resp.ok) throw new Error(`Failed to fetch ${workUrl}: ${resp.status}`);
    const html = await resp.text();

    const doc = new DOMParser().parseFromString(html, "text/html");
    const rows = doc.querySelectorAll("table.newwork_editionstable tbody tr");

    const editions = [];
    rows.forEach(row => {
        let elTitle = row.querySelector(".ed_title");
        const title = elTitle && elTitle.textContent ? elTitle.textContent.trim() : "";

        let elAuthor = row.querySelector(".ed_author");
        const author = elAuthor && elAuthor.textContent ? elAuthor.textContent.trim() : "";

        let elIsbn = row.querySelector(".ed_isbn");
        const isbn = elIsbn && elIsbn.textContent ? elIsbn.textContent.replace(/\s+/g, " ").trim() : "";

        let elCopies = row.querySelector(".ed_copies");
        const copies = elCopies && elCopies.textContent ? elCopies.textContent.trim() : "0";

        editions.push({ title, author, isbn, copies });
    });

    return editions;
}

async function fetchAllEditions(results) {
    const allEditions = {};

    for (const result of results) {
        console.log(result);
        const workUrl = `https://corsproxy.io/?url=https://www.librarything.com/work/${result.workId}/editions`;
        try {
            const editions = await fetchEditions(workUrl);
            allEditions[result.workId] = editions;
        } catch (err) {
            console.error(`Failed to fetch editions for ${result.workId}:`, err);
            allEditions[result.workId] = [];
        }
    }

    return allEditions;
}

async function fetchYear(workUrl) {
    let year_string = "";
    let html = await (await fetch(workUrl)).text();
    let doc = new DOMParser().parseFromString(html, "text/html");
    [...doc.querySelectorAll(".fact")]
    .filter(el => el.innerText.trim() === "Published")
        .forEach(el => {
            year_string = el.nextElementSibling;
        });
    return parseInt(year_string);
}

function titlesMatch(titleA, titleB) {
    return normalizeString(titleA) === normalizeString(titleB);
}

function removeTrailingDot(str) {
    return str.endsWith(".") ? str.slice(0, -1) : str;
}

function normalizeString(str) {
    return str
        .toLowerCase()
        .replace(/[\p{P}\p{S}]/gu, "")
        .replace(/\s+/g, " ")
        .trim();
}

export async function queryLTISBN(title, year) {
    title = removeTrailingDot(title);

    let results;
    try {
        results = await libraryThingSearch(title);
    } catch (err) {
        console.error("LibraryThing search failed:", err);
        return { isbns: [], ms: 0, numFound: 0 };
    }

    console.log(results);

    if (!results || results.length === 0) return { isbns: [], ms: 0, numFound: 0 };

    let allEditions;
    try {
        allEditions = await fetchAllEditions(results);
    } catch (err) {
        console.error("Fetching editions failed:", err);
        return { isbns: [], ms: 0, numFound: results.length };
    }

    const allIsbns = [];

    for (const result of results) {
        if (!titlesMatch(result.title, title)) continue;
        if (year) {
            let fetched_year = fetchYear(results.workUrl);
            if (fetched_year != year) {
                continue;
            }
        }

        const editions = allEditions[result.workId] || [];
        for (const ed of editions) {
            for (const rawIsbn of[ed.isbn].flat().filter(Boolean)) {
                const cleaned = rawIsbn.trim().replace(/\s+/g, "").replace(/-+/g, "-");
                if (cleaned.includes("-")) {
                    allIsbns.push(cleaned);
                } else {
                    allIsbns.push(await hyphenate_isbn(cleaned));
                }
            }
        }
    }

    return { isbns: [...new Set(allIsbns)], ms: 0, numFound: results.length };
}