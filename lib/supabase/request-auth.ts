import { cache } from "react";
import { getAuthenticatedClient } from "./server";

export const getRequestAuth = cache(getAuthenticatedClient);
