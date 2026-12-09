import { apiAccountingService, apiAuthService } from "./api/apiService";
export const accountingService = apiAccountingService;
export const authService = apiAuthService;
export const configuration = {
  entreprise: import.meta.env.VITE_COMPANY_NAME || "Mon entreprise",
};
