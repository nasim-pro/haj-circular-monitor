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
