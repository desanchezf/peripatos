import { APP_ID, APP_TITLE } from "../app.config";

/** Las URLs de fuentes son valores de la app: viven en src/theme/fonts.ts. */
export { APP_FONT_URL, EDITORIAL_FONT_URL } from "../theme/fonts";

export const APP_LABEL: Record<string, string> = { [APP_ID]: APP_TITLE };
