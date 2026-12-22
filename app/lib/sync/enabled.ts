import { firebaseConfig } from "../firebaseConfig";

/** The pretend cloud (./fake) is for local testing only — never in a production build. */
const fakeCloud = process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_JODO_FAKE_CLOUD === "1";

export const accountsEnabled: boolean = fakeCloud || firebaseConfig !== null;
