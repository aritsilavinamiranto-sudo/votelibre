import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';

/** Erreur API : { code, message } avec un code stable traduit côté frontend (clés err.<CODE>). */
export class ApiError extends HttpException {
  constructor(public readonly code: string, status: number, message?: string) { super({ code, message: message ?? code }, status); }
}
const BY_STATUS: Record<number, string> = { 400: 'BAD_REQUEST', 401: 'UNAUTHORIZED', 403: 'FORBIDDEN', 404: 'NOT_FOUND', 413: 'PAYLOAD_TOO_LARGE', 429: 'RATE_LIMITED' };

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private log = new Logger('Erreur');
  catch(ex: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse();
    let status = 500, code = 'UNKNOWN', message = 'Erreur interne';
    if (ex instanceof HttpException) {
      status = ex.getStatus();
      const r: any = ex.getResponse();
      if (r && typeof r === 'object' && r.code) { code = r.code; message = r.message ?? code; }
      else { code = BY_STATUS[status] ?? 'HTTP_' + status; message = typeof r === 'string' ? r : (Array.isArray(r?.message) ? r.message.join(', ') : r?.message ?? code); }
    } else this.log.error(ex instanceof Error ? ex.stack : String(ex));
    if (!res.headersSent) res.status(status).json({ code, message });
  }
}
