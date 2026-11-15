import { getPhoneAuth } from "@/lib/phone-auth-server";
import { safeEqual } from "@/lib/phone-auth";

// Webhook Telegram-бота: сюда Telegram присылает сообщения боту.
// Без верного секрета в заголовке X-Telegram-Bot-Api-Secret-Token запрос отклоняется сразу.

const HELP =
  "Этот бот присылает коды для входа на сайт «История компании перед звонком».\n\n" +
  "Чтобы привязать номер: откройте сайт → «Аккаунт» → «Привязать телефон».";

type TelegramMessage = {
  chat: { id: number; type?: string };
  from?: { id: number };
  text?: string;
  contact?: { user_id?: number; phone_number?: string };
};

export async function POST(request: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  const received = request.headers.get("x-telegram-bot-api-secret-token");
  if (!secret || !received || !safeEqual(secret, received)) {
    return new Response("forbidden", { status: 401 });
  }

  const phone = getPhoneAuth();
  if (!phone) return new Response("not configured", { status: 503 });

  const update = (await request.json().catch(() => null)) as { message?: TelegramMessage } | null;
  const message = update?.message;
  // Работаем только в личной переписке с ботом
  if (!message?.chat?.id || message.chat.type !== "private") return Response.json({ ok: true });

  try {
    if (message.contact) {
      await phone.auth.onContact(message);
    } else if (message.text?.startsWith("/start ")) {
      await phone.auth.onStart(message.chat.id, message.text);
    } else {
      await phone.send(message.chat.id, HELP);
    }
  } catch (e) {
    // Не роняем webhook: иначе Telegram будет повторять то же сообщение
    console.error("telegram webhook:", e instanceof Error ? e.message : "unknown error");
  }

  return Response.json({ ok: true });
}
