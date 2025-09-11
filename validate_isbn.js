export function validateISBN(input) {
    const isbn = input.replace(/[^0-9Xx]/g, '');

    // Validate ISBN-10
    if (/^\d{9}[\dXx]$/.test(isbn)) {
        let sum = 0;
        for (let i = 0; i < 9; i++) {
            sum += parseInt(isbn[i], 10) * (10 - i);
        }

        const checkChar = isbn[9].toUpperCase();
        const checkDigit = checkChar === 'X' ? 10 : parseInt(checkChar, 10);
        if (isNaN(checkDigit)) return false;

        sum += checkDigit;
        return sum % 11 === 0;
    }

    // Validate ISBN-13
    if (/^\d{13}$/.test(isbn)) {
        let sum = 0;
        for (let i = 0; i < 13; i++) {
            const digit = parseInt(isbn[i], 10);
            if (isNaN(digit)) return false;
            sum += digit * (i % 2 === 0 ? 1 : 3);
        }
        return sum % 10 === 0;
    }

    // Invalid format
    return false;
}
