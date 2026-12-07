import { sendMessage } from './sendMessage.js';

function getRecipient() {
    const recipient = process.env.WHATSAPP_NUMBER;

    if (!recipient) {
        throw new Error(
            "WHATSAPP_NUMBER is not set. Add it to your .env file."
        );
    }

    return recipient;
}

export async function sendWhatsAppMessage(message) {
    console.log("message", message);
    await sendMessage(getRecipient(), message);
}

export function buildCircularMessage(circular) {
    return [
        "📢 New Haj Committee Circular",
        "",
        `Circular No: ${circular.number}`,
        `Date: ${circular.date}`,
        `Subject: ${circular.subject}`,
        "",
        `PDF: ${circular.pdfUrl}`
    ].join("\n");
}

export function buildExamNotificationMessage(notification) {
    return [
        "🎓 New MP UBLP Exam Notification",
        "",
        `Date: ${notification.dateText || notification.date}`,
        `Title: ${notification.title}`,
        "",
        `PDF: ${notification.pdfUrl}`,
        "",
        "Source: https://mpublp.ac.in/notification-related-to-exams-admission"
    ].join("\n");
}

export function buildUppscNotificationMessage(notification) {
    const lines = [
        "📢 New UPPSC Notification",
        ""
    ];

    if (notification.mode) {
        lines.push(`Mode: ${notification.mode}`);
    }

    if (notification.examinationName) {
        lines.push(`Exam: ${notification.examinationName}`);
    }

    if (notification.advertisementNumber) {
        lines.push(`Advt. No: ${notification.advertisementNumber}`);
    }

    if (
        notification.advertisementDateText ||
        notification.advertisementDate
    ) {
        lines.push(
            `Advt. Date: ${notification.advertisementDateText || notification.advertisementDate}`
        );
    }

    if (notification.applicationStartDateText) {
        lines.push(
            `Application Start: ${notification.applicationStartDateText}`
        );
    }

    if (notification.applicationLastDateText) {
        lines.push(
            `Application Last Date: ${notification.applicationLastDateText}`
        );
    }

    if (notification.feeDepositionLastDateText) {
        lines.push(
            `Fee Deposition Last Date: ${notification.feeDepositionLastDateText}`
        );
    }

    if (notification.feeReconciliationLastDateText) {
        lines.push(
            `Fee Reconciliation Last Date: ${notification.feeReconciliationLastDateText}`
        );
    }

    if (notification.modificationStartDateText) {
        lines.push(
            `Modification Start: ${notification.modificationStartDateText}`
        );
    }

    if (notification.modificationLastDateText) {
        lines.push(
            `Modification Last Date: ${notification.modificationLastDateText}`
        );
    }

    if (notification.advertisementUrl) {
        lines.push("", `Advertisement: ${notification.advertisementUrl}`);
    }

    lines.push(
        "",
        `Source: ${notification.sourceUrl || "https://uppsc.up.nic.in/CandidatePages/Notifications.aspx"}`
    );

    return lines.join("\n");
}
