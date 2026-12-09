export function handleWebApi(
  request: Request,
  root?: string,
): Promise<Response>;
export function handleAdminWeb(
  request: Request,
  root?: string,
): Promise<Response | null>;
export function handleParlamentumWeb(
  request: Request,
  root?: string,
): Promise<Response | null>;
export function projectRoot(): string;
