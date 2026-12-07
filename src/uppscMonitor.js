import { scrapeUppscNotifications } from "./uppscScraper.js";
import {
    readLastUppscNotification,
    saveLastUppscNotification
} from "./storage.js";
import {
    sendWhatsAppMessage,
    buildUppscNotificationMessage
} from "./notifier.js";

function notificationKey(notification) {
    if (notification.advertisementNumber) {
        return notification.advertisementNumber;
    }

    return `id:${notification.advertisementId}`;
}

export async function checkUppscNotifications() {
    console.log(
        `[${new Date().toISOString()}] Checking UPPSC notifications...`
    );

    const notifications = await scrapeUppscNotifications();

    /*
     * The scraper sorts notifications newest first.
     */
    const latest = notifications[0];
    const currentKeys = notifications.map(notificationKey);

    const previous = await readLastUppscNotification();

    console.log(
        `[${new Date().toISOString()}] Found ${notifications.length} UPPSC notification(s). ` +
        `Latest: ${latest.advertisementNumber} (${latest.advertisementDateText || latest.advertisementDate})`
    );

    /*
     * First run:
     *
     * Save every current notification as the baseline.
     * Do not send notifications for old notifications.
     */
    if (!previous) {
        await saveLastUppscNotification({
            ...latest,
            seenKeys: currentKeys
        });

        console.log(
            `[${new Date().toISOString()}] First run. Saved UPPSC notification ` +
            `"${latest.advertisementNumber}" as baseline.`
        );

        return;
    }

    /*
     * Older state files only stored the latest notification.
     */
    const previousKeys = new Set(
        Array.isArray(previous.seenKeys) && previous.seenKeys.length > 0
            ? previous.seenKeys
            : [notificationKey(previous)]
    );

    /*
     * Any advertisement that was not seen on a previous run is new.
     * This works even if the site inserts a notification somewhere
     * other than the top of the table.
     */
    const newNotifications = notifications.filter(
        (notification) => !previousKeys.has(notificationKey(notification))
    );

    if (newNotifications.length === 0) {
        console.log(
            `[${new Date().toISOString()}] No new UPPSC notifications.`
        );

        return;
    }

    console.log(
        `[${new Date().toISOString()}] Found ${newNotifications.length} new UPPSC notification(s): ` +
        newNotifications
            .map((notification) => `"${notification.advertisementNumber}"`)
            .join(", ")
    );

    /*
     * Send oldest first so the WhatsApp messages arrive in
     * chronological order.
     */
    for (const notification of [...newNotifications].reverse()) {
        await sendWhatsAppMessage(
            buildUppscNotificationMessage(notification)
        );

        console.log(
            `[${new Date().toISOString()}] WhatsApp notification sent for UPPSC notification ` +
            `"${notification.advertisementNumber}".`
        );
    }

    /*
     * Keep keys for notifications that have disappeared from the
     * page too, so a temporarily missing row does not look new
     * when it comes back.
     *
     * Only update state after all notifications succeed.
     */
    await saveLastUppscNotification({
        ...latest,
        seenKeys: [...new Set([...previousKeys, ...currentKeys])]
    });

    console.log(
        `[${new Date().toISOString()}] UPPSC state updated to ` +
        `"${latest.advertisementNumber}" (${latest.advertisementDateText || latest.advertisementDate}).`
    );
}
