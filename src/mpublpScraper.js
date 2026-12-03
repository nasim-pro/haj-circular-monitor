import axios from "axios";
import { load } from "cheerio";

const BASE_URL = "https://mpublp.ac.in/";
const NOTIFICATIONS_URL =
    "https://mpublp.ac.in/notification-related-to-exams-admission";

// Do not process anything before 2026.
const MIN_DATE = "2026-01-01";

const USER_AGENT =
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 " +
    "(KHTML, like Gecko) Chrome/120.0 Safari/537.36";

const MONTHS = {
    jan: 1,
    feb: 2,
    mar: 3,
    apr: 4,
    may: 5,
    jun: 6,
    jul: 7,
    aug: 8,
    sep: 9,
    oct: 10,
    nov: 11,
    dec: 12
};

function createCookieJar() {
    const cookies = new Map();

    return {
        store(setCookieHeaders) {
            if (!setCookieHeaders) {
                return;
            }

            const headers = Array.isArray(setCookieHeaders)
                ? setCookieHeaders
                : [setCookieHeaders];

            for (const header of headers) {
                const pair = header.split(";")[0];
                const separator = pair.indexOf("=");

                if (separator === -1) {
                    continue;
                }

                const name = pair.slice(0, separator).trim();
                const value = pair.slice(separator + 1).trim();

                if (name) {
                    cookies.set(name, value);
                }
            }
        },

        toHeader() {
            return [...cookies.entries()]
                .map(([name, value]) => `${name}=${value}`)
                .join("; ");
        }
    };
}

/**
 * Scrapes the MP UBLP exam/admission notification page.
 *
 * The site sets a CSRF/session cookie on its home page, so we
 * open the home page first and reuse those cookies on the
 * notifications page.
 *
 * @returns {Promise<Array<{
 *   number: string,
 *   date: string,
 *   dateText: string,
 *   title: string,
 *   pdfUrl: string,
 *   pageIndex: number
 * }>>}
 */
export async function scrapeExamNotifications() {
    const timeout = Number(
        process.env.REQUEST_TIMEOUT_MS || 30000
    );

    const cookieJar = createCookieJar();

    /*
     * Step 1: open the home page so the site can set its
     * session/CSRF cookies.
     */
    const homeResponse = await axios.get(BASE_URL, {
        timeout,
        headers: {
            "User-Agent": USER_AGENT,
            Accept: "text/html,application/xhtml+xml"
        }
    });

    cookieJar.store(homeResponse.headers["set-cookie"]);

    /*
     * Step 2: request the notifications page with the cookies
     * and referer from the home page.
     */
    const cookieHeader = cookieJar.toHeader();

    const response = await axios.get(NOTIFICATIONS_URL, {
        timeout,
        headers: {
            "User-Agent": USER_AGENT,
            Accept: "text/html,application/xhtml+xml",
            Referer: BASE_URL,
            ...(cookieHeader ? { Cookie: cookieHeader } : {})
        }
    });

    const $ = load(response.data);

    let rows = $("#newsTable tbody tr");

    if (rows.length === 0) {
        rows = $("table tbody tr");
    }

    const notifications = [];

    rows.each((index, row) => {
        const cells = $(row).find("td");

        if (cells.length < 3) {
            return;
        }

        const number = $(cells[0]).text().trim();

        /*
         * Column layout:
         *   0 = serial number
         *   1 = image
         *   2 = title + date (inside the same anchor)
         */
        const anchor = $(cells[2]).find("a").first();

        const title = anchor
            .find("p")
            .first()
            .text()
            .replace(/\s+/g, " ")
            .trim();

        const dateText = anchor
            .find("small")
            .first()
            .text()
            .trim();

        const href = anchor.attr("href");

        if (!title || !dateText || !href) {
            return;
        }

        const date = normalizeDate(dateText);

        if (!date) {
            console.warn(
                `Skipping MP UBLP notification #${number}: invalid date "${dateText}"`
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

        notifications.push({
            number,
            date,
            dateText,
            title,
            pdfUrl: new URL(href, NOTIFICATIONS_URL).href,
            pageIndex: index
        });
    });

    if (notifications.length === 0) {
        throw new Error(
            "No MP UBLP exam notifications from 2026 or later were found."
        );
    }

    /*
     * The page lists notifications newest first. Keep that
     * order so the newest notification is always at index 0.
     */
    return notifications;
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
     * DD Mon YYYY (e.g. 01 Dec 2026)
     */
    match = dateText.match(
        /^(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})$/
    );

    if (match) {
        const [, day, monthName, year] = match;

        const month = MONTHS[
            monthName.slice(0, 3).toLowerCase()
        ];

        if (month) {
            return formatDate(
                Number(year),
                month,
                Number(day)
            );
        }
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
