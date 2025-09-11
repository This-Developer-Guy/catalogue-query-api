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

export async function queryGoogleISBN(title, year) {
    title = removeTrailingDot(title);
    const query = `intitle:${encodeURIComponent(title)}`;
    const url = `https://www.googleapis.com/books/v1/volumes?q=${query}&maxResults=40`;

    const t0 = performance.now();

    try {
        const resp = await fetch(url);
        if (!resp.ok) {
            return { isbns: [], ms: 0, numFound: 0 };
        }

        const json = await resp.json();
        const isbns = new Set();

        for (const item of json.items || []) {
            const info = item.volumeInfo;

            let fullRecordTitle = info.title;
            if (info.subtitle) {
                fullRecordTitle += `: ${info.subtitle}`;
            }

            if (title && fullRecordTitle && !titlesMatch(fullRecordTitle, title)) {
                console.warn(
                    `Title mismatch:\nRecord Title: ${fullRecordTitle}\nExpected Title: ${title}`
                );
                continue;
            }


            if (year && info.publishedDate) {
                const yearMatch = info.publishedDate.match(/\b(\d{4})\b/);
                if (!yearMatch || yearMatch[1] !== String(year)) {
                    console.warn(
                        `Year mismatch:\nRecord Year: ${info.publishedDate}\nExpected Year: ${year}`
                    );
                    continue;
                }
            }

            if (info.industryIdentifiers) {
                for (const id of info.industryIdentifiers) {
                    let cleaned = id.identifier.trim().replace(/\s+/g, "").replace(/-+/g, "-");
                    if (!cleaned.includes("-")) {
                        cleaned = await hyphenate_isbn(cleaned);
                    }
                    isbns.add(cleaned);
                }
            }
        }

        const t1 = performance.now();

        return {
            isbns: Array.from(isbns),
            ms: Math.round(t1 - t0),
            numFound: json.totalItems || 0
        };
    } catch (err) {
        console.error(err);
        return { isbns: [], ms: 0, numFound: 0 };
    }
}
