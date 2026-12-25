/** URL of a file in `public/`, whatever folder the site is served from. */
export const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;
