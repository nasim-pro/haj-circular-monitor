import { scrapeExamNotifications } from "./mpublpScraper.js";
import {
    readLastMpublpNotification,
    saveLastMpublpNotification
} from "./storage.js";
import {
    sendWhatsAppMessage,
    buildExamNotificationMessage
} from "./notifier.js";

function notificationKey(notification) {
    return notification.pdfUrl;
}

export async function checkMpublpNotifications() {
    console.log(
        `[${new Date().toISOString()}] Checking MP UBLP exam notifications...`
    );

    const notifications = await scrapeExamNotifications();

    /*
     * The page lists notifications newest first.
     */
    const latest = notifications[0];

    const previous = await readLastMpublpNotification();

    console.log(
        `[${new Date().toISOString()}] Found ${notifications.length} MP UBLP exam notification(s). ` +
        `Latest: ${latest.dateText} - ${latest.title}`
    );

    /*
     * First run:
     *
     * Save the current latest notification as the baseline.
     * Do not send notifications for old notifications.
     */
    if (!previous) {
        await saveLastMpublpNotification(latest);

        console.log(
            `[${new Date().toISOString()}] First run. Saved MP UBLP notification ` +
            `"${latest.title}" (${latest.dateText}) as baseline.`
        );

        return;
    }

    const previousKey = notificationKey(previous);

    const previousIndex = notifications.findIndex(
        (notification) => notificationKey(notification) === previousKey
    );

    let newNotifications;

    /*
     * Previously saved notification is no longer visible on
     * the page, so we cannot know which notifications appeared
     * in between. Notify only about the current latest one.
     */
    if (previousIndex === -1) {
        console.log(
            `[${new Date().toISOString()}] Previous MP UBLP notification is no longer on the page.`
        );

        newNotifications = [latest];
    } else {
        /*
         * Everything before the previous notification is new,
         * because the page is ordered newest first.
         */
        newNotifications = notifications.slice(0, previousIndex);
    }

    if (newNotifications.length === 0) {
        console.log(
            `[${new Date().toISOString()}] No new MP UBLP exam notifications.`
        );

        return;
    }

    console.log(
        `[${new Date().toISOString()}] Found ${newNotifications.length} new MP UBLP exam notification(s): ` +
        newNotifications
            .map((notification) => `"${notification.title}"`)
            .join(", ")
    );

    /*
     * Send oldest first so the WhatsApp messages arrive in
     * chronological order.
     */
    for (const notification of [...newNotifications].reverse()) {
        await sendWhatsAppMessage(
            buildExamNotificationMessage(notification)
        );

        console.log(
            `[${new Date().toISOString()}] WhatsApp notification sent for MP UBLP notification ` +
            `"${notification.title}".`
        );
    }

    /*
     * Only update state after all notifications succeed.
     */
    await saveLastMpublpNotification(latest);

    console.log(
        `[${new Date().toISOString()}] MP UBLP state updated to ` +
        `"${latest.title}" (${latest.dateText}).`
    );
}
