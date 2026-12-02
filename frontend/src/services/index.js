import { apiAccountingService, apiAuthService } from "./api/apiService";
import { configurationDemo } from "./mock/demoData";
import { mockAccountingService, mockAuthService } from "./mock/mockService";
const source = import.meta.env.VITE_DATA_SOURCE || "mock";
if (source !== "mock" && source !== "api")
  throw new Error(
    `VITE_DATA_SOURCE invalide : ${source}. Utilisez mock ou api.`,
  );
export const modeDemo = source === "mock";
export const accountingService = modeDemo
  ? mockAccountingService
  : apiAccountingService;
export const authService = modeDemo ? mockAuthService : apiAuthService;
export const configuration = modeDemo
  ? configurationDemo
  : {
      entreprise: import.meta.env.VITE_COMPANY_NAME || "Mon entreprise",
      dateInitiale: new Date().toLocaleDateString("sv-SE"),
      periodeInitiale: new Date().toLocaleDateString("sv-SE").slice(0, 7),
      identifiants: { email: "", motDePasse: "" },
    };
