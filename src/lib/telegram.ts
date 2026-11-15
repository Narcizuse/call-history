import "server-only";

import type { SendMessage } from "@/lib/phone-auth-service";

// Отправка сообщений ботом. Токен бота — только из переменной TELEGRAM_BOT_TOKEN на сервере;
// в логи и сообщения об ошибках он не попадает.

export function telegramSender(botToken: string): SendMessage {
  return async (chatId, text, replyMarkup) => {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, ...(replyMarkup ? { reply_markup: replyMarkup } : {}) }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { description?: string } | null;
      throw new Error(`Telegram sendMessage: ${res.status} ${body?.description ?? ""}`.trim());
    }
  };
}
