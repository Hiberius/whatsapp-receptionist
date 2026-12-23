import packageJson from '../../package.json';

/** Written in the logs and in the health answers. */
export const SERVICE_NAME = 'whatsapp-receptionist';
export const APP_VERSION: string = process.env.NEXT_PUBLIC_APP_VERSION || packageJson.version;
