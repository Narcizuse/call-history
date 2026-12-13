// Обёртка для серверных действий форм (урок 6 недели 8).
// Если запрос на сохранение не дошёл до сервера или упал (нет сети, сервер ответил ошибкой),
// форма не падает молча, а показывает на экране, что данные НЕ сохранены.
// Переход после успешного сохранения (redirect) пропускаем дальше: это не ошибка.

export const SAVE_FAILED_MESSAGE =
  "Не удалось сохранить: нет связи с сервером. Данные не записаны — проверьте интернет и нажмите «Сохранить» ещё раз.";

function isRedirect(e: unknown): boolean {
  const digest = (e as { digest?: unknown } | null)?.digest;
  // redirect, notFound(), forbidden() — служебные «ошибки» Next: пропускаем дальше, это не сбой сети
  return typeof digest === "string" && (digest.startsWith("NEXT_REDIRECT") || digest.startsWith("NEXT_HTTP_ERROR_FALLBACK"));
}

export function withSaveErrorMessage<S extends { message?: string; values?: Record<string, string | undefined> }>(
  action: (prev: S, formData: FormData) => Promise<S>,
) {
  return async (prev: S, formData: FormData): Promise<S> => {
    try {
      return await action(prev, formData);
    } catch (e) {
      if (isRedirect(e)) throw e;
      const values: Record<string, string> = {};
      formData.forEach((v, k) => {
        if (typeof v === "string" && !k.startsWith("$")) values[k] = v;
      });
      return { ...prev, message: SAVE_FAILED_MESSAGE, values } as S;
    }
  };
}
