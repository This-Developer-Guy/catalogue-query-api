import { validateISBN } from './validate_isbn.js'

let isbnRanges = null;
let loadingPromise = null;

async function loadIsbnRanges() {
    if (isbnRanges) return isbnRanges;
    if (!loadingPromise) {
        loadingPromise = fetch("https://isbnbarcode.org/api/isbn-ranges.json")
            .then(resp => {
                if (!resp.ok) throw new Error(`Failed to fetch ISBN ranges: ${resp.status}`);
                return resp.json();
            })
            .then(data => {
                isbnRanges = data;
                return data;
            })
            .catch(err => {
                loadingPromise = null;
                throw err;
            });
    }
    return loadingPromise;
}

function findGroupAndRules(prefix, registrant) {
    const groups = isbnRanges.ISBNRangeMessage.RegistrationGroups.Group;
    for (const g of groups) {
        if (prefix.startsWith(g.Prefix.substring(0, 3))) {
            if (registrant.startsWith(g.Prefix.substring(4))) {
                return { group: g.Prefix.substring(4), rules: g.Rules.Rule };
            }
        }
    }
    return null;
}

function matchPublisher(registrantPart, rules) {
    for (const rule of rules) {
        const [low, high] = rule.Range.split("-");
        const length = parseInt(rule.Length, 10);
        const candidate = registrantPart.substring(0, length);
        if (candidate >= low && candidate <= high) {
            return { publisher: candidate, length };
        }
    }
    return null;
}

async function hyphenateIsbnLocal(raw) {
    const digits = raw.replace(/[^0-9X]/g, "");
    if (digits.length !== 13) throw new Error("Only ISBN-13 is supported");

    await loadIsbnRanges();

    const prefix = digits.substring(0, 3);
    const registrant = digits.substring(3, 12);
    const checkDigit = digits.slice(-1);

    const groupData = findGroupAndRules(prefix, registrant);
    if (!groupData) throw new Error("Local hyphenator failed: group not found");

    const rest = registrant.substring(groupData.group.length);
    const pubData = matchPublisher(rest, groupData.rules);
    if (!pubData) throw new Error("Local hyphenator failed: publisher not found");

    const publisher = pubData.publisher;
    const title = rest.substring(pubData.length);

    return [prefix, groupData.group, publisher, title, checkDigit]
        .filter(x => x.length > 0)
        .join("-");
}

async function hyphenateIsbnAPI(isbn) {
    const url = "https://corsproxy.io/?url=https://bookchecker.com/isbn";

    const body = new URLSearchParams();
    body.append("isbn", isbn);

    const resp = await fetch(url, {
        method: "POST",
        headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            "Accept": "application/json"
        },
        body: body.toString()
    });

    if (!resp.ok) throw new Error(`BookChecker API failed: ${resp.status}`);

    const data = await resp.json();
    if (!data.hyphenean) throw new Error("BookChecker API returned invalid data");
    if (!data.hyphenisbn) throw new Error("BookChecker API returned invalid data");
    if (isbn.length > 10) {
        return data.hyphenean;
    } else {
        return data.hyphenisbn;
    }
}


export async function hyphenate_isbn(isbn) {
    if (validateISBN(isbn)) {
        try {
            return await hyphenateIsbnLocal(isbn);
        } catch (err) {
            console.warn("Local hyphenator failed, using BookChecker API:", err.message);
            return await hyphenateIsbnAPI(isbn);
        }
    } else {
        throw new Error("Invalid ISBN");
    }
}
