import { queryDNBISBN } from './dnb.js';
import { queryGoogleISBN } from './google.js';
import { queryOLISBN } from './openlibrary.js';

export const providers = {
    "openlibrary": {
        function: queryOLISBN,
        short: "ol",
        name: "Open Library"
    },
    "dnb": {
        function: queryDNBISBN,
        short: "dnb",
        name: "DNB"
    },
    "google": {
        function: queryGoogleISBN,
        short: "gb",
        name: "Google Books"
    }
}

export async function queryDBISBN(db, title, year, number = 1000) {
    const dbs = db.split("&&").map(d => d.trim());
    let results = {};

    for (const providerName of dbs) {
        const provider = providers[providerName];
        if (provider) {
            const isbns = await provider.function(title, year, number);
            results[providerName] = isbns;
        }
    }

    const combined = [...new Set(Object.values(results).flatMap(r => r.isbns || r))];
    return {...results, combined };
}

export function getAllProviderCombinations() {
    const keys = Object.keys(providers);
    let combinations = [];

    const generateCombos = (arr, prefix = []) => {
        if (prefix.length > 0) {
            const id = prefix.join("&&");
            let name = prefix.length === keys.length ? "All" : prefix.map(k => providers[k].name).join(" & ");
            combinations.push({ name, id });
        }
        for (let i = 0; i < arr.length; i++) {
            generateCombos(arr.slice(i + 1), [...prefix, arr[i]]);
        }
    };

    generateCombos(keys);

    combinations.sort((a, b) => {
        if (a.name === "All") return -1;
        if (b.name === "All") return 1;
        if (a.id.split("&&").length !== b.id.split("&&").length) {
            return a.id.split("&&").length - b.id.split("&&").length;
        }
        return a.name.localeCompare(b.name);
    });

    return combinations;
}
