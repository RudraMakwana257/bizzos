import {
  Catch,
  HttpException,
  HttpStatus,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import {
  formatProblemDetails,
  type ProblemDetails,
  type ProblemDetailsFieldError,
} from '@bizzos/contracts';
import type { FastifyReply } from 'fastify';
import { getRequestContext, type RequestWithHeaders } from './request-context.js';

export class ContractValidationException extends HttpException {
  readonly fieldErrors: readonly ProblemDetailsFieldError[];

  constructor(
    fieldErrors: readonly ProblemDetailsFieldError[],
    detail = 'Request validation failed',
  ) {
    super(detail, HttpStatus.BAD_REQUEST);
    this.fieldErrors = fieldErrors;
  }
}

const STATUS_TITLES: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  422: 'Unprocessable Entity',
  503: 'Service Unavailable',
  500: 'Internal Server Error',
};

const STATUS_CODES: Record<number, string> = {
  400: 'VALIDATION_ERROR',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  422: 'UNPROCESSABLE_ENTITY',
  503: 'SERVICE_UNAVAILABLE',
  500: 'INTERNAL_SERVER_ERROR',
};

function extractHttpErrorDetail(exception: HttpException, status: number): string {
  if (status >= 500) {
    return 'An unexpected internal error occurred';
  }
  const response = exception.getResponse();
  if (typeof response === 'string' && response.trim().length > 0) {
    return response;
  }
  if (typeof response === 'object' && 'message' in response) {
    const msg = (response as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim().length > 0) {
      return msg;
    }
    if (Array.isArray(msg) && msg.length > 0) {
      return msg.map(String).join('; ');
    }
  }
  return exception.message || STATUS_TITLES[status] || 'Request failed';
}

function extractHttpErrorCode(exception: HttpException, status: number): string {
  if (status < 500) {
    const response = exception.getResponse();
    if (typeof response === 'object' && 'code' in response) {
      const code = (response as { code?: unknown }).code;
      if (typeof code === 'string' && code.trim().length > 0) {
        return code;
      }
    }
  }
  return STATUS_CODES[status] ?? 'INTERNAL_SERVER_ERROR';
}

@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<RequestWithHeaders & { url: string }>();
    const reply = ctx.getResponse<FastifyReply>();
    const { correlationId } = getRequestContext(request);

    const status = exception instanceof HttpException ? exception.getStatus() : 500;

    const detail =
      exception instanceof HttpException
        ? extractHttpErrorDetail(exception, status)
        : 'An unexpected internal error occurred';

    const code =
      exception instanceof HttpException
        ? extractHttpErrorCode(exception, status)
        : 'INTERNAL_SERVER_ERROR';

    const payload: ProblemDetails = {
      type: 'about:blank',
      title: STATUS_TITLES[status] ?? 'Request Error',
      status,
      detail,
      instance: request.url,
      code,
      correlationId,
    };

    if (exception instanceof ContractValidationException && exception.fieldErrors.length > 0) {
      payload.errors = [...exception.fieldErrors];
    }

    const validated = formatProblemDetails(payload);
    void reply
      .status(status)
      .header('content-type', 'application/problem+json; charset=utf-8')
      .header('x-correlation-id', correlationId)
      .send(validated);
  }
}
