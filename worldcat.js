const WORLDCAT_BASE_LINK = "https://corsproxy.io/?url=https://search.worldcat.org"
const WORLDCAT_SEARCH_LINK = "https://corsproxy.io/?url=https://search.worldcat.org/de/search?q="
const TAG = "a";
const CLASSES = [
    "MuiTypography-root",
    "MuiTypography-inherit",
    "MuiLink-root",
    "MuiLink-underlineAlways",
    "tss-1cxpzkn-root",
    "mui-5kyvcw"
];
const ATTR = "data-testid";
const ATTRPREFIX = "title";
const LINKSELECTOR = `${TAG}.${CLASSES.join(".")}[${ATTR}^="${ATTRPREFIX}"]`;
const LINKATTR = "href";

const ISBN_TAG = "span";
const ISBN_ATTR = "aria-labelledby";
const ISBN_PREFIX = "isbn";
const ISBN_SELECTOR = `${ISBN_TAG}[${ISBN_ATTR}^="${ISBN_PREFIX}"]`;
const ISBN_CONTENT_ELEMENT = "span";
const ISBN_ATTR_TO_READ = "textContent";

function _get_all_links(doc) {
    let full_links = [];
    let links = doc.querySelectorAll(LINKSELECTOR);
    for (let link of links) {
        let url = link["href"];
        full_links.push(url);
    }
    return full_links;
}

function _get_isbns(doc) {
    const isbnElement = doc.querySelector(ISBN_SELECTOR);
    if (!isbnElement) return [];
    const isbn_text_content = isbnElement.getElementsByTagName(ISBN_CONTENT_ELEMENT)[0][ISBN_ATTR_TO_READ];
    return isbn_text_content
        .split(",")
        .map(item => item.trim())
        .filter(item => item);
}

async function queryWorldCat(title) {
    const searchUrl = `${WORLDCAT_SEARCH_LINK}${encodeURIComponent(searchTerm)}`;

    const res = await fetch(searchUrl);
    const htmlText = await res.text();

    const parser = new DOMParser();
    const doc = parser.parseFromString(htmlText, "text/html");

    const links = _get_all_links(doc);

    const allIsbns = [];

    for (let link of links) {
        try {
            const bookRes = await fetch(link);
            const bookHtml = await bookRes.text();
            const bookDoc = parser.parseFromString(bookHtml, "text/html");

            const isbns = _get_isbns(bookDoc);
            allIsbns.push({ link, isbns });
        } catch (e) {
            console.error("Failed to fetch book page:", link, e);
        }
    }

    return { links, allIsbns };
}