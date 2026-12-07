import dotenv from "dotenv";
dotenv.config();

import { scrapeCirculars } from "./scraper.js";
import { readLastCircular, saveLastCircular } from "./storage.js";
import {
    sendWhatsAppMessage,
    buildCircularMessage
} from "./notifier.js";
import { checkMpublpNotifications } from "./mpublpMonitor.js";
import { checkUppscNotifications } from "./uppscMonitor.js";

function circularKey(circular) {
    return `${circular.number}|${circular.date}|${circular.pdfUrl}`;
}

function sortCirculars(circulars) {
    return [...circulars].sort((a, b) => {
        // Date is the primary source of truth.
        const dateCompare = a.date.localeCompare(b.date);

        if (dateCompare !== 0) {
            return dateCompare;
        }

        // If dates are equal, use circular number.
        const aNumber = Number(a.number);
        const bNumber = Number(b.number);

        if (
            Number.isFinite(aNumber) &&
            Number.isFinite(bNumber)
        ) {
            return aNumber - bNumber;
        }

        return a.number.localeCompare(b.number);
    });
}

async function checkHajCirculars() {
    console.log(
        `[${new Date().toISOString()}] Checking Haj Committee circulars...`
    );

    const scrapedCirculars = await scrapeCirculars();

    const circulars = sortCirculars(scrapedCirculars);

    if (circulars.length === 0) {
        throw new Error(
            `[${new Date().toISOString()}] No circulars from 2026 or later were found.`
        );
    }

    const latest = circulars[circulars.length - 1];

    const previous = await readLastCircular();

    console.log(
        `[${new Date().toISOString()}] Found ${circulars.length} circular(s) from 2026+. ` +
        ` [${new Date().toISOString()}] Latest: #${latest.number} (${latest.date})`
    );

    /*
     * First run:
     *
     * Save the current latest circular as the baseline.
     * Do not send notifications for old circulars.
     */
    if (!previous) {
        await saveLastCircular(latest);

        console.log(
            `[${new Date().toISOString()}] First run. Saved Circular #${latest.number} ` +
            `[${new Date().toISOString()}] (${latest.date}) as baseline.`
        );

        return;
    }

    const previousKey = circularKey(previous);

    const previousIndex = circulars.findIndex(
        (circular) => circularKey(circular) === previousKey
    );

    /*
     * Previously saved circular is no longer visible
     * on the website.
     *
     * In this situation we cannot know which circulars
     * appeared between the previous run and now.
     *
     * Therefore notify only about the current latest
     * circular if it is actually different.
     */
    if (previousIndex === -1) {
        if (circularKey(latest) === previousKey) {
            console.log(`[${new Date().toISOString()}] No new circulars.`);
            return;
        }

        console.log(
            `[${new Date().toISOString()}] Previous circular is no longer on the page.`
        );

        await sendWhatsAppMessage(
            buildCircularMessage(latest)
        );

        await saveLastCircular(latest);

        console.log(
            `[${new Date().toISOString()}] Notification sent for Circular #${latest.number}.`
        );

        return;
    }

    /*
     * Everything after previousIndex is new.
     */
    const newCirculars = circulars.slice(previousIndex + 1);

    if (newCirculars.length === 0) {
        console.log(`[${new Date().toISOString()}] No new circulars.`);
        return;
    }

    console.log(
        `[${new Date().toISOString()}] Found ${newCirculars.length} new circular(s): ` +
        newCirculars
            .map((circular) => `#${circular.number}`)
            .join(", ")
    );

    const notifyAll =
        String(process.env.NOTIFY_ALL_NEW || "true")
            .toLowerCase() === "true";

    if (notifyAll) {
        /*
         * Send one WhatsApp message for every new circular.
         */
        for (const circular of newCirculars) {
            await sendWhatsAppMessage(
                buildCircularMessage(circular)
            );

            console.log(
                `[${new Date().toISOString()}] WhatsApp notification sent for Circular #${circular.number}.`
            );
        }
    } else {
        /*
         * Send only the newest circular.
         */
        const newest =
            newCirculars[newCirculars.length - 1];

        await sendWhatsAppMessage(
            buildCircularMessage(newest)
        );

        console.log(
            `[${new Date().toISOString()}] WhatsApp notification sent for Circular #${newest.number}.`
        );
    }

    /*
     * Only update state after all notifications succeed.
     */
    await saveLastCircular(latest);

    console.log(
        `[${new Date().toISOString()}] State updated to Circular #${latest.number} (${latest.date}).`
    );
}

async function main() {
    const monitors = [
        {
            name: "Haj Committee circulars",
            run: checkHajCirculars
        },
        {
            name: "MP UBLP exam notifications",
            run: checkMpublpNotifications
        },
        {
            name: "UPPSC notifications",
            run: checkUppscNotifications
        }
    ];

    const failures = [];

    /*
     * Run every monitor even if one of them fails, so a
     * problem with one source never blocks the other alerts.
     */
    for (const monitor of monitors) {
        try {
            await monitor.run();
        } catch (error) {
            console.error(
                `[${new Date().toISOString()}] ${monitor.name} monitor failed.`
            );

            console.error(error);

            failures.push(monitor.name);
        }
    }

    if (failures.length > 0) {
        console.error(
            `[${new Date().toISOString()}] ${failures.length} monitor(s) failed: ` +
            failures.join(", ")
        );

        process.exitCode = 1;
    }
}

main().catch((error) => {
    console.error(
        `[${new Date().toISOString()}] Monitor failed.`
    );

    console.error(error);

    process.exitCode = 1;
});