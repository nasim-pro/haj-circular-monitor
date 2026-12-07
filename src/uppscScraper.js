import axios from "axios";
import { load } from "cheerio";

const BASE_URL = "https://uppsc.up.nic.in/";
const NOTIFICATIONS_URL =
    "https://uppsc.up.nic.in/CandidatePages/Notifications.aspx";

// Do not process anything before 2026.
const MIN_DATE = "2026-01-01";

const USER_AGENT =
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 " +
    "(KHTML, like Gecko) Chrome/120.0 Safari/537.36";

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
 * Scrapes the UPPSC online application notification table.
 *
 * The site sets session cookies on its home page, so we open
 * the home page first and reuse those cookies on the
 * notifications page.
 *
 * @returns {Promise<Array<{
 *   advertisementNumber: string,
 *   advertisementId: string,
 *   advertisementDate: string,
 *   advertisementDateText: string,
 *   mode: string,
 *   examinationName: string,
 *   applicationStartDateText: string,
 *   applicationLastDateText: string,
 *   feeDepositionLastDateText: string,
 *   feeReconciliationLastDateText: string,
 *   modificationStartDateText: string,
 *   modificationLastDateText: string,
 *   advertisementUrl: string,
 *   userHelpUrl: string,
 *   sourceUrl: string
 * }>>}
 */
export async function scrapeUppscNotifications() {
    const timeout = Number(
        process.env.REQUEST_TIMEOUT_MS || 30000
    );

    const cookieJar = createCookieJar();

    /*
     * Step 1: open the home page so the site can set its
     * session cookies.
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

    let rows = $("#ctl00_MainContent_GridView1 tr");

    if (rows.length === 0) {
        rows = $("table[id$='GridView1'] tr");
    }

    if (rows.length === 0) {
        rows = $("table tbody tr");
    }

    const notifications = [];

    rows.each((_, row) => {
        const cells = $(row).find("td");

        // Skip the header row.
        if (cells.length === 0) {
            return;
        }

        const getText = (selector) => {
            const element = $(row).find(selector).first();

            return element.length
                ? element.text().replace(/\s+/g, " ").trim()
                : "";
        };

        const mode = getText('[id$="_Lbl_Mode"]');

        const examinationName =
            getText('[id$="_Lbl_Exam_Name"]') ||
            getText('[id$="_Lbl_Exam_Name_Other"]');

        const advertisementNumber = getText(
            '[id$="_Lbl_Adv_number"]'
        );

        const advertisementDateText = getText(
            '[id$="_Lbl_adv_date"]'
        );

        const applicationStartDateText = getText(
            '[id$="_Lbl_Gazette_Date"]'
        );

        const applicationLastDateText = getText(
            '[id$="_Lbl_ApplicationFormRegistration_LastDate"]'
        );

        const feeDepositionLastDateText = getText(
            '[id$="_Lbl_ApplicationFormFeeDeposition_LastDate"]'
        );

        const feeReconciliationLastDateText = getText(
            '[id$="_Lbl_ApplicationFormSubmission_LastDate"]'
        );

        const modificationStartDateText = getText(
            '[id$="_Lbl_ApplicationFormModification_StartDate"]'
        );

        const modificationLastDateText = getText(
            '[id$="_Lbl_ApplicationFormModification_LastDate"]'
        );

        let advertisementId = "";
        let advertisementUrl = "";
        let userHelpUrl = "";

        $(row).find("a[href]").each((__, anchor) => {
            const href = $(anchor).attr("href") || "";

            if (!advertisementUrl && /View_Advertisement\.aspx/i.test(href)) {
                advertisementUrl = new URL(
                    href,
                    NOTIFICATIONS_URL
                ).href;

                const idMatch = href.match(/[?&]ID=(\d+)/i);

                if (idMatch) {
                    advertisementId = idMatch[1];
                }
            }

            if (!userHelpUrl && /UserHelp\.aspx/i.test(href)) {
                userHelpUrl = new URL(href, NOTIFICATIONS_URL).href;
            }
        });

        if (!examinationName || (!advertisementNumber && !advertisementId)) {
            return;
        }

        const advertisementDate = normalizeDate(
            advertisementDateText
        ) || normalizeDate(applicationStartDateText);

        if (!advertisementDate) {
            console.warn(
                `Skipping UPPSC notification "${advertisementNumber || examinationName}": ` +
                `invalid date "${advertisementDateText || applicationStartDateText}"`
            );

            return;
        }

        /*
         * IMPORTANT:
         *
         * Anything before 2026 is completely ignored.
         */
        if (advertisementDate < MIN_DATE) {
            return;
        }

        notifications.push({
            advertisementNumber,
            advertisementId,
            advertisementDate,
            advertisementDateText,
            mode,
            examinationName,
            applicationStartDateText,
            applicationLastDateText,
            feeDepositionLastDateText,
            feeReconciliationLastDateText,
            modificationStartDateText,
            modificationLastDateText,
            advertisementUrl,
            userHelpUrl,
            sourceUrl: NOTIFICATIONS_URL
        });
    });

    if (notifications.length === 0) {
        throw new Error(
            "No UPPSC notifications from 2026 or later were found."
        );
    }

    /*
     * The page normally lists the newest advertisement first.
     * Sort explicitly by advertisement date (newest first) so
     * the newest notification is always at index 0.
     */
    notifications.sort((a, b) =>
        b.advertisementDate.localeCompare(a.advertisementDate)
    );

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
