declare module "virtual:pwa-register" { export function registerSW(o?: { immediate?: boolean }): (reload?: boolean) => Promise<void>; }
