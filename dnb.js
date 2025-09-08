function extractHyphenIsbnsFromSruXML(xmlText, expectedTitle, expectedYear) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlText, "application/xml");

    const recordNodes = doc.getElementsByTagName("record");
    const ns = "http://purl.org/dc/elements/1.1/";

    const allIsbns = [];

    for (const record of recordNodes) {
        const identifiers = record.getElementsByTagNameNS(ns, "identifier");
        const isbns = [];

        const regex = /\b(?:97[89]-\d{1,5}-\d{1,7}-\d{1,7}-[\dX]|\d{1,5}-\d{1,7}-\d{1,7}-[\dX])\b/g;
        for (const node of identifiers) {
            const type = node.getAttribute("xsi:type");
            if (type === "tel:ISBN") {
                const raw = node.textContent.trim();
                const matches = raw.match(regex);
                if (matches) {
                    for (let m of matches) {
                        const cleaned = m.replace(/\s+/g, "").replace(/-+/g, "-");
                        isbns.push(cleaned);
                    }
                }
            }
        }

        const titleNode = record.getElementsByTagNameNS(ns, "title")[0];
        if (titleNode && expectedTitle) {
            const recordTitle = titleNode.textContent.trim();
            if (!titlesMatch(recordTitle, expectedTitle)) {
                console.warn(
                    `Title mismatch:\nRecord Title: ${recordTitle}\nExpected Title: ${expectedTitle}`
                );
                continue;
            }
        }
        const yearNode = record.getElementsByTagNameNS(ns, "date")[0] ||
            record.getElementsByTagNameNS(ns, "year")[0];
        if (yearNode && expectedYear) {
            const yearMatches = yearNode.textContent.match(/\b(\d{4})\b/);
            if (yearMatches) {
                const recordYear = yearMatches[1];
                if (recordYear !== String(expectedYear)) {
                    console.warn(
                        `Year mismatch:\nRecord Year: ${recordYear}\nExpected Year: ${expectedYear}`
                    );
                    continue;
                }
            }
        }

        if (isbns.length > 0) {
            allIsbns.push(...isbns);
        }
    }

    return {
        'isbns': [...new Set(allIsbns)],
        'numFound': recordNodes.length
    };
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

export async function queryDNBISBN(title, year, number) {
    title = removeTrailingDot(title);
    const url = `https://corsproxy.io/?url=https://services.dnb.de/sru/dnb?version=1.1&operation=searchRetrieve&query=title=${encodeURIComponent(title)}&recordSchema=oai_dc&maximumRecords=${number.toString()}`;
    try {
        const resp = await fetch(url);
        if (!resp.ok) {
            return { isbns: [], ms: 0, numFound: 0 };
        }
        const xmlText = await resp.text();
        const data = extractHyphenIsbnsFromSruXML(xmlText, title, year);
        return { isbns: data['isbns'], ms: 0, numFound: data['numFound'] };
    } catch {
        return { isbns: [], ms: 0, numFound: 0 };
    }
}