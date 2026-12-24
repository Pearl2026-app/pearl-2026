/** Farm pictures under /farms are the farms' own logos (client's Drive, 24 Dec): shown whole on white, never cropped. */
export const isFarmLogo = (url: string | null | undefined) => !!url && url.startsWith('/farms/');
