import { hyphenate_isbn } from './hyphenator.js';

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

async function extractIsbnsFromOLJSON(json, expectedTitle, expectedYear) {
    const allIsbns = [];

    for (const doc of json.docs || []) {

        if (expectedTitle && doc.title) {
            if (!titlesMatch(doc.title, expectedTitle)) {
                console.warn(
                    `Title mismatch:\nRecord Title: ${doc.title}\nExpected Title: ${expectedTitle}`
                );
                continue;
            }
        }

        if (expectedYear && doc.first_publish_year) {
            if (String(doc.first_publish_year) !== String(expectedYear)) {
                console.warn(
                    `Year mismatch:\nRecord Year: ${doc.first_publish_year}\nExpected Year: ${expectedYear}`
                );
                continue;
            }
        }

        const url = `https://openlibrary.org${doc.key}/editions.json`;
        const resp = await fetch(url);
        if (!resp.ok) continue;

        const editions = await resp.json();
        if (!editions.entries || editions.entries.length === 0) continue;

        const matchingEditions = editions.entries.filter(ed => {
            if (!expectedYear) return true;
            if (ed.publish_date) {
                const yearMatch = ed.publish_date.match(/\b(\d{4})\b/);
                return yearMatch && yearMatch[1] === String(expectedYear);
            }
            return false;
        });

        for (const ed of matchingEditions) {
            const isbns = [];

            if (ed.isbn_13) {
                for (const raw of ed.isbn_13) {
                    const cleaned = raw.trim().replace(/\s+/g, "").replace(/-+/g, "-");
                    if (cleaned.includes("-")) {
                        isbns.push(cleaned);
                    } else {
                        isbns.push(await hyphenate_isbn(cleaned));
                    }
                }
            }

            if (ed.isbn_10) {
                for (const raw of ed.isbn_10) {
                    const cleaned = raw.trim().replace(/\s+/g, "").replace(/-+/g, "-");
                    if (cleaned.includes("-")) {
                        isbns.push(cleaned);
                    } else {
                        isbns.push(await hyphenate_isbn(cleaned));
                    }
                }
            }

            if (isbns.length > 0) {
                allIsbns.push(...isbns);
            }
        }
    }

    return [...new Set(allIsbns)];
}

export async function queryOLISBN(title, year) {
    title = removeTrailingDot(title);
    const url = `https://openlibrary.org/search.json?title=${encodeURIComponent(title)}`;

    try {
        const resp = await fetch(url);
        if (!resp.ok) {
            return { isbns: [], ms: 0, numFound: 0 };
        }
        const json = await resp.json();
        const isbns = await extractIsbnsFromOLJSON(json, title, year);
        return { isbns: isbns, ms: 0, numFound: json.numFound };
    } catch (err) {
        console.error(err);
        return { isbns: [], ms: 0, numFound: 0 };
    }
}