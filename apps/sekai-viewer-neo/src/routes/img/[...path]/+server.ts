import { answerComposedImage } from "#lib/server/composed-image.js";
import type { RequestHandler } from "./$types";

/** Composed cards and titles; the URL contract is `@platform/image-composer`'s `buildPictureUrl`. */
export const GET: RequestHandler = ({ request, url }) => answerComposedImage(request, url);
