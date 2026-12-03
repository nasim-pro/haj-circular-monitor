import axios from "axios";
import { load } from "cheerio";

const CIRCULARS_URL = "https://hajcommittee.gov.in/circulars";

// Do not process anything before 2026.
const MIN_DATE = "2026-01-01";

export async function scrapeCirculars() {
    const timeout = Number(
        process.env.REQUEST_TIMEOUT_MS || 30000
    );

    const response = await axios.get(CIRCULARS_URL, {
        timeout,
        headers: {
            "User-Agent":
                "Mozilla/5.0 (compatible; HajCircularMonitor/1.0)"
        }
    });

    const $ = load(response.data);

    const circulars = [];

    $("table tbody tr").each((_, row) => {
        const cells = $(row).find("td");

        if (cells.length < 4) {
            return;
        }

        const number = $(cells[1]).text().trim();
        const dateText = $(cells[2]).text().trim();

        const link = $(cells[3]).find("a").first();

        const subject = link.text().trim();
        const href = link.attr("href");

        if (!number || !dateText || !subject || !href) {
            return;
        }

        /*
         * Convert the website date into YYYY-MM-DD.
         *
         * Expected website format:
         * DD.MM.YYYY
         *
         * Also handles:
         * DD-MM-YYYY
         * DD/MM/YYYY
         * YYYY-MM-DD
         */
        const date = normalizeDate(dateText);

        if (!date) {
            console.warn(
                `Skipping Circular #${number}: invalid date "${dateText}"`
            );

            return;
        }

        /*
         * IMPORTANT:
         *
         * Anything before 2026 is completely ignored.
         */
        if (date < MIN_DATE) {
            return;
        }

        const pdfUrl = new URL(
            href,
            CIRCULARS_URL
        ).href;

        circulars.push({
            number,
            date,
            subject,
            pdfUrl
        });
    });

    if (circulars.length === 0) {
        throw new Error(
            "No circulars from 2026 or later were found."
        );
    }

    return circulars;
}

function normalizeDate(value) {
    const dateText = value.trim();

    /*
     * Already YYYY-MM-DD
     */
    let match = dateText.match(
        /^(\d{4})-(\d{1,2})-(\d{1,2})$/
    );

    if (match) {
        const [, year, month, day] = match;

        return formatDate(
            Number(year),
            Number(month),
            Number(day)
        );
    }

    /*
     * DD.MM.YYYY
     * DD-MM-YYYY
     * DD/MM/YYYY
     */
    match = dateText.match(
        /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/
    );

    if (match) {
        const [, day, month, year] = match;

        return formatDate(
            Number(year),
            Number(month),
            Number(day)
        );
    }

    return null;
}

function formatDate(year, month, day) {
    const date = new Date(
        Date.UTC(year, month - 1, day)
    );

    /*
     * Validate that JavaScript didn't roll the date
     * into another month/day.
     */
    if (
        date.getUTCFullYear() !== year ||
        date.getUTCMonth() !== month - 1 ||
        date.getUTCDate() !== day
    ) {
        return null;
    }

    return [
        String(year).padStart(4, "0"),
        String(month).padStart(2, "0"),
        String(day).padStart(2, "0")
    ].join("-");
}